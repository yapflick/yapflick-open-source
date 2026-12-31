--!strict
-- Player saves with a session lock, so two servers can never write over each other.
-- If saving is down, or another server still owns the data, the player gets a temporary profile: they can play,
-- and nothing they do can damage their real save.
local SessionStore = {}
SessionStore.__index = SessionStore

type Lock = { id: string, t: number }
type Record = { data: any, lock: Lock? }
-- `change` receives the stored record or nil. Returning nil must cancel the write, as UpdateAsync does.
export type Adapter = { update: (key: string, userId: number, change: (Record?) -> Record?) -> () }

export type Options = {
	adapter: Adapter,
	template: () -> any, -- a new player's data
	migrate: ((data: any) -> any)?, -- upgrades older data. Runs on every load.
	session: string?, -- unique to this server. Defaults to game.JobId.
	keyPrefix: string?, -- "Player_" by default
	lockSeconds: number?, -- 300 by default. A crashed server's lock is ignored after this.
	autosaveSeconds: number?, -- 90 by default. Must be well below lockSeconds, because each save renews the lock.
	retries: number?, -- tries for each load or save, 4 by default
	lockTries: number?, -- times to wait for another server to let go, 5 by default
	lockWait: number?, -- seconds between those tries, 6 by default
	wait: ((seconds: number) -> ())?, -- for tests
	clock: (() -> number)?, -- for tests
	warn: ((message: string) -> ())?,
}
export type Profile = {
	data: any,
	temporary: boolean, -- true when nothing will be saved
	reason: string?, -- "unavailable", "in use" or "lost lock" when temporary
	saving: boolean,
	released: boolean,
}
type Data = {
	adapter: Adapter,
	template: () -> any,
	migrate: (any) -> any,
	session: string,
	prefix: string,
	lockSeconds: number,
	autosaveSeconds: number,
	retries: number,
	lockTries: number,
	lockWait: number,
	wait: (number) -> (),
	clock: () -> number,
	warn: (string) -> (),
	profiles: { [number]: Profile },
	running: boolean,
}
export type Store = typeof(setmetatable({} :: Data, SessionStore))

local function copy(value: any): any
	if type(value) ~= "table" then
		return value
	end
	local out = {}
	for k, v in value do
		out[k] = copy(v)
	end
	return out
end

-- Keeps everything in memory. Use it in Studio and in tests.
function SessionStore.memory(): Adapter
	local records: { [string]: Record } = {}
	return {
		update = function(key, _userId, change)
			local result = change(copy(records[key]))
			if result ~= nil then
				records[key] = copy(result)
			end
		end,
	}
end

-- Saves to a real DataStore. The user ID is attached so that Roblox can handle data removal requests.
function SessionStore.dataStore(store: any): Adapter
	return {
		update = function(key, userId, change)
			store:UpdateAsync(key, function(old: any): (any, any)
				local result = change(old)
				if result == nil then
					return nil, nil
				end
				return result, { userId }
			end)
		end,
	}
end

function SessionStore.new(options: Options): Store
	local session = options.session
	if not session then
		session = if game.JobId ~= "" then game.JobId else game:GetService("HttpService"):GenerateGUID(false)
	end
	local lockSeconds, autosaveSeconds = options.lockSeconds or 300, options.autosaveSeconds or 90
	assert(autosaveSeconds * 2 <= lockSeconds, "autosaveSeconds must be at most half of lockSeconds")
	local data: Data = {
		adapter = options.adapter,
		template = options.template,
		migrate = options.migrate or function(d) return d end,
		session = session :: string,
		prefix = options.keyPrefix or "Player_",
		lockSeconds = lockSeconds,
		autosaveSeconds = autosaveSeconds,
		retries = options.retries or 4,
		lockTries = options.lockTries or 5,
		lockWait = options.lockWait or 6,
		wait = options.wait or function(seconds) task.wait(seconds) end,
		clock = options.clock or function() return os.time() end,
		warn = options.warn or function(message: string) warn("[SessionStore] " .. message) end,
		profiles = {},
		running = false,
	}
	return setmetatable(data, SessionStore)
end

local function try(self: Store, userId: number, change: (Record?) -> Record?): (boolean, string)
	local problem = ""
	for i = 1, self.retries do
		local ok, err = pcall(self.adapter.update, self.prefix .. userId, userId, change)
		if ok then
			return true, ""
		end
		problem = tostring(err)
		if i < self.retries then
			self.wait(2 ^ i)
		end
	end
	return false, problem
end

local function write(self: Store, userId: number, profile: Profile, release: boolean): boolean
	while profile.saving do
		self.wait(0.1)
	end
	if profile.temporary or profile.released then
		return false
	end
	profile.saving = true
	local snapshot = copy(profile.data)
	local lost = false
	local ok, problem = try(self, userId, function(old)
		-- Only the server named in the lock may write. A missing lock also means that somebody took over and finished.
		lost = not (old and old.lock and old.lock.id == self.session)
		if lost then
			return nil
		end
		return { data = snapshot, lock = if release then nil else { id = self.session, t = self.clock() } }
	end)
	profile.saving = false
	if not ok then
		self.warn("could not save " .. userId .. ": " .. problem)
		return false
	end
	if lost then
		profile.temporary, profile.reason = true, "lost lock"
		self.warn("another server took over " .. userId .. ", so this copy was not saved")
		return false
	end
	if release then
		profile.released = true
	end
	return true
end

-- Yields. Always returns a profile: check `temporary` and tell the player when it is true.
function SessionStore.load(self: Store, userId: number): Profile
	local current = self.profiles[userId]
	while current and current.saving do -- somebody rejoined while their last visit was still being saved
		self.wait(0.1)
	end
	current = self.profiles[userId]
	if current and not current.temporary and not current.released then
		return current
	end

	local stored: any, inUse, ok, problem = nil, false, false, ""
	for i = 1, self.lockTries do
		ok, problem = try(self, userId, function(old)
			local lock = old and old.lock
			inUse = lock ~= nil and lock.id ~= self.session and self.clock() - lock.t < self.lockSeconds
			if inUse then
				return nil
			end
			stored = if old and old.data ~= nil then old.data else self.template()
			return { data = stored, lock = { id = self.session, t = self.clock() } }
		end)
		if not ok or not inUse then
			break
		end
		if i < self.lockTries then
			self.wait(self.lockWait)
		end
	end

	local reason = if not ok then "unavailable" elseif inUse then "in use" else nil
	if reason then
		self.warn("temporary profile for " .. userId .. ": " .. (if ok then reason else problem))
		stored = self.template()
	end
	local profile: Profile = { data = self.migrate(copy(stored)), temporary = reason ~= nil, reason = reason, saving = false, released = false }
	self.profiles[userId] = profile
	return profile
end

function SessionStore.get(self: Store, userId: number): Profile?
	return self.profiles[userId]
end

-- Yields. True only when the data really was written.
function SessionStore.save(self: Store, userId: number): boolean
	local profile = self.profiles[userId]
	return profile ~= nil and write(self, userId, profile, false)
end

-- Yields. Saves for the last time and lets other servers load the player. Call it when they leave.
function SessionStore.release(self: Store, userId: number): boolean
	local profile = self.profiles[userId]
	if not profile then
		return false
	end
	local ok = write(self, userId, profile, true)
	if self.profiles[userId] == profile then
		self.profiles[userId] = nil
	end
	return ok
end

-- Starts autosaving, and saves everyone when the server closes. Call it once, on the server.
function SessionStore.start(self: Store)
	assert(not self.running, "SessionStore has already started")
	self.running = true
	task.spawn(function()
		while self.running do
			self.wait(self.autosaveSeconds)
			for userId in table.clone(self.profiles) do
				task.spawn(self.save, self, userId)
			end
		end
	end)
	game:BindToClose(function()
		self.running = false
		local left = 0
		for userId in table.clone(self.profiles) do
			left += 1
			task.spawn(function()
				pcall(self.release, self, userId)
				left -= 1
			end)
		end
		local deadline = os.clock() + 25 -- Roblox stops the server after 30
		while left > 0 and os.clock() < deadline do
			task.wait(0.1)
		end
	end)
end

return SessionStore

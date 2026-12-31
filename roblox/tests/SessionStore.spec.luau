return function(t)
	local SessionStore = t.load("SessionStore")
	local now = 1000
	local function server(name: string, adapter: any, extra: any?)
		local options: any = {
			adapter = adapter, session = name, template = function() return { coins = 0, items = {} } end,
			clock = function() return now end, wait = function() end, warn = function() end,
		}
		for k, v in extra or {} do options[k] = v end
		return SessionStore.new(options)
	end

	t.test("SessionStore: saves, releases and loads on another server", function()
		local db = SessionStore.memory()
		local a, b = server("a", db), server("b", db)
		a:load(1).data.coins = 50
		assert(a:release(1) and a:get(1) == nil)
		local p = b:load(1)
		assert(p.data.coins == 50 and not p.temporary)
	end)
	t.test("SessionStore: a second server cannot load or overwrite", function()
		local db = SessionStore.memory()
		local a, b = server("a", db), server("b", db)
		a:load(1).data.coins = 50
		local copy = b:load(1)
		assert(copy.temporary and copy.reason == "in use")
		copy.data.coins = 0
		assert(not b:save(1) and not b:release(1))
		assert(a:save(1) and a:get(1).data.coins == 50)
	end)
	t.test("SessionStore: a crashed server's lock runs out", function()
		local db = SessionStore.memory()
		server("a", db):load(1)
		now += 301
		assert(not server("b", db):load(1).temporary)
	end)
	t.test("SessionStore: a stalled server cannot undo newer progress", function()
		local db = SessionStore.memory()
		local a, b = server("a", db), server("b", db)
		a:load(1).data.coins = 10
		now += 301 -- a stalls for longer than its lock
		b:load(1).data.coins = 99
		assert(b:release(1)) -- b finishes, which leaves no lock behind
		assert(not a:save(1) and a:get(1).reason == "lost lock")
		assert(server("c", db):load(1).data.coins == 99)
	end)
	t.test("SessionStore: an outage gives a temporary profile", function()
		local tries = 0
		local s = server("a", { update = function() tries += 1; error("down") end })
		local p = s:load(1)
		assert(p.temporary and p.reason == "unavailable" and p.data.coins == 0 and tries == 4)
	end)
	t.test("SessionStore: a short outage is retried", function()
		local db, fails = SessionStore.memory(), 2
		local s = server("a", { update = function(...) if fails > 0 then fails -= 1; error("busy") end; db.update(...) end })
		assert(not s:load(1).temporary)
	end)
	t.test("SessionStore: a failed save can be tried again", function()
		local db, down = SessionStore.memory(), false
		local s = server("a", { update = function(...) if down then error("down") end; db.update(...) end })
		s:load(1).data.coins = 5
		down = true; assert(not s:save(1) and not s:get(1).temporary)
		down = false; assert(s:save(1))
	end)
	t.test("SessionStore: migrate upgrades old data", function()
		local db = SessionStore.memory()
		server("a", db):load(1)
		server("a", db):release(1)
		now += 301
		local s = server("b", db, { migrate = function(d) d.version = 2; return d end })
		assert(s:load(1).data.version == 2)
	end)
	t.test("SessionStore: rejoining during the last save keeps the new visit", function()
		local db, slow = SessionStore.memory(), false
		local s = server("a", { update = function(...) if slow then t.task.wait(0.05) end; db.update(...) end }, { wait = t.task.wait })
		s:load(1).data.coins = 7
		slow = true
		t.task.spawn(function() s:release(1) end)
		local p = s:load(1)
		assert(p.data.coins == 7 and not p.released and s:get(1) == p)
		p.data.coins = 8
		assert(s:save(1))
	end)
	t.test("SessionStore: the DataStore adapter passes the user ID and cancels cleanly", function()
		local kept, ids
		local store = { UpdateAsync = function(_, _, f) local r, u = f(kept); if r ~= nil then kept, ids = r, u end end }
		local s = server("a", SessionStore.dataStore(store))
		s:load(42)
		assert(kept.lock.id == "a" and ids[1] == 42)
		assert(server("b", SessionStore.dataStore(store)):load(42).temporary and kept.lock.id == "a")
	end)
	t.test("SessionStore: refuses an autosave that could outlive its lock", function()
		assert(not pcall(server, "a", SessionStore.memory(), { autosaveSeconds = 200 }))
	end)
end

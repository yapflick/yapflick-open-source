--!strict
-- A smooth path through points, measured in real distance travelled. Use it for roads, rails, rivers and race progress.
--   at(s, right, up)      distance along the path -> CFrame
--   project(pos, hint)    world position -> distance along the path, and how far off it
local PathTrack = {}
PathTrack.__index = PathTrack

type Sample = { p: Vector3, t: Vector3, s: number }
type Data = { samples: { Sample }, length: number, step: number }
export type Track = typeof(setmetatable({} :: Data, PathTrack))
export type Options = {
	step: number?, -- studs between samples, 10 by default. Smaller follows tight bends better and costs more.
}
export type Hit = {
	s: number, -- distance along the path
	distance: number, -- horizontal distance from the path
	right: number, -- the same distance, signed: positive is right of travel
	point: Vector3, -- nearest point on the path
}

local FINE = 32 -- curve points between two anchors, before even spacing

local function catmullRom(a: Vector3, b: Vector3, c: Vector3, d: Vector3, t: number): Vector3
	local t2, t3 = t * t, t * t * t
	return (b * 2 + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t2 + (b * 3 - a - c * 3 + d) * t3) * 0.5
end

local function smoothCurve(anchors: { Vector3 }): { Vector3 }
	local out = {}
	for i = 1, #anchors - 1 do
		local b, c = anchors[i], anchors[i + 1]
		local a: Vector3 = anchors[i - 1] or (b * 2 - c)
		local d: Vector3 = anchors[i + 2] or (c * 2 - b)
		for k = 0, FINE - 1 do
			table.insert(out, catmullRom(a, b, c, d, k / FINE))
		end
	end
	table.insert(out, anchors[#anchors])
	return out
end

local function spaceEvenly(points: { Vector3 }, step: number): { Vector3 }
	local out = { points[1] }
	local carry = 0
	for i = 2, #points do
		local a, b = points[i - 1], points[i]
		local length = (b - a).Magnitude
		local at = step - carry
		while at <= length do
			table.insert(out, a:Lerp(b, at / length))
			at += step
		end
		carry = length - (at - step)
	end
	local last = points[#points]
	if (out[#out] - last).Magnitude > step * 0.05 then
		table.insert(out, last)
	else
		out[#out] = last
	end
	return out
end

-- Needs two or more points, each in a different place. The path passes through every one of them.
function PathTrack.new(points: { Vector3 }, options: Options?): Track
	assert(#points >= 2, "PathTrack needs at least two points")
	for i = 2, #points do
		assert((points[i] - points[i - 1]).Magnitude > 1e-3, "PathTrack points " .. i - 1 .. " and " .. i .. " are in the same place")
	end
	local step = if options and options.step then options.step else 10
	assert(step > 0, "PathTrack step must be above 0")

	local even = spaceEvenly(smoothCurve(points), step)
	if #even == 1 then -- shorter than one step
		even = { points[1], points[#points] }
	end
	local samples: { Sample } = {}
	local travelled = 0
	for i, p in even do
		if i > 1 then
			travelled += (p - even[i - 1]).Magnitude
		end
		local before, after = even[math.max(i - 1, 1)], even[math.min(i + 1, #even)]
		samples[i] = { p = p, t = (after - before).Unit, s = travelled }
	end
	local data: Data = { samples = samples, length = travelled, step = step }
	return setmetatable(data, PathTrack)
end

-- The last sample at or before s, never the final one.
local function indexAt(samples: { Sample }, s: number): number
	local low, high = 1, #samples
	while high - low > 1 do
		local mid = (low + high) // 2
		if samples[mid].s <= s then
			low = mid
		else
			high = mid
		end
	end
	return low
end

-- Look along the path, with the right side level.
local function facingAlong(position: Vector3, look: Vector3): CFrame
	local right = look:Cross(Vector3.new(0, 1, 0))
	right = if right.Magnitude > 1e-4 then right.Unit else Vector3.new(1, 0, 0) -- straight up or down has no level side
	return CFrame.fromMatrix(position, right, right:Cross(look), look * -1)
end

-- Where the path is at s, facing along it. Past either end it carries straight on.
function PathTrack.frame(self: Track, s: number): CFrame
	local samples = self.samples
	if s <= 0 then
		local start = samples[1]
		return facingAlong(start.p + start.t * s, start.t)
	end
	if s >= self.length then
		local finish = samples[#samples]
		return facingAlong(finish.p + finish.t * (s - self.length), finish.t)
	end
	local i = indexAt(samples, s)
	local a, b = samples[i], samples[i + 1]
	local u = (s - a.s) / (b.s - a.s)
	return facingAlong(a.p:Lerp(b.p, u), a.t:Lerp(b.t, u).Unit)
end

-- The same, moved sideways and up. Positive `right` is right of travel.
function PathTrack.at(self: Track, s: number, right: number?, up: number?): CFrame
	return self:frame(s) * CFrame.new(right or 0, up or 0, 0)
end

-- Finds the nearest part of the path, looking from above. With a hint, only the path within `window` studs of
-- that distance is searched. Pass a player's last known distance so that a hairpin, a bridge over the road or a
-- teleport cannot jump their progress forward.
function PathTrack.project(self: Track, position: Vector3, hint: number?, window: number?): Hit
	local samples = self.samples
	local first, last = 1, #samples - 1
	if hint then
		local reach = window or 160
		first = indexAt(samples, hint - reach)
		last = math.min(indexAt(samples, hint + reach), last)
	end
	local best = math.huge
	local hit: Hit = { s = 0, distance = math.huge, right = 0, point = samples[first].p }
	for i = first, last do
		local a, b = samples[i], samples[i + 1]
		local ax, az = b.p.X - a.p.X, b.p.Z - a.p.Z
		local px, pz = position.X - a.p.X, position.Z - a.p.Z
		local u = math.clamp((px * ax + pz * az) / math.max(ax * ax + az * az, 1e-6), 0, 1)
		local dx, dz = px - ax * u, pz - az * u
		local distance = math.sqrt(dx * dx + dz * dz)
		if distance < best then
			best = distance
			local side = ax * dz - az * dx
			hit = {
				s = a.s + (b.s - a.s) * u,
				distance = distance,
				right = if side < 0 then -distance else distance,
				point = a.p:Lerp(b.p, u),
			}
		end
	end
	return hit
end

return PathTrack

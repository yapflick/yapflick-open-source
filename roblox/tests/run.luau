-- Runs every spec with Lune: lune run roblox/tests/run
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local process = require("@lune/process")
local roblox = require("@lune/roblox")
local task = require("@lune/task")

local ROOT = "roblox"
local passed, failed = 0, 0

-- Modules are plain Roblox ModuleScripts, so they are loaded with the Roblox globals they expect.
local function load(name: string, globals: { [string]: any }?): any
	local environment: any = { Vector3 = roblox.Vector3, CFrame = roblox.CFrame, task = task }
	for k, v in globals or {} do
		environment[k] = v
	end
	return luau.load(fs.readFile(`{ROOT}/src/{name}.luau`), { debugName = name, environment = environment })()
end

local function test(name: string, body: () -> ())
	local ok, problem = pcall(body)
	if ok then
		passed += 1
	else
		failed += 1
	end
	print((if ok then "ok    " else "FAIL  ") .. name .. (if ok then "" else "\n      " .. tostring(problem)))
end

local function near(a: number, b: number, tolerance: number?)
	if math.abs(a - b) > (tolerance or 1e-3) then
		error(`expected {b}, got {a}`, 2)
	end
end

for _, file in { "Ease", "ClaimLedger", "PathTrack", "SessionStore" } do
	local spec = luau.load(fs.readFile(`{ROOT}/tests/{file}.spec.luau`), { debugName = file .. ".spec" })()
	spec({ load = load, test = test, near = near, Vector3 = roblox.Vector3, task = task })
end
print(`\n{passed} passed, {failed} failed`)
process.exit(if failed > 0 then 1 else 0)

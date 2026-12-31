--!strict
-- A LocalScript in StarterPlayerScripts. Swings an anchored Part called "Door" in Workspace when it is clicked.
-- The Door needs a ClickDetector inside it.
local RunService = game:GetService("RunService")
local Kit = game:GetService("ReplicatedStorage"):WaitForChild("YapFlickOpenSource")
local Ease = require(Kit.Ease)

local door = workspace:WaitForChild("Door") :: BasePart
local shut = door.CFrame
local hinge = CFrame.new(-door.Size.X / 2, 0, 0) -- the left edge
local moving = false

(door:WaitForChild("ClickDetector") :: ClickDetector).MouseClick:Connect(function()
	if moving then
		return
	end
	moving = true
	local t, done = 0, false
	while not done do
		t += RunService.Heartbeat:Wait()
		local u
		u, done = Ease.openAndShut(t, { open = 0.4, hold = 1.5, shut = 0.5 })
		door.CFrame = shut * hinge * CFrame.Angles(0, math.rad(95) * u, 0) * hinge:Inverse()
	end
	door.CFrame = shut
	moving = false
end)

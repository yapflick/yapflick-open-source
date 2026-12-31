--!strict
-- A Script in ServerScriptService. Builds a road, then tracks how far along it each player is.
local Players = game:GetService("Players")
local Kit = game:GetService("ReplicatedStorage"):WaitForChild("YapFlickOpenSource")
local PathTrack = require(Kit.PathTrack)

local track = PathTrack.new({
	Vector3.new(0, 5, 0),
	Vector3.new(0, 5, -300),
	Vector3.new(200, 25, -450),
	Vector3.new(400, 5, -300),
	Vector3.new(400, 5, 0),
})

for s = 0, track.length, 10 do
	local slab = Instance.new("Part")
	slab.Anchored = true
	slab.Size = Vector3.new(30, 1, 11)
	slab.CFrame = track:at(s)
	slab.Parent = workspace
end

local progress: { [Player]: number } = {}
Players.PlayerRemoving:Connect(function(player)
	progress[player] = nil
end)

while true do
	task.wait(0.25)
	for _, player in Players:GetPlayers() do
		local character = player.Character
		local root = character and character:FindFirstChild("HumanoidRootPart")
		if root and root:IsA("BasePart") then
			local last = progress[player] or 0
			-- Only look near their last position, so a shortcut across the bend does not count.
			local hit = track:project(root.Position, last, 60)
			if hit.distance < 20 then
				progress[player] = math.max(last, hit.s)
				player:SetAttribute("Progress", math.floor(progress[player] / track.length * 100))
			end
		end
	end
end

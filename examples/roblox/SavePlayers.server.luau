--!strict
-- A Script in ServerScriptService. Saves coins, and pays a daily bonus once a day.
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Kit = game:GetService("ReplicatedStorage"):WaitForChild("YapFlickOpenSource")
local ClaimLedger = require(Kit.ClaimLedger)
local SessionStore = require(Kit.SessionStore)

local store = SessionStore.new({
	-- Studio keeps saves in memory, so testing never touches real players.
	adapter = if RunService:IsStudio() then SessionStore.memory() else SessionStore.dataStore(DataStoreService:GetDataStore("PlayerData")),
	template = function()
		return { coins = 0, claims = {} }
	end,
	migrate = function(data)
		data.claims = data.claims or {} -- added after launch, so older saves do not have it
		return data
	end,
})
store:start()

local function added(player: Player)
	local profile = store:load(player.UserId)
	if player.Parent == nil then -- they left while it was loading
		store:release(player.UserId)
		return
	end
	if profile.temporary then
		player:SetAttribute("SaveWarning", "Your progress will not be saved this time. Rejoin in a few minutes.")
	end
	if ClaimLedger.claim(profile.data.claims, os.date("!%Y-%m-%d") :: string, "daily") then
		profile.data.coins += 25
	end
	player:SetAttribute("Coins", profile.data.coins)
end

Players.PlayerAdded:Connect(added)
Players.PlayerRemoving:Connect(function(player)
	store:release(player.UserId)
end)
for _, player in Players:GetPlayers() do
	task.spawn(added, player)
end

# Roblox modules

Each module stands alone. The examples assume that they are in `ReplicatedStorage.YapFlickOpenSource`.

## PathTrack

A smooth curve through points, measured in studs actually travelled. Use it for roads, rails, rivers or race progress.

```lua
local track = PathTrack.new(points, { step = 10 })
```

| Call | Result |
| --- | --- |
| `track.length` | Length in studs |
| `track:frame(s)` | CFrame at distance `s`, facing along the path |
| `track:at(s, right, up)` | The same, moved to the right and up |
| `track:project(position, hint, window)` | The nearest place on the path |

`project` returns `s` (distance along the path), `distance` (how far from it, seen from above), `right` (the same distance, negative on the left) and `point`.

Always pass the last known distance as `hint` when you track a player. Only the path within `window` studs of it is searched, 160 by default. Without a hint, somebody who drives straight across a hairpin jumps ahead.

- A smaller `step` follows tight bends more closely and uses more memory. The default is 10.
- Past either end, the path carries on in a straight line.
- Paths stay level from side to side. There is no banking.
- `project` ignores height, so a path that crosses above itself needs a hint.

See [RaceProgress.server.luau](../examples/roblox/RaceProgress.server.luau).

## SessionStore

Saves player data and marks which server owns it. Another server cannot load or write that data until the first one lets go, or until its lock runs out.

```lua
local store = SessionStore.new({
	adapter = SessionStore.dataStore(DataStoreService:GetDataStore("PlayerData")),
	template = function()
		return { coins = 0 }
	end,
})
store:start() -- autosaves, and saves everyone when the server closes

local profile = store:load(player.UserId) -- when they join
profile.data.coins += 10
store:release(player.UserId) -- when they leave
```

| Call | Result |
| --- | --- |
| `store:load(userId)` | A profile, always. Yields |
| `store:get(userId)` | The loaded profile, or nil |
| `store:save(userId)` | True only when the data was written. Yields |
| `store:release(userId)` | Saves for the last time and unlocks. Yields |

### Temporary profiles

`load` still returns a profile when it cannot reach the saved one, so nobody is stuck on a loading screen. `profile.temporary` is then true, nothing is saved, and `profile.reason` says why:

| Reason | What happened |
| --- | --- |
| `unavailable` | DataStores did not answer |
| `in use` | Another server still owns the data |
| `lost lock` | This server stalled for so long that another one took over |

Tell the player when their profile is temporary, and do not sell them anything until they rejoin.

### Options

| Option | Default | Meaning |
| --- | --- | --- |
| `migrate` | none | Gets the loaded data and returns it upgraded. Runs on every load |
| `keyPrefix` | `Player_` | Text before the user ID in each key |
| `lockSeconds` | 300 | How long a crashed server keeps its lock |
| `autosaveSeconds` | 90 | At most half of `lockSeconds`, because each save renews the lock |
| `retries` | 4 | Tries for each load or save |
| `lockTries`, `lockWait` | 5, 6 | How often to ask, and how many seconds to wait, while another server holds the data |

### Good to know

- Data must be something a DataStore can hold: no Instances, functions, Vector3s or tables that mix list and named keys.
- It reads and writes its own format, `{ data, lock }`. It cannot open saves made by another library.
- If the last save fails, the lock stays until `lockSeconds` have passed.
- It does not handle purchases, global updates or old versions of a save. [ProfileStore](https://github.com/MadStudioRoblox/ProfileStore) covers more and has been used far more widely. Choose this one when you want something short enough to read in full.

`SessionStore.memory()` is an adapter that saves nothing. Use it in Studio.

See [SavePlayers.server.luau](../examples/roblox/SavePlayers.server.luau).

## ClaimLedger

Remembers which rewards were paid. The ledger is a plain table, so it saves with the rest of the player's data.

```lua
if ClaimLedger.claim(profile.data.claims, matchId, "finish") then
	profile.data.coins += 100
end
```

`claim` is true the first time and false after that. The group (`matchId` here) is one match, run or day.

Only the 12 newest groups are kept. Change that with `{ keep = 30 }`, and use `{ protect = matchId }` for a group that must never be dropped. Once a group has been dropped its rewards could be claimed again, so give every match a new ID.

## Ease

| Call | Result |
| --- | --- |
| `Ease.out(u)` | Fast start, soft stop |
| `Ease.smooth(u)` | Soft start, soft stop |
| `Ease.span(u, a, b)` | Goes softly from 0 to 1 while `u` goes from `a` to `b` |
| `Ease.latch(t, shape)` | Angle of a lid that pops, swings, overshoots and rests |
| `Ease.openAndShut(t, times)` | How open a door is, and whether it has finished |

`u` is progress from 0 to 1, and `t` is seconds since the move began.

See [Door.client.luau](../examples/roblox/Door.client.luau).

--!strict
-- Pays each reward once, even if the same event arrives twice or the player rejoins.
-- The ledger is a plain table, so it saves with the rest of a player's data. Old groups are dropped to keep it small.
local ClaimLedger = {}

export type Group = { t: number, keys: { [string]: boolean } }
export type Ledger = { [string]: Group }
export type Options = {
	keep: number?, -- how many groups to remember, 12 by default
	protect: string?, -- a group that is never dropped, such as the match in progress
	now: number?, -- defaults to os.time()
}

local function oldest(ledger: Ledger, except: { [string]: boolean }): (string?, number)
	local found: string?, count = nil, 0
	for id, group in ledger do
		count += 1
		if not except[id] and (found == nil or group.t < ledger[found].t or (group.t == ledger[found].t and id < found)) then
			found = id
		end
	end
	return found, count
end

-- True the first time a key is claimed in a group, and false every time after.
-- A group is one match, run or day. Dropping a group forgets its claims, so never reuse a group's id.
function ClaimLedger.claim(ledger: Ledger, group: string, key: string, options: Options?): boolean
	local opts: Options = options or {}
	local entry = ledger[group]
	if entry and entry.keys[key] then
		return false
	end
	if not entry then
		entry = { t = opts.now or os.time(), keys = {} }
		ledger[group] = entry
		local except = { [group] = true }
		if opts.protect then
			except[opts.protect] = true
		end
		while true do
			local id, count = oldest(ledger, except)
			if not id or count <= (opts.keep or 12) then
				break
			end
			ledger[id] = nil
		end
	end
	entry.keys[key] = true
	return true
end

function ClaimLedger.has(ledger: Ledger, group: string, key: string): boolean
	local entry = ledger[group]
	return entry ~= nil and entry.keys[key] == true
end

return ClaimLedger

return function(t)
	local Ledger = t.load("ClaimLedger")
	t.test("ClaimLedger: pays once per group", function()
		local l = {}
		assert(Ledger.claim(l, "run1", "finish"))
		assert(not Ledger.claim(l, "run1", "finish"))
		assert(Ledger.claim(l, "run2", "finish"))
		assert(Ledger.has(l, "run1", "finish") and not Ledger.has(l, "run1", "other") and not Ledger.has(l, "none", "finish"))
	end)
	t.test("ClaimLedger: a reward may be called 't'", function()
		local l = {}
		assert(Ledger.claim(l, "run", "t"))
		assert(not Ledger.claim(l, "run", "t"))
	end)
	t.test("ClaimLedger: forgets the oldest group, but never the protected one", function()
		local l = {}
		for i = 1, 5 do
			Ledger.claim(l, "run" .. i, "x", { keep = 3, protect = "run1", now = i })
		end
		assert(l.run1 and l.run4 and l.run5 and not l.run2 and not l.run3)
	end)
end

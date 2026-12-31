return function(t)
	local Ease = t.load("Ease")
	local lid = { latch = 0.1, latchAngle = 5, open = 0.4, angle = 60, settle = 0.25, overshoot = 4 }
	t.test("Ease: curves start at 0, end at 1 and stay there", function()
		for _, f in { Ease.out, Ease.smooth } do
			t.near(f(0), 0); t.near(f(1), 1); t.near(f(-3), 0); t.near(f(9), 1)
		end
		t.near(Ease.span(2, 2, 4), 0); t.near(Ease.span(3, 2, 4), 0.5); t.near(Ease.span(4, 2, 4), 1)
	end)
	t.test("Ease.latch: pops, overshoots, then rests", function()
		t.near(Ease.latch(0, lid), 0)
		t.near(Ease.latch(0.1, lid), 5)
		assert(Ease.latch(0.6, lid) > 60, "no overshoot")
		t.near(Ease.latch(5, lid), 60)
	end)
	t.test("Ease.latch: never jumps", function()
		local last = 0
		for i = 0, 1000 do
			local a = Ease.latch(i / 1000, lid)
			assert(math.abs(a - last) < 0.6, "jumped at " .. i)
			last = a
		end
	end)
	t.test("Ease.openAndShut: opens, holds, shuts and says so", function()
		local door = { open = 0.4, hold = 0.3, shut = 0.4 }
		local u, done = Ease.openAndShut(0.5, door)
		t.near(u, 1); assert(not done)
		u, done = Ease.openAndShut(1.2, door)
		t.near(u, 0); assert(done)
	end)
end

return function(t)
	local PathTrack, V = t.load("PathTrack"), t.Vector3.new
	local bendy = { V(0, 0, 0), V(0, 0, -200), V(150, 20, -300), V(300, 0, -200), V(300, 0, 0) }

	t.test("PathTrack: a straight line keeps its length and ends", function()
		local track = PathTrack.new({ V(0, 5, 0), V(0, 5, -95) })
		t.near(track.length, 95, 0.01)
		t.near(track:frame(40).Position.Z, -40, 0.01)
		t.near(track:frame(95).Position.Z, -95, 0.01)
		t.near(track:frame(105).Position.Z, -105, 0.01)
		t.near(track:frame(-10).Position.Z, 10, 0.01)
	end)
	t.test("PathTrack: works when shorter than one step", function()
		t.near(PathTrack.new({ V(0, 0, 0), V(3, 0, 0) }).length, 3, 0.01)
	end)
	t.test("PathTrack: passes through every point", function()
		local track = PathTrack.new(bendy, { step = 2 })
		for i, p in bendy do
			assert(track:project(p).distance < 0.2, "misses point " .. i)
		end
	end)
	t.test("PathTrack: positive is right of travel", function()
		local p = PathTrack.new({ V(0, 0, 0), V(0, 0, -100) }):at(50, 7, 3).Position
		t.near(p.X, 7, 0.01); t.near(p.Y, 3, 0.01)
	end)
	t.test("PathTrack: equal steps are equal distances", function()
		local track = PathTrack.new(bendy, { step = 2 })
		for s = 0, track.length - 5, 5 do
			t.near((track:frame(s + 5).Position - track:frame(s).Position).Magnitude, 5, 0.05)
		end
	end)
	t.test("PathTrack: project undoes at", function()
		local track = PathTrack.new(bendy, { step = 2 })
		for s = 5, track.length - 5, 7 do
			for _, side in { -12, 0, 12 } do
				local hit = track:project(track:at(s, side).Position, s)
				t.near(hit.s, s, 1); t.near(hit.right, side, 0.3)
			end
		end
	end)
	t.test("PathTrack: a hint stops a hairpin skipping ahead", function()
		local track = PathTrack.new({ V(0, 0, 0), V(0, 0, -500), V(40, 0, -500), V(40, 0, 0) })
		local cheat = V(40, 0, -100) -- on the way back, right beside the way out
		assert(track:project(cheat).s > 800)
		assert(track:project(cheat, 100, 60).s <= 175)
	end)
	t.test("PathTrack: refuses points it cannot use", function()
		assert(not pcall(PathTrack.new, { V(0, 0, 0) }))
		assert(not pcall(PathTrack.new, { V(0, 0, 0), V(0, 0, 0) }))
	end)
end

--!strict
-- Easing and small motion shapes for doors, lids and UI. Pure number functions: no Instances and no tweens to clean up.
local Ease = {}

-- Fast start, soft stop.
function Ease.out(u: number): number
	u = math.clamp(u, 0, 1)
	return 1 - (1 - u) ^ 3
end

-- Soft start, soft stop.
function Ease.smooth(u: number): number
	u = math.clamp(u, 0, 1)
	return u * u * (3 - 2 * u)
end

-- Soft 0 to 1 while u travels from a to b. Useful for giving each stage a share of one longer move.
function Ease.span(u: number, a: number, b: number): number
	return Ease.smooth((u - a) / math.max(b - a, 1e-3))
end

export type Latch = {
	latch: number, -- seconds for the catch to pop
	latchAngle: number, -- how far the pop lifts it
	open: number, -- seconds to swing open
	angle: number, -- resting angle
	settle: number, -- seconds to bounce to a rest
	overshoot: number, -- size of the bounce
}

-- A lid that pops off its catch, swings open, overshoots a little and rests.
-- t is seconds since it was released. The result uses the same unit as the angles in `shape`.
function Ease.latch(t: number, shape: Latch): number
	if t < shape.latch then
		return shape.latchAngle * Ease.out(t / shape.latch)
	end
	local swing = t - shape.latch
	local angle = shape.latchAngle + (shape.angle - shape.latchAngle) * Ease.out(swing / shape.open)
	if swing > shape.open then
		local u = math.min(1, (swing - shape.open) / shape.settle)
		angle += shape.overshoot * math.sin(u * math.pi) * (1 - u)
	end
	return angle
end

export type Visit = { open: number, hold: number, shut: number }

-- A door that opens, waits and shuts. Returns how open it is (0 to 1), and whether it has finished.
function Ease.openAndShut(t: number, times: Visit): (number, boolean)
	if t < times.open then
		return Ease.out(t / times.open), false
	end
	if t < times.open + times.hold then
		return 1, false
	end
	local u = (t - times.open - times.hold) / times.shut
	return 1 - Ease.smooth(u), u >= 1
end

return Ease

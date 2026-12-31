/**
 * Speech effects on plain mono samples: whisper, shout, mood, time-stretch and tidy-up.
 * No Web Audio and no DOM, so everything here also runs in a worker or in Node.
 * Functions return new arrays and never change the one passed in.
 */
import type { Delivery } from './delivery.ts'

export type Samples = Float32Array<ArrayBuffer>

export interface VoiceStyle {
  /** Speaking speed, where 1 is unchanged. Pitch is not affected. */
  speed: number
  /** Pitch, where 1 is unchanged. Length is not affected. */
  pitch: number
  /** Target loudness as RMS, from 0 to 1. */
  level: number
  /** Saturation, for a strained voice. Around 2 to 3 is strong. */
  drive?: number
  /** Depth of a nervous wobble, from 0 to 1. */
  tremble?: number
  /** Replaces the buzz of the vocal cords with breath. */
  whisper?: boolean
}

export const voiceStyles: Readonly<Record<Delivery, VoiceStyle>> = {
  whisper: { speed: 0.94, pitch: 1, level: 0.12, whisper: true },
  shout: { speed: 1.02, pitch: 1.1, level: 0.25, drive: 2.6 },
  angry: { speed: 1.1, pitch: 0.95, level: 0.21, drive: 2 },
  sad: { speed: 0.82, pitch: 0.94, level: 0.12 },
  scared: { speed: 1.12, pitch: 1.08, level: 0.15, tremble: 0.3 },
  excited: { speed: 1.14, pitch: 1.09, level: 0.18 },
}

const hann = (n: number) => Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n))
const positive = (name: string, value: number) => { if (!(value > 0) || !Number.isFinite(value)) throw new RangeError(`${name} must be a number above 0`) }

/** Plays samples faster or slower, so pitch and length change together. */
export function resample(input: Float32Array, ratio: number): Samples {
  positive('ratio', ratio)
  if (ratio === 1 || input.length < 2) return Float32Array.from(input)
  const out = new Float32Array(Math.floor((input.length - 1) / ratio))
  for (let i = 0; i < out.length; i++) {
    const x = i * ratio
    const k = Math.floor(x)
    out[i] = input[k] + (input[k + 1] - input[k]) * (x - k)
  }
  return out
}

/**
 * Changes speed and keeps pitch (WSOLA): short overlapping pieces, each lined up with the
 * one before. Good for speech between about 0.6 and 1.6. Music will sound rough.
 */
export function stretch(input: Float32Array, speed: number, sampleRate: number): Samples {
  positive('speed', speed)
  positive('sampleRate', sampleRate)
  if (Math.abs(speed - 1) < 0.01) return Float32Array.from(input)
  const hop = Math.max(8, Math.round(sampleRate * 0.02))
  const size = hop * 2
  const search = hop >> 1
  const length = Math.floor(input.length / speed)
  const out = new Float32Array(length + size * 2)
  const window = hann(size)
  let previous = 0
  for (let o = 0; o < length; o += hop) {
    let at = Math.round(o * speed)
    if (o > 0) {
      // Slide the next piece a little until it best continues the last one.
      const target = at
      let best = -Infinity
      for (let d = -search; d <= search; d += 4) {
        let score = 0
        for (let i = 0; i < hop; i += 4) score += (input[previous + hop + i] ?? 0) * (input[target + d + i] ?? 0)
        if (score > best) { best = score; at = target + d }
      }
    }
    for (let i = 0; i < size; i++) out[o + i] += (input[at + i] ?? 0) * (o === 0 && i < hop ? 1 : window[i])
    previous = at
  }
  return out.slice(0, length)
}

/**
 * Turns speech into a whisper. Linear prediction finds the filter that describes the mouth,
 * then that filter is driven with noise in place of the voice. The same input always gives the same output.
 */
export function whisper(input: Float32Array, sampleRate: number): Samples {
  positive('sampleRate', sampleRate)
  const hop = Math.max(8, Math.round(sampleRate * 0.00625))
  const size = hop * 4
  const order = Math.max(8, Math.min(50, Math.round(sampleRate / 1000) + 2))
  const window = hann(size)
  // The padding lets the last partial frame be processed too.
  const bright = new Float32Array(input.length + size)
  for (let i = 0; i < input.length; i++) bright[i] = input[i] - 0.95 * (i ? input[i - 1] : 0)

  let seed = 1
  const noise = Float32Array.from({ length: input.length + size }, () => {
    let sum = 0
    for (let k = 0; k < 4; k++) { seed = (seed * 48271) % 2147483647; sum += seed / 2147483647 - 0.5 }
    return sum * 1.732
  })

  const out = new Float32Array(input.length + size)
  const frame = new Float32Array(size)
  const voiced = new Float32Array(size)
  for (let start = 0; start < input.length; start += hop) {
    for (let i = 0; i < size; i++) frame[i] = bright[start + i] * window[i]
    const correlation = new Float64Array(order + 1)
    for (let lag = 0; lag <= order; lag++) for (let i = lag; i < size; i++) correlation[lag] += frame[i] * frame[i - lag]
    if (correlation[0] < 1e-6) continue // silence stays silent
    correlation[0] *= 1.0005

    // Levinson-Durbin recursion.
    const filter = new Float64Array(order + 1)
    filter[0] = 1
    let error = correlation[0]
    for (let i = 1; i <= order; i++) {
      let k = correlation[i]
      for (let j = 1; j < i; j++) k += filter[j] * correlation[i - j]
      k = -k / error
      for (let j = 1; j <= i >> 1; j++) {
        const swap = filter[j] + k * filter[i - j]
        filter[i - j] += k * filter[j]
        filter[j] = swap
      }
      filter[i] = k
      error *= 1 - k * k
    }
    for (let j = 1, g = 0.985; j <= order; j++, g *= 0.985) filter[j] *= g // soften ringing

    let wanted = 0
    let got = 0
    for (let i = 0; i < size; i++) {
      let v = noise[start + i]
      for (let j = 1; j <= Math.min(order, i); j++) v -= filter[j] * voiced[i - j]
      voiced[i] = v
      got += v * v * window[i] * window[i]
      wanted += frame[i] * frame[i]
    }
    const gain = Math.sqrt(wanted / (got || 1))
    for (let i = 0; i < size; i++) out[start + i] += voiced[i] * gain * window[i] * window[i]
  }
  // Undo part of the brightening. Whispers have less low end than speech.
  for (let i = 1; i < out.length; i++) out[i] += 0.55 * out[i - 1]
  return out.slice(0, input.length)
}

/** Trims silence from both ends, evens the loudness without clipping, and fades the edges. */
export function tidy(input: Float32Array, level: number, sampleRate: number): Samples {
  positive('level', level)
  positive('sampleRate', sampleRate)
  const step = Math.max(1, Math.round(sampleRate * 0.01))
  const loud = (from: number) => {
    for (let i = from; i < Math.min(input.length, from + step); i++) if (Math.abs(input[i]) > 0.012) return true
    return false
  }
  let start = 0
  let end = input.length
  while (start < end && !loud(start)) start += step
  if (start >= end) return new Float32Array(0) // nothing but silence
  while (end - step > start && !loud(end - step)) end -= step
  const out = input.slice(Math.max(0, start - step * 2), Math.min(input.length, end + step * 5)) as Samples

  let power = 0
  let peak = 0
  for (const x of out) { power += x * x; peak = Math.max(peak, Math.abs(x)) }
  const gain = Math.min(level / Math.sqrt(power / out.length), 0.95 / peak)
  const fade = Math.max(1, Math.min(Math.round(sampleRate * 0.015), out.length >> 1))
  for (let i = 0; i < out.length; i++) out[i] *= gain * Math.min(1, i / fade, (out.length - 1 - i) / fade)
  return out
}

function roughen(input: Samples, style: VoiceStyle, sampleRate: number): Samples {
  const { drive = 0, tremble = 0 } = style
  if (!drive && !tremble) return input
  let peak = 0
  for (const x of input) peak = Math.max(peak, Math.abs(x))
  return input.map((x, i) => {
    const t = i / sampleRate
    if (drive) x = Math.tanh((x / (peak || 1)) * drive) * 0.9
    if (tremble) x *= 1 - tremble * (0.5 + 0.5 * Math.sin(2 * Math.PI * 7.5 * t + Math.sin(t * 5)))
    return x
  }) as Samples
}

/** Applies a whole style to a recorded or synthesised line. Pass a name from `voiceStyles` or your own. */
export function applyVoiceStyle(input: Float32Array, sampleRate: number, style: Delivery | VoiceStyle): Samples {
  const s = typeof style === 'string' ? voiceStyles[style] : style
  positive('pitch', s.pitch)
  // Resampling also changes the length, so the stretch cancels that out.
  let out = resample(stretch(input, s.speed / s.pitch, sampleRate), s.pitch)
  if (s.whisper) out = whisper(out, sampleRate)
  return tidy(roughen(out, s, sampleRate), s.level, sampleRate)
}

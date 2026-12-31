import assert from 'node:assert/strict'
import test from 'node:test'
import { deliveries } from '../src/delivery.ts'
import { applyVoiceStyle, resample, stretch, tidy, whisper } from '../src/voice-fx.ts'

/** A buzzy tone, roughly like a held vowel. */
const buzz = (hz: number, seconds: number, rate: number, volume = 0.1) =>
  Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => { let s = 0; for (let k = 1; k <= 12; k++) s += Math.sin((2 * Math.PI * hz * k * i) / rate) / k; return s * volume })
const rms = (a: Float32Array) => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length)
/** Pitch by autocorrelation, and how strongly the sound repeats (1 is a pure tone). */
function pitchOf(a: Float32Array, rate: number) {
  const from = a.length >> 2, n = Math.min(4096, a.length >> 1)
  const score = (lag: number) => { let s = 0, x = 0, y = 0; for (let i = from; i < from + n; i++) { s += a[i] * a[i + lag]; x += a[i] ** 2; y += a[i + lag] ** 2 } return s / Math.sqrt(x * y || 1) }
  let best = 0, at = 0
  for (let lag = Math.floor(rate / 350); lag <= rate / 95; lag++) { const s = score(lag); if (s > best) { best = s; at = lag } }
  return { hz: rate / at, strength: best }
}
const close = (got: number, want: number, share: number, what: string) => assert.ok(Math.abs(got / want - 1) < share, `${what}: expected about ${want}, got ${got}`)

for (const rate of [16000, 24000, 48000]) {
  test(`stretch changes length and keeps pitch at ${rate} Hz`, () => {
    const input = buzz(150, 1, rate)
    for (const speed of [0.7, 1.3]) {
      const out = stretch(input, speed, rate)
      close(out.length, rate / speed, 0.01, 'length')
      close(pitchOf(out, rate).hz, 150, 0.03, 'pitch')
    }
  })
  test(`whisper removes the pitch and keeps the loudness at ${rate} Hz`, () => {
    const input = buzz(150, 1, rate)
    const out = whisper(input, rate)
    assert.equal(out.length, input.length)
    assert.ok(out.every(Number.isFinite))
    assert.ok(pitchOf(input, rate).strength > 0.95)
    assert.ok(pitchOf(out, rate).strength < 0.6, `still voiced: ${pitchOf(out, rate).strength}`)
    assert.ok(rms(out) > rms(input) * 0.1 && rms(out) < rms(input) * 3)
    assert.deepEqual(out, whisper(input, rate))
  })
}
test('resample moves pitch and length together', () => {
  const out = resample(buzz(150, 1, 24000), 1.2)
  close(out.length, 20000, 0.01, 'length')
  close(pitchOf(out, 24000).hz, 180, 0.03, 'pitch')
})
test('tidy trims silence, sets loudness and never clips', () => {
  const rate = 24000, sound = buzz(150, 0.5, rate, 0.02), input = new Float32Array(rate * 2.5)
  input.set(sound, rate)
  const out = tidy(input, 0.15, rate)
  assert.ok(out.length < rate * 0.65)
  close(rms(out), 0.15, 0.1, 'loudness')
  assert.ok(tidy(buzz(150, 1, rate), 5, rate).every((x) => Math.abs(x) <= 0.951))
  assert.equal(tidy(new Float32Array(rate), 0.15, rate).length, 0)
})
test('every style gives sound, and speed and pitch are independent', () => {
  const rate = 24000, input = buzz(150, 1, rate), before = input.slice()
  for (const style of deliveries) assert.ok(applyVoiceStyle(input, rate, style).every((x) => Number.isFinite(x) && Math.abs(x) <= 0.951), style)
  const out = applyVoiceStyle(input, rate, { speed: 1, pitch: 1.2, level: 0.1 })
  close(out.length, rate, 0.02, 'length')
  close(pitchOf(out, rate).hz, 180, 0.03, 'pitch')
  assert.deepEqual(input, before)
})
test('short and empty input is safe', () => {
  for (const n of [0, 1, 5, 300]) for (const style of deliveries) assert.ok(applyVoiceStyle(new Float32Array(n).fill(0.2), 24000, style).every(Number.isFinite))
  assert.throws(() => stretch(new Float32Array(9), 0, 24000), RangeError)
})

/**
 * Interface sounds made with Web Audio. There are no audio files to load or license.
 * They work on a live AudioContext and on an OfflineAudioContext, so a preview and
 * an exported file can share the same code.
 */
export type SoundName = 'receive' | 'send' | 'key' | 'ring' | 'hangup' | 'notify' | 'suspense' | 'boing' | 'impact'

type Play = (context: BaseAudioContext, out: AudioNode, at: number) => void

/** A gain that rises to `peak` and falls away again. */
function envelope(c: BaseAudioContext, out: AudioNode, at: number, peak: number, attack: number, release: number): GainNode {
  const gain = c.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(peak, at + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + release)
  gain.connect(out)
  return gain
}

export interface Tone { from: number; to?: number; seconds: number; volume: number; wave?: OscillatorType }

/** One note that slides between two pitches. */
export function tone(c: BaseAudioContext, out: AudioNode, at: number, t: Tone): void {
  const osc = c.createOscillator()
  osc.type = t.wave ?? 'sine'
  osc.frequency.setValueAtTime(t.from, at)
  osc.frequency.exponentialRampToValueAtTime(t.to ?? t.from, at + t.seconds)
  osc.connect(envelope(c, out, at, t.volume, 0.006, t.seconds))
  osc.start(at)
  osc.stop(at + t.seconds + 0.05)
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>()
function noiseBuffer(c: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(c)
  if (!buffer) {
    buffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    noiseBuffers.set(c, buffer)
  }
  return buffer
}

export interface Hiss { hz: number; seconds: number; volume: number; q?: number }

/** A short burst of filtered noise. */
export function hiss(c: BaseAudioContext, out: AudioNode, at: number, h: Hiss): void {
  const source = c.createBufferSource()
  source.buffer = noiseBuffer(c)
  source.loop = true
  const filter = c.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = h.hz
  filter.Q.value = h.q ?? 1
  source.connect(filter)
  filter.connect(envelope(c, out, at, h.volume, 0.004, h.seconds))
  source.start(at)
  source.stop(at + h.seconds + 0.05)
}

const sounds: Record<SoundName, Play> = {
  receive(c, out, at) {
    tone(c, out, at, { from: 620, to: 930, seconds: 0.09, volume: 0.22 })
    tone(c, out, at + 0.07, { from: 930, to: 1240, seconds: 0.12, volume: 0.16 })
  },
  send(c, out, at) {
    tone(c, out, at, { from: 420, to: 880, seconds: 0.11, volume: 0.2, wave: 'triangle' })
    hiss(c, out, at, { hz: 2600, seconds: 0.09, volume: 0.08 })
  },
  key(c, out, at) { hiss(c, out, at, { hz: 3400, seconds: 0.02, volume: 0.1, q: 3 }) },
  ring(c, out, at) {
    for (let i = 0; i < 4; i++) tone(c, out, at + i * 0.12, { from: i % 2 ? 988 : 784, seconds: 0.13, volume: 0.2, wave: 'triangle' })
  },
  hangup(c, out, at) { for (const d of [0, 0.2]) tone(c, out, at + d, { from: 440, to: 430, seconds: 0.12, volume: 0.14 }) },
  notify(c, out, at) {
    tone(c, out, at, { from: 1318, seconds: 0.22, volume: 0.16 })
    tone(c, out, at + 0.1, { from: 1760, seconds: 0.4, volume: 0.15 })
  },
  suspense(c, out, at) {
    for (const hz of [55, 58.3, 82]) {
      const osc = c.createOscillator()
      const filter = c.createBiquadFilter()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(hz, at)
      osc.frequency.linearRampToValueAtTime(hz * 1.06, at + 1.7)
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(140, at)
      filter.frequency.linearRampToValueAtTime(700, at + 1.3)
      osc.connect(filter)
      filter.connect(envelope(c, out, at, 0.15, 1.2, 0.6))
      osc.start(at)
      osc.stop(at + 2)
    }
  },
  boing(c, out, at) {
    tone(c, out, at, { from: 180, to: 520, seconds: 0.13, volume: 0.26, wave: 'triangle' })
    tone(c, out, at + 0.13, { from: 520, to: 210, seconds: 0.22, volume: 0.2, wave: 'triangle' })
  },
  impact(c, out, at) {
    tone(c, out, at, { from: 130, to: 38, seconds: 0.7, volume: 0.6 })
    hiss(c, out, at, { hz: 300, seconds: 0.25, volume: 0.2, q: 0.6 })
  },
}

export const soundNames = Object.keys(sounds) as SoundName[]

export interface PlayOptions {
  /** Context time to start at, in seconds. Defaults to now. */
  at?: number
  /** Node to play into. Defaults to the speakers, or to the rendered file when offline. */
  destination?: AudioNode
}

/** Browsers keep a live context suspended until the visitor clicks, so call `context.resume()` in a click handler first. */
export function playSound(context: BaseAudioContext, name: SoundName, { at = context.currentTime, destination = context.destination }: PlayOptions = {}): void {
  sounds[name](context, destination, at)
}

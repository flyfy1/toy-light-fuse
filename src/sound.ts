// Light the Fuse: the sounds (spec section 6), all synthesised. Bangs go through a shared courtyard
// slap-back: a 110 ms delay, feedback 0.25, low-passed at 2.5 kHz.
import { audio } from './engine/AudioEngine'
import { haptic } from './engine/juice'

let bus: AudioNode | null = null
let fuse: { set(freq: number, gain: number): void } | null = null
let lastBuzz = 0

export function unlock() {
  audio.unlock()
  const ctx = audio.ctx
  if (!ctx || bus || !audio.out) return
  const dry = ctx.createGain()
  const d = ctx.createDelay(0.5)
  d.delayTime.value = 0.11
  const fb = ctx.createGain()
  fb.gain.value = 0.25
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 2500
  const wet = ctx.createGain()
  wet.gain.value = 0.55
  dry.connect(audio.out)
  dry.connect(d)
  d.connect(lp)
  lp.connect(fb).connect(d)
  lp.connect(wet).connect(audio.out)
  bus = dry
  fuse = audio.noiseLoop(2.5)
}

function noise(o: { dur: number; gain: number; type: BiquadFilterType; f0: number; f1?: number; q?: number; delay?: number; rate?: number; to?: AudioNode | null }) {
  const ctx = audio.ctx
  const buf = audio.noise2
  const out = o.to ?? audio.out
  if (!ctx || !buf || !out) return
  const t0 = ctx.currentTime + (o.delay ?? 0)
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.loop = true
  src.playbackRate.value = o.rate ?? 1
  const f = ctx.createBiquadFilter()
  f.type = o.type
  f.Q.value = o.q ?? 0.8
  f.frequency.setValueAtTime(o.f0, t0)
  if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t0 + o.dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(o.gain, t0 + 0.002)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur)
  src.connect(f).connect(g).connect(out)
  src.start(t0, Math.random() * 1.5)
  src.stop(t0 + o.dur + 0.03)
}

function click(gain: number, to: AudioNode | null = null, delay = 0) {
  noise({ dur: 0.004, gain, type: 'highpass', f0: 1500, to, delay })
}

export function strike() {
  noise({ dur: 0.09, gain: 0.22, type: 'highpass', f0: 4000 })
  noise({ dur: 0.25, gain: 0.16, type: 'bandpass', f0: 800, f1: 2500, q: 1.4, delay: 0.07 })
  haptic(8)
}

export function scratch() {
  noise({ dur: 0.06, gain: 0.05, type: 'bandpass', f0: 3000, q: 1.2 })
}

export function snap() {
  click(0.3)
  audio.tone({ freq: 900, dur: 0.03, gain: 0.12, type: 'triangle' })
}

export function out() {
  noise({ dur: 0.12, gain: 0.08, type: 'lowpass', f0: 500 })
}

/** the fuse's hiss: on while it burns, a fluttering level */
export function hiss(on: boolean) {
  if (!fuse) return
  fuse.set(6000, on ? 0.02 + Math.random() * 0.03 : 0)
}

export function bang(big = false) {
  const g = big ? 0.8 : 0.25 + Math.random() * 0.25
  const p = big ? 0.85 : 0.75 + Math.random() * 0.5
  click(g * 0.9, bus)
  noise({ dur: big ? 0.16 : 0.07 + 0.03 * Math.random(), gain: g, type: 'lowpass', f0: 5000 * p, f1: 800 * p, q: 0.7, to: bus, rate: p })
  if (big) {
    audio.tone({ freq: 55, dur: 0.3, gain: 0.5, type: 'sine' })
    haptic([0, 40, 30, 80])
  } else {
    const now = performance.now()
    if (now - lastBuzz >= 50) {
      lastBuzz = now
      haptic(6)
    }
  }
}

export function dud() {
  haptic(20)
}

/** one scooter's alarm: a square wave, 2.6 and 2.1 kHz by turns at 8 Hz, for `dur` seconds; returns a stop */
export function alarm(dur = 6): () => void {
  const ctx = audio.ctx
  if (!ctx || !audio.out) return () => {}
  const t0 = ctx.currentTime
  const o = ctx.createOscillator()
  o.type = 'square'
  for (let i = 0; i < dur * 8; i++) o.frequency.setValueAtTime(i % 2 ? 2100 : 2600, t0 + i / 8)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.02)
  g.gain.setValueAtTime(0.05, t0 + dur - 0.05)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(g).connect(audio.out)
  o.start(t0)
  o.stop(t0 + dur + 0.05)
  return () => {
    const t = ctx.currentTime
    g.gain.cancelScheduledValues(t)
    g.gain.setValueAtTime(g.gain.value, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03)
    o.stop(t + 0.05)
  }
}

export function chirp() {
  audio.tone({ freq: 3000, dur: 0.04, gain: 0.08, type: 'square' })
  audio.tone({ freq: 3000, dur: 0.04, gain: 0.08, type: 'square', delay: 0.09 })
}

export function creak() {
  const ctx = audio.ctx
  if (!ctx || !audio.out) return
  const t0 = ctx.currentTime
  const o = ctx.createOscillator()
  o.type = 'sawtooth'
  o.frequency.setValueAtTime(180, t0)
  o.frequency.linearRampToValueAtTime(150, t0 + 0.2)
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = 700
  f.Q.value = 4
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.03)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2)
  o.connect(f).connect(g).connect(audio.out)
  o.start(t0)
  o.stop(t0 + 0.22)
}

export function tick() {
  click(0.08)
}

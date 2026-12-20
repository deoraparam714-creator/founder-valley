/**
 * Synthesised vehicle sounds (WebAudio, no files): horns for every kind and a soft engine hum that follows RPM.
 * Nothing can play before the first user gesture (browsers start audio suspended); the context is created on
 * the first tap / key press. `useSound` is the on/off switch (persisted).
 */
import { create } from 'zustand'

const KEY = 'fv-sound'
const initialOn = (() => {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
})()

export const useSound = create<{ on: boolean; toggle: () => void }>((set, get) => ({
  on: initialOn,
  toggle: () => {
    const on = !get().on
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off')
    } catch {
      /* private mode */
    }
    set({ on })
    if (master && ctx) master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.05)
  },
}))

let ctx: AudioContext | null = null
let master: GainNode | null = null

function ensure(): AudioContext | null {
  if (ctx) return ctx
  const AC: typeof AudioContext | undefined =
    typeof window !== 'undefined' ? window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext : undefined
  if (!AC) return null
  try {
    ctx = new AC()
  } catch {
    return null
  }
  master = ctx.createGain()
  master.gain.value = useSound.getState().on ? 0.9 : 0
  master.connect(ctx.destination)
  return ctx
}

if (typeof window !== 'undefined') {
  const unlock = () => {
    const c = ensure()
    if (c && c.state !== 'running') void c.resume()
    if (c && c.state === 'running') {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }
  window.addEventListener('pointerdown', unlock, { passive: true })
  window.addEventListener('keydown', unlock)
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return
    if (document.hidden) void ctx.suspend()
    else void ctx.resume()
  })
}

const live = () => (ctx && master && ctx.state === 'running' && useSound.getState().on ? ctx : null)

export type HornKind = 'beep' | 'dual' | 'air' | 'bulb'

let lastHonks: number[] = []

/**
 * Sound a horn. volume 0..1 (distance falloff is the caller's), pan -1..1.
 * Rate-limited so a traffic jam does not become a wall of noise.
 */
export function honk(kind: HornKind, hz: number, opts: { volume?: number; pan?: number; long?: boolean } = {}) {
  const c = live()
  if (!c || !master) return
  const now = c.currentTime
  lastHonks = lastHonks.filter((t) => now - t < 1.2)
  if (lastHonks.length >= 4) return
  lastHonks.push(now)
  const vol = Math.max(0, Math.min(1, opts.volume ?? 1))
  if (vol < 0.02) return
  const out = c.createGain()
  out.gain.value = 0
  let tail: AudioNode = out
  if (opts.pan && c.createStereoPanner) {
    const p = c.createStereoPanner()
    p.pan.value = Math.max(-1, Math.min(1, opts.pan))
    out.connect(p)
    tail = p
  }
  tail.connect(master)
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.connect(out)
  const oscs: OscillatorNode[] = []
  const osc = (type: OscillatorType, f: number) => {
    const o = c.createOscillator()
    o.type = type
    o.frequency.value = f
    o.connect(lp)
    oscs.push(o)
    return o
  }
  const g = out.gain
  let end = now + 0.5
  if (kind === 'beep') {
    // two quick, thin beeps (scooter, motorcycle)
    lp.frequency.value = 2800
    osc('square', hz)
    osc('square', hz * 1.012)
    const a = 0.16 * vol
    g.setValueAtTime(0, now)
    g.linearRampToValueAtTime(a, now + 0.01)
    g.setValueAtTime(a, now + 0.11)
    g.linearRampToValueAtTime(0, now + 0.13)
    g.setValueAtTime(0, now + 0.19)
    g.linearRampToValueAtTime(a, now + 0.2)
    g.setValueAtTime(a, now + (opts.long ? 0.6 : 0.34))
    end = now + (opts.long ? 0.62 : 0.36)
    g.linearRampToValueAtTime(0, end)
  } else if (kind === 'dual') {
    // a car's two-tone horn (a major third apart)
    lp.frequency.value = 2200
    osc('sawtooth', hz)
    osc('sawtooth', hz * 1.26)
    const a = 0.13 * vol
    const len = opts.long ? 0.75 : 0.32
    g.setValueAtTime(0, now)
    g.linearRampToValueAtTime(a, now + 0.015)
    g.setValueAtTime(a, now + len)
    end = now + len + 0.04
    g.linearRampToValueAtTime(0, end)
  } else if (kind === 'air') {
    // truck / bus air horn: low chord, slow attack, a slight rise
    lp.frequency.value = 1500
    for (const m of [1, 1.26, 1.5]) {
      const o = osc('sawtooth', hz * m * 0.97)
      o.frequency.linearRampToValueAtTime(hz * m, now + 0.12)
    }
    const a = 0.12 * vol
    const len = opts.long ? 1.1 : 0.62
    g.setValueAtTime(0, now)
    g.linearRampToValueAtTime(a, now + 0.06)
    g.setValueAtTime(a, now + len)
    end = now + len + 0.12
    g.linearRampToValueAtTime(0, end)
  } else {
    // auto-rickshaw bulb horn: "paa-paa"
    lp.frequency.value = 2400
    const o = osc('square', hz)
    const a = 0.14 * vol
    for (const t0 of [0, 0.2]) {
      o.frequency.setValueAtTime(hz * 1.1, now + t0)
      o.frequency.exponentialRampToValueAtTime(hz * 0.7, now + t0 + 0.15)
      g.setValueAtTime(0, now + t0)
      g.linearRampToValueAtTime(a, now + t0 + 0.015)
      g.linearRampToValueAtTime(0, now + t0 + 0.16)
    }
    end = now + 0.38
  }
  for (const o of oscs) {
    o.start(now)
    o.stop(end + 0.05)
  }
  oscs[0].onended = () => {
    tail.disconnect()
    out.disconnect()
  }
}

/* ------------------------------------------------------------------ engine hum */

let engine: { a: OscillatorNode; b: OscillatorNode; lp: BiquadFilterNode; g: GainNode } | null = null

/**
 * Engine hum for the vehicle you drive. Call every frame while driving with rpm 0..1 and throttle 0..1;
 * call with on = false when you get out. Very quiet on purpose.
 */
export function setEngine(on: boolean, hz = 60, rpm = 0, throttle = 0) {
  const c = live()
  if (!c || !master) {
    if (engine && ctx) engine.g.gain.setTargetAtTime(0, ctx.currentTime, 0.05)
    return
  }
  const now = c.currentTime
  if (!on) {
    if (engine) engine.g.gain.setTargetAtTime(0, now, 0.12)
    return
  }
  if (!engine) {
    const g = c.createGain()
    g.gain.value = 0
    g.connect(master)
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 300
    lp.Q.value = 0.8
    lp.connect(g)
    const a = c.createOscillator()
    a.type = 'sawtooth'
    const b = c.createOscillator()
    b.type = 'square'
    a.connect(lp)
    b.connect(lp)
    a.start()
    b.start()
    engine = { a, b, lp, g }
  }
  const f = hz
  engine.a.frequency.setTargetAtTime(f, now, 0.05)
  engine.b.frequency.setTargetAtTime(f * 0.5, now, 0.05)
  engine.lp.frequency.setTargetAtTime(180 + 700 * rpm + 300 * throttle, now, 0.08)
  engine.g.gain.setTargetAtTime(0.022 + 0.02 * throttle + 0.012 * rpm, now, 0.08)
}

/** A short scrape / thud when you hit something (strength 0..1). */
export function bump(strength: number) {
  const c = live()
  if (!c || !master || strength < 0.08) return
  const now = c.currentTime
  const len = 0.18 + 0.2 * strength
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2)
  const src = c.createBufferSource()
  src.buffer = buf
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 500 + 900 * strength
  const g = c.createGain()
  g.gain.value = 0.25 * Math.min(1, strength)
  src.connect(lp)
  lp.connect(g)
  g.connect(master)
  src.start(now)
  src.onended = () => g.disconnect()
}

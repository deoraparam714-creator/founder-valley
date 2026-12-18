import { clamp01, lifeAverage, type Life, type LifeMeters } from './life'
import type { Resources } from './types'

/** Pure life-mode rules shared by the store and the balance simulation. */

/** Pitch-room presence: a rested, happy founder pitches better; a wrecked one doesn't. */
export function lifePitch(l: LifeMeters) {
  const avg = lifeAverage(l)
  return avg >= 70 ? 1 : avg < 30 ? -1 : 0
}

export function addLife(l: Life, d: Partial<LifeMeters>): Life {
  return {
    ...l,
    social: clamp01(l.social + (d.social ?? 0)),
    functional: clamp01(l.functional + (d.functional ?? 0)),
    emotional: clamp01(l.emotional + (d.emotional ?? 0)),
  }
}

const clampN = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

/** How a work decision spills into the founder's life. */
export function lifeFromDecision(
  delta: Partial<Resources>,
  explicit: Partial<LifeMeters> | undefined,
  months: number,
  runway: number,
): Partial<LifeMeters> {
  const d = {
    emotional: clampN((delta.morale ?? 0) * 0.4, -5, 5) + ((delta.mrr ?? 0) > 0 ? 3 : 0) + (runway < 3 ? -4 : 0),
    social: clampN((delta.brand ?? 0) * 0.5, -4, 5),
    functional: -Math.max(0, months - 1) * 3,
  }
  if (explicit) {
    d.emotional += explicit.emotional ?? 0
    d.social += explicit.social ?? 0
    d.functional += explicit.functional ?? 0
  }
  const r = (v: number) => Math.round(v)
  return { social: r(d.social), functional: r(d.functional), emotional: r(d.emotional) }
}


import { create } from 'zustand'

export type POV = 'third' | 'first'

const KEY = 'fv-pov'
const initial = (): POV => {
  try {
    return localStorage.getItem(KEY) === 'first' ? 'first' : 'third'
  } catch {
    return 'third'
  }
}

/** Camera point of view on the street: over-the-shoulder third person, or first person at eye height. */
export const usePOV = create<{ pov: POV; toggle: () => void }>((set, get) => ({
  pov: initial(),
  toggle: () => {
    const pov: POV = get().pov === 'third' ? 'first' : 'third'
    try {
      localStorage.setItem(KEY, pov)
    } catch {
      /* private mode */
    }
    set({ pov })
  },
}))

/** First-person look pitch (radians, + is up). Mutable, read every frame. */
export const look = { pitch: -0.05 }

/**
 * Shared camera state (mutable, read every frame).
 *  - yaw: which way the third-person camera looks (same convention as headings: 0 = +z / south, π = north).
 *    Walking input is relative to it; the chase camera swings it behind the vehicle; it stays where it was
 *    when you get out. π is the original street view (looking north at the shop fronts).
 *  - lookYaw: extra look-around offset while driving (mouse drag), springs back.
 *  - shake: 0..1 collision shake, decays in the camera rig.
 */
export const camState = { yaw: Math.PI, lookYaw: 0, shake: 0 }

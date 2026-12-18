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

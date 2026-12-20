/**
 * "Press E / tap the button" interactions: walk up to a place's door or a parked vehicle and act on it.
 *
 *   setInteractables('vehicles', [...])   // a system registers (or replaces) its own list
 *   setExitHandler(() => ...)             // the driving system: what E does while you are in a vehicle
 *   interact()                            // E key, F key, or the on-screen button
 *   useInteract((s) => s.target)          // HUD prompt ("E · Drive scooter")
 *
 * updateInteract() runs every frame from <InteractTracker/> (World.tsx); it allocates nothing.
 */
import { create } from 'zustand'

export interface Interactable {
  id: string
  kind: 'place' | 'vehicle' | 'other'
  x: number
  z: number
  /** trigger radius (metres) */
  r: number
  /** what it is ("Ravi's Chai Point", "Scooter") */
  label: string
  /** what pressing does ("Enter", "Drive", "Rent") */
  verb: string
  act: () => void
  /** optional gate, checked each frame (false = hidden) */
  enabled?: () => boolean
}

const groups = new Map<string, Interactable[]>()
let flat: Interactable[] = []

export function setInteractables(group: string, list: Interactable[]) {
  groups.set(group, list)
  flat = [...groups.values()].flat()
}

interface InteractState {
  target: Interactable | null
  /** true while the player is in a vehicle (E then means "exit") */
  driving: boolean
}

export const useInteract = create<InteractState>(() => ({ target: null, driving: false }))

let exitHandler: (() => void) | null = null
/** The driving system registers what "interact" does while you are in a vehicle (get out). */
export function setExitHandler(fn: (() => void) | null) {
  exitHandler = fn
}

/** Pick the nearest enabled interactable around (x, z). Call once per frame. */
export function updateInteract(x: number, z: number, driving: boolean, allowed: boolean) {
  let best: Interactable | null = null
  if (allowed && !driving) {
    let bd = Infinity
    for (const it of flat) {
      const dx = it.x - x
      const dz = it.z - z
      const d2 = dx * dx + dz * dz
      if (d2 > it.r * it.r || d2 >= bd) continue
      if (it.enabled && !it.enabled()) continue
      bd = d2
      best = it
    }
  }
  const s = useInteract.getState()
  if (s.target !== best || s.driving !== driving) useInteract.setState({ target: best, driving })
}

/** E / F / the on-screen button. */
export function interact() {
  const s = useInteract.getState()
  if (s.driving) {
    exitHandler?.()
    return
  }
  s.target?.act()
}

/** Don't steal keys while someone is typing (chat, the idea box). */
export function typingInField(): boolean {
  const el = document.activeElement as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

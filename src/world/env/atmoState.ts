/**
 * Mutable, per-frame atmosphere state shared by the world (kept out of React so nothing re-renders per frame).
 *
 * Atmosphere.tsx writes it every frame while a time-of-day blend runs; anything else may read it in useFrame:
 *   import { atmo } from './env/atmoState'
 *   useFrame(() => { mat.emissiveIntensity = 0.2 + atmo.night * 2 })
 * or bind a numeric property declaratively with nightBind()/useNightBind() and let Atmosphere drive it.
 */
import { useEffect } from 'react'
import * as THREE from 'three'
import type { TimeOfDay } from '../../game/life'

export const atmo = {
  /** 0 = full daylight … 1 = full night (evening ≈ 0.4: lamps and signs are coming on) */
  night: 0.4,
  /** 0..1, how much of the golden-hour look is in the blend */
  dusk: 1,
  /** direction TOWARDS the sun (or the moon at night), unit length */
  sunDir: new THREE.Vector3(-0.8, 0.22, 0.55).normalize(),
  /** the time the blend is heading to */
  time: 'evening' as TimeOfDay,
  /** current fog end distance (scaled by quality and camera height); geometry beyond it can be hidden */
  fogFar: 230,
  /** the fog colour, for materials that do their own haze (the horizon ring) */
  fogColor: new THREE.Color('#c9d6e1'),
}

/** Sky dome uniforms (Sky.tsx reads them, Atmosphere.tsx writes them). */
export const skyUniforms = {
  top: { value: new THREE.Color('#2a3a6e') },
  mid: { value: new THREE.Color('#b06a7a') },
  horizon: { value: new THREE.Color('#ff9a5c') },
  below: { value: new THREE.Color('#d98a6c') },
  sunColor: { value: new THREE.Color('#ffb070') },
  cloudColor: { value: new THREE.Color('#ffc2a0') },
  cloudAmt: { value: 0.5 },
  sunDir: { value: atmo.sunDir },
  night: { value: 0.4 },
  time: { value: 0 },
}

/** Street lamp geometry shared by Street.tsx (meshes) and Atmosphere.tsx (night point lights). Pole at (x, 0, 0.9). */
export const LAMP = { poleZ: 0.9, headY: 5.4, headZ: 2.2 }

// --------------------------------------------------------------- night bindings

interface Binding {
  target: Record<string, unknown>
  key: string
  day: number
  night: number
  /** optional curve applied to atmo.night before lerping (e.g. lights snap on faster than the sky darkens) */
  pow: number
}
const bindings = new Set<Binding>()

/**
 * Drive `target[key]` from `day` (night = 0) to `night` (night = 1). Returns an unbind function.
 * Typical use: emissiveIntensity of lamp bulbs, lit windows, sign lightboxes; opacity of light pools/cones.
 */
export function nightBind(target: object, key: string, day: number, night: number, pow = 1): () => void {
  const b: Binding = { target: target as Record<string, unknown>, key, day, night, pow }
  bindings.add(b)
  b.target[key] = day + (night - day) * Math.pow(atmo.night, pow)
  return () => {
    bindings.delete(b)
  }
}

/** React helper around nightBind for materials created in useMemo / module scope. */
export function useNightBind(target: object | null | undefined, key: string, day: number, night: number, pow = 1) {
  useEffect(() => {
    if (!target) return
    return nightBind(target, key, day, night, pow)
  }, [target, key, day, night, pow])
}

/** Called by Atmosphere every frame. */
export function applyNightBindings() {
  const n = atmo.night
  for (const b of bindings) {
    const k = b.pow === 1 ? n : Math.pow(n, b.pow)
    b.target[b.key] = b.day + (b.night - b.day) * k
  }
}

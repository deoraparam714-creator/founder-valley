/**
 * Graphics quality: a tiny persisted store + post-processing that only runs on 'high'.
 *
 *   const quality = useGraphics((s) => s.quality)      // 'high' | 'low'
 *   useGraphics.getState().setQuality('low')           // persisted to localStorage 'fv-gfx'
 *   <Canvas dpr={dprFor(quality)}> … <PostFX /> </Canvas>
 *
 * Default: 'low' on touch devices (pointer: coarse), 'high' otherwise.
 * Low = no post-processing, 1024 shadow map, 2 lamp point lights, dpr ≤ 1.5.
 */
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { useFrame } from '@react-three/fiber'
import { ToneMappingMode, type BloomEffect } from 'postprocessing'
import { useRef } from 'react'
import { create } from 'zustand'
import { atmo } from './env/atmoState'

export type Quality = 'high' | 'low'
const KEY = 'fv-gfx'

function initialQuality(): Quality {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'high' || v === 'low') return v
  } catch {
    /* storage blocked */
  }
  try {
    if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) return 'low'
  } catch {
    /* no matchMedia */
  }
  return 'high'
}

interface GraphicsState {
  quality: Quality
  setQuality: (q: Quality) => void
  /** alias of setQuality (spec name) */
  set: (q: Quality) => void
}

export const useGraphics = create<GraphicsState>((setState) => {
  const setQuality = (q: Quality) => {
    try {
      localStorage.setItem(KEY, q)
    } catch {
      /* ignore */
    }
    setState({ quality: q })
  }
  return { quality: initialQuality(), setQuality, set: setQuality }
})

/** Canvas `dpr` for a quality level. */
export function dprFor(q: Quality): [number, number] {
  return q === 'high' ? [1, 2] : [1, 1.5]
}

/** Shadow map size for a quality level (Atmosphere applies it). */
export function shadowSizeFor(q: Quality) {
  return q === 'high' ? 2048 : 1024
}

/** City knobs per quality: near-detail radius (m), pedestrians, fog distance scale, real point lights. */
export function cityDetailFor(q: Quality) {
  return q === 'high'
    ? { near: 220, peds: 120, fogScale: 1, lamps: 4, trees: 1 }
    : { near: 125, peds: 45, fogScale: 0.72, lamps: 2, trees: 0.6 }
}

/** Bloom tracks the time of day: barely there in daylight, generous on lamps/signs at night. */
function NightBloom() {
  const ref = useRef<BloomEffect>(null)
  useFrame(() => {
    const b = ref.current
    if (!b) return
    const n = atmo.night
    b.intensity = 0.18 + n * 0.85
    b.luminanceMaterial.threshold = 1.25 - n * 0.55
  })
  return <Bloom ref={ref} mipmapBlur intensity={0.5} luminanceThreshold={1} luminanceSmoothing={0.25} radius={0.7} />
}

/** Post-processing for quality 'high' (null on 'low'). Mount inside <Canvas>, after the scene. */
export function PostFX() {
  const quality = useGraphics((s) => s.quality)
  if (quality !== 'high') return null
  return (
    <EffectComposer multisampling={4} enableNormalPass={false}>
      <NightBloom />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.32} darkness={0.42} eskil={false} />
    </EffectComposer>
  )
}

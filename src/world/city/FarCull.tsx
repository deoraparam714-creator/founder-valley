import { useFrame } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import type * as THREE from 'three'

/**
 * Hides its children while the camera is more than `dist` metres (on the ground plane) from (x, z). Used for the
 * hand-built original street, which the city's merged far chunks stand in for from a distance.
 */
export function FarCull({ x = 0, z = -5, dist = 230, children }: { x?: number; z?: number; dist?: number; children: ReactNode }) {
  const g = useRef<THREE.Group>(null!)
  const tick = useRef(0)
  useFrame(({ camera }) => {
    if (--tick.current > 0) return
    tick.current = 8
    const p = camera.position
    const v = (p.x - x) ** 2 + (p.z - z) ** 2 < dist * dist
    if (g.current.visible !== v) g.current.visible = v
  })
  return <group ref={g}>{children}</group>
}

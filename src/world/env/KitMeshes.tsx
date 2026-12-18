import { useEffect } from 'react'
import type * as THREE from 'three'
import { mats, type MatKey } from './materials'

const NO_CAST: MatKey[] = ['glass', 'glassLit', 'glassClear', 'shopGlow', 'bulb']

/** Render the merged output of a Kit: one mesh (one draw call) per material. Disposes geometry on unmount. */
export function KitMeshes({
  parts,
  cast = true,
  receive = true,
}: {
  parts: { key: MatKey; geometry: THREE.BufferGeometry }[]
  cast?: boolean
  receive?: boolean
}) {
  const M = mats()
  useEffect(() => () => parts.forEach((p) => p.geometry.dispose()), [parts])
  return (
    <>
      {parts.map((p) => (
        <mesh
          key={p.key}
          geometry={p.geometry}
          material={M[p.key]}
          castShadow={cast && !NO_CAST.includes(p.key)}
          receiveShadow={receive}
        />
      ))}
    </>
  )
}

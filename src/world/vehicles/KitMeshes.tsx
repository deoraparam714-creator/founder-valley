import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { castsShadow, ensureEnv, getMat, type Parts } from './kit'

/** One mesh per material key of a built Kit. */
export function KitMeshes({ parts, shadows = true }: { parts: Parts; shadows?: boolean }) {
  return (
    <>
      {Object.keys(parts).map((k) => (
        <mesh key={k} geometry={parts[k]} material={getMat(k)} castShadow={shadows && castsShadow(k)} receiveShadow={shadows} />
      ))}
    </>
  )
}

/** Bake the shared reflection environment once (paint, chrome, glass). Call before rendering KitMeshes. */
export function useKitEnv() {
  const gl = useThree((s) => s.gl)
  useMemo(() => ensureEnv(gl), [gl])
}

/** Build Kit parts in a memo and dispose them when the inputs change or on unmount. */
export function useParts(build: () => Parts, deps: unknown[]) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const parts = useMemo(build, deps)
  useEffect(() => () => Object.values(parts).forEach((g) => g.dispose()), [parts])
  return parts
}

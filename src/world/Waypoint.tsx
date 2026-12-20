import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { routeTo, useNav } from '../game/nav'
import { player } from './playerState'

/**
 * The waypoint in the 3D world: a tall soft light column you can see over rooftops, plus a ground ring.
 * Also keeps the GPS route fresh (recomputed when the founder has moved a few metres).
 */
export function Waypoint() {
  const wp = useNav((s) => s.waypoint)
  const beam = useRef<THREE.Group>(null!)
  const ring = useRef<THREE.Mesh>(null!)
  const last = useRef({ x: 1e9, z: 1e9, t: 0 })
  const beamMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffd166',
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      }),
    [],
  )
  useEffect(() => () => beamMat.dispose(), [beamMat])
  useEffect(() => {
    last.current = { x: 1e9, z: 1e9, t: 0 }
  }, [wp])

  useFrame(({ clock }) => {
    const nav = useNav.getState()
    const w = nav.waypoint
    if (!w) return
    const t = clock.elapsedTime
    const dx = player.pos.x - last.current.x
    const dz = player.pos.z - last.current.z
    if (dx * dx + dz * dz > 36 || t - last.current.t > 4) {
      last.current = { x: player.pos.x, z: player.pos.z, t }
      const r = routeTo(player.pos.x, player.pos.z, w.x, w.z)
      nav.setRoute(r.points, r.distance)
    }
    const near = Math.hypot(player.pos.x - w.x, player.pos.z - w.z)
    // your own waypoint clears when you arrive (quest waypoints move on by themselves)
    if (near < 5 && !w.label.startsWith('★ ')) {
      nav.setWaypoint(null)
      return
    }
    // fade the column out as you arrive so it doesn't swallow the door
    beamMat.opacity = THREE.MathUtils.clamp((near - 6) / 30, 0.06, 1) * (0.26 + Math.sin(t * 2.2) * 0.06)
    beam.current.rotation.y = t * 0.4
    ring.current.scale.setScalar(1 + ((t * 0.6) % 1) * 0.8)
    ;(ring.current.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - ((t * 0.6) % 1))
  })

  if (!wp) return null
  return (
    <group position={[wp.x, 0, wp.z]}>
      <group ref={beam}>
        <mesh position={[0, 30, 0]} material={beamMat}>
          <cylinderGeometry args={[0.9, 1.4, 60, 16, 1, true]} />
        </mesh>
        <mesh position={[0, 30, 0]} material={beamMat}>
          <cylinderGeometry args={[0.35, 0.5, 60, 10, 1, true]} />
        </mesh>
      </group>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <ringGeometry args={[1.1, 1.35, 40]} />
        <meshBasicMaterial color="#ffd166" transparent opacity={0.7} depthWrite={false} />
      </mesh>
    </group>
  )
}

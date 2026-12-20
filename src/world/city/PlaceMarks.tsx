/**
 * The live parts of the places: their names in 3D text (only near the camera) and the glowing door markers
 * (one instanced gem, ring and disc for every door, a "WALK IN" label at the door the player stands at).
 * The buildings themselves are static chunk geometry (places.ts).
 */
import { Text } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { FONTS } from '../fonts'
import { player } from '../playerState'
import { PLACE_DOORS, PLACE_SIGNS } from './places'

/** Place names: drei Text, hidden beyond `radius` of the camera (checked a few times a second). */
export function PlaceLabels({ radius }: { radius: number }) {
  const refs = useRef<(THREE.Object3D | null)[]>([])
  const tick = useRef(0)
  useFrame(({ camera }) => {
    if (tick.current++ % 8) return
    const r2 = radius * radius
    for (let i = 0; i < PLACE_SIGNS.length; i++) {
      const o = refs.current[i]
      if (!o) continue
      const s = PLACE_SIGNS[i]
      const d2 = (camera.position.x - s.x) ** 2 + (camera.position.z - s.z) ** 2
      o.visible = d2 < r2
    }
  })
  return (
    <group name="city-place-labels">
      {PLACE_SIGNS.map((s, i) => (
        <Text
          key={i}
          ref={(o: THREE.Object3D | null) => {
            refs.current[i] = o
          }}
          position={[s.x, s.y, s.z]}
          rotation={[0, s.ry, 0]}
          font={s.font === 'display' ? FONTS.displayBold : FONTS.sans}
          fontSize={s.size}
          maxWidth={s.maxWidth}
          color={s.color}
          anchorX="center"
          anchorY="middle"
          textAlign="center"
          letterSpacing={s.font === 'sans' ? 0.04 : 0.01}
          visible={false}
        >
          {s.text}
        </Text>
      ))}
    </group>
  )
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _up = new THREE.Vector3(0, 1, 0)
const _flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)

/** Glowing door markers like the original street's: a spinning gem, a pulsing ring and a soft disc. */
export function DoorMarkers() {
  const n = PLACE_DOORS.length
  const { gems, rings, discs, ringMat } = useMemo(() => {
    const gemMat = new THREE.MeshBasicMaterial({ toneMapped: false })
    const ringMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false })
    const discMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.18, depthWrite: false })
    const gems = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.32, 0), gemMat, n)
    const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.7, 0.85, 40), ringMat, n)
    const discs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.7, 32), discMat, n)
    const c = new THREE.Color()
    PLACE_DOORS.forEach((d, i) => {
      c.set(d.color)
      discs.setColorAt(i, c)
      rings.setColorAt(i, c)
      gems.setColorAt(i, c.multiplyScalar(2.2))
      _m.compose(_p.set(d.x, 0.035, d.z), _flat, _s.set(1, 1, 1))
      discs.setMatrixAt(i, _m)
    })
    for (const m of [gems, rings, discs]) {
      m.frustumCulled = false
      m.instanceMatrix.needsUpdate = true
    }
    gems.name = 'city-door-gems'
    return { gems, rings, discs, ringMat }
  }, [n])
  const label = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const p = (t * 0.8) % 1
    ringMat.opacity = 0.55 * (1 - p)
    _q.setFromAxisAngle(_up, t * 1.4)
    const y = 2.95 + Math.sin(t * 2) * 0.1
    const rs = 0.6 + p * 1.1
    let best = -1
    let bd = 25
    for (let i = 0; i < n; i++) {
      const d = PLACE_DOORS[i]
      gems.setMatrixAt(i, _m.compose(_p.set(d.x, y, d.z), _q, _s.set(1, 1, 1)))
      rings.setMatrixAt(i, _m.compose(_p.set(d.x, 0.04, d.z), _flat, _s.set(rs, rs, rs)))
      const dd = (player.pos.x - d.x) ** 2 + (player.pos.z - d.z) ** 2
      if (dd < bd) ((bd = dd), (best = i))
    }
    gems.instanceMatrix.needsUpdate = true
    rings.instanceMatrix.needsUpdate = true
    const g = label.current
    if (best >= 0) g.position.set(PLACE_DOORS[best].x, 3.5, PLACE_DOORS[best].z)
    g.scale.setScalar(THREE.MathUtils.lerp(g.scale.x, best >= 0 ? 1 : 0, 0.15))
    g.visible = g.scale.x > 0.02
  })
  return (
    <group name="city-doors">
      <primitive object={gems} />
      <primitive object={rings} />
      <primitive object={discs} />
      <group ref={label} scale={0}>
        <Billboarded>
          <Text font={FONTS.sans} fontSize={0.26} color="#fff4e6" outlineWidth={0.018} outlineColor="#1b1530" anchorX="center" letterSpacing={0.12}>
            WALK IN
          </Text>
        </Billboarded>
      </group>
    </group>
  )
}

/** Keeps its children turned toward the camera (about y). */
function Billboarded({ children }: { children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null!)
  useFrame(({ camera }) => {
    const p = g.current.parent
    if (!p) return
    g.current.rotation.y = Math.atan2(camera.position.x - p.position.x, camera.position.z - p.position.z)
  })
  return <group ref={g}>{children}</group>
}

/**
 * Ambient Bengaluru traffic on the far side of the road: autos, scooters with riders, hatchbacks and an
 * occasional green-and-cream city bus. Two lanes only (India drives on the left):
 *   z ≈ 7.8 moving +x, z ≈ 9.55 moving -x. Vehicles loop along x ∈ [-60, 60].
 * Everything except the bus is instanced (one draw call per material per vehicle type, wheels included);
 * the frame loop allocates nothing. ≤ 10 vehicles.
 *
 * Also exports BusStop, a kerb-side shelter prop (the lead places it and adds obstacles).
 */
import { Text } from '@react-three/drei'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { FONTS } from './fonts'
import { wheelMatrix } from './Vehicles'
import { castsShadow, getMat, Kit, type Parts } from './vehicles/kit'
import { KitMeshes, useKitEnv } from './vehicles/KitMeshes'
import { autoModel, busModel, hatchModel, scooterModel, type Model } from './vehicles/models'

type TType = 'auto' | 'scooter' | 'hatch' | 'bus'

export const TRAFFIC_LANES = [
  { z: 7.8, dir: 1, speed: 6.2 },
  { z: 9.55, dir: -1, speed: 7.6 },
] as const

const SPAN = 120 // x ∈ [-60, 60]

interface Slot {
  type: TType
  lane: 0 | 1
  off: number
  /** only shows up on every other lap */
  occasional?: boolean
}

const SLOTS: Slot[] = [
  { type: 'bus', lane: 0, off: 0, occasional: true },
  { type: 'auto', lane: 0, off: 25 },
  { type: 'scooter', lane: 0, off: 47 },
  { type: 'hatch', lane: 0, off: 71 },
  { type: 'auto', lane: 0, off: 96 },
  { type: 'auto', lane: 1, off: 8 },
  { type: 'scooter', lane: 1, off: 33 },
  { type: 'hatch', lane: 1, off: 57 },
  { type: 'scooter', lane: 1, off: 82 },
  { type: 'auto', lane: 1, off: 104 },
]

const TINTS: Record<string, string[]> = {
  'hatch:paintInst': ['#e8e8e4', '#a7acb1', '#a3231c', '#27466f', '#3b3b3d'],
  'scooter:paintInst': ['#d9d9d4', '#1d5aa0', '#8e1b1b', '#2a2a2c', '#5f8a3a'],
  'scooter:shirt': ['#2d6cdf', '#e8e2d0', '#8b1e3f', '#3f7d4f', '#f0b429'],
  'scooter:helmet': ['#121212', '#c8102e', '#efefef', '#1f4e9c', '#d7b021'],
}

const models: Partial<Record<TType, Model>> = {}
function trafficModel(t: TType): Model {
  let m = models[t]
  if (!m) {
    m = t === 'auto' ? autoModel() : t === 'scooter' ? scooterModel({ paint: 'paintInst', rider: true }) : t === 'hatch' ? hatchModel() : busModel()
    models[t] = m
  }
  return m
}

interface Fleet {
  type: TType
  model: Model
  slots: number[] // indices into SLOTS
  bodies: THREE.InstancedMesh[]
  wheels: THREE.InstancedMesh[]
}

// scratch
const _mv = new THREE.Matrix4()
const _mw = new THREE.Matrix4()
const _mo = new THREE.Matrix4()
const _pos = new THREE.Vector3()
const _quat = new THREE.Quaternion()
const _one = new THREE.Vector3(1, 1, 1)
const _Y = new THREE.Vector3(0, 1, 0)
const _zero = new THREE.Matrix4().makeScale(0, 0, 0)
const _col = new THREE.Color()

export function Traffic() {
  useKitEnv()
  const fleets = useMemo<Fleet[]>(() => {
    const out: Fleet[] = []
    for (const type of ['auto', 'scooter', 'hatch'] as const) {
      const model = trafficModel(type)
      const slots = SLOTS.map((s, i) => (s.type === type ? i : -1)).filter((i) => i >= 0)
      const mk = (parts: Parts, count: number, tint: boolean) =>
        Object.entries(parts).map(([key, g]) => {
          const im = new THREE.InstancedMesh(g, getMat(key), count)
          im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
          im.frustumCulled = false
          im.castShadow = castsShadow(key)
          im.receiveShadow = true
          const pal = tint ? TINTS[`${type}:${key}`] : undefined
          if (pal) for (let i = 0; i < count; i++) im.setColorAt(i, _col.set(pal[(i * 3 + type.length) % pal.length]))
          for (let i = 0; i < count; i++) im.setMatrixAt(i, _zero)
          return im
        })
      out.push({ type, model, slots, bodies: mk(model.parts, slots.length, true), wheels: mk(model.wheel, slots.length * model.wheels.length, false) })
    }
    return out
  }, [])
  useEffect(() => () => fleets.forEach((f) => [...f.bodies, ...f.wheels].forEach((m) => m.dispose())), [fleets])

  const bus = trafficModel('bus')
  const busGroup = useRef<THREE.Group>(null!)
  const busBody = useRef<THREE.Group>(null!)
  const busWheels = useRef<THREE.Group>(null!)
  const state = useMemo(() => ({ t: 0, angle: new Float32Array(SLOTS.length) }), [])

  useFrame((_, dt) => {
    const d = Math.min(dt, 0.1)
    state.t += d
    const t = state.t
    for (const f of fleets) {
      const nW = f.model.wheels.length
      for (let j = 0; j < f.slots.length; j++) {
        const si = f.slots[j]
        const placed = place(si, t, d, f.model.wheelR, state.angle)
        if (!placed) {
          for (const im of f.bodies) im.setMatrixAt(j, _zero)
          for (const im of f.wheels) for (let w = 0; w < nW; w++) im.setMatrixAt(j * nW + w, _zero)
          continue
        }
        for (const im of f.bodies) im.setMatrixAt(j, _mv)
        for (let w = 0; w < nW; w++) {
          wheelMatrix(_mw, f.model.wheels[w], state.angle[si])
          _mo.multiplyMatrices(_mv, _mw)
          for (const im of f.wheels) im.setMatrixAt(j * nW + w, _mo)
        }
      }
      for (const im of f.bodies) im.instanceMatrix.needsUpdate = true
      for (const im of f.wheels) im.instanceMatrix.needsUpdate = true
    }
    // the bus (single, not instanced: it carries route-sign text)
    const bi = 0
    const ok = place(bi, t, d, bus.wheelR, state.angle)
    const g = busGroup.current
    g.visible = ok
    if (ok) {
      _mv.decompose(g.position, g.quaternion, g.scale)
      const ws = busWheels.current.children
      for (let w = 0; w < ws.length; w++) {
        wheelMatrix(_mw, bus.wheels[w], state.angle[bi])
        _mw.decompose(ws[w].position, ws[w].quaternion, ws[w].scale)
      }
    }
  })

  return (
    <group>
      {fleets.map((f) => (
        <group key={f.type}>
          {[...f.bodies, ...f.wheels].map((m) => (
            <primitive key={m.uuid} object={m} />
          ))}
        </group>
      ))}
      <group ref={busGroup}>
        <group ref={busBody}>
          <KitMeshes parts={bus.parts} />
          <Text font={FONTS.mono} position={[0, 2.9, 5.2]} fontSize={0.22} color="#ffb13b" anchorX="center" anchorY="middle" letterSpacing={0.06}>
            201 KORAMANGALA
          </Text>
          <Text font={FONTS.mono} position={[1.275, 2.82, 3.6]} rotation={[0, Math.PI / 2, 0]} fontSize={0.17} color="#ffb13b" anchorX="center" anchorY="middle" letterSpacing={0.04}>
            201 KORAMANGALA
          </Text>
          <Text font={FONTS.mono} position={[0.62, 2.9, -5.21]} rotation={[0, Math.PI, 0]} fontSize={0.2} color="#ffb13b" anchorX="center" anchorY="middle">
            201
          </Text>
        </group>
        <group ref={busWheels}>
          {bus.wheels.map((_, i) => (
            <group key={i}>
              <KitMeshes parts={bus.wheel} />
            </group>
          ))}
        </group>
      </group>
    </group>
  )
}

/** Compute slot si's world matrix into _mv and advance its wheel angle. Returns false when hidden. */
function place(si: number, t: number, dt: number, wheelR: number, angle: Float32Array) {
  const s = SLOTS[si]
  const lane = TRAFFIC_LANES[s.lane]
  const wob = 1.2 * Math.sin(t * 0.37 + si * 1.7)
  const dist = s.off + lane.speed * t + wob
  const lap = Math.floor(dist / SPAN)
  const v = lane.speed + 1.2 * 0.37 * Math.cos(t * 0.37 + si * 1.7)
  angle[si] = (angle[si] + (v * dt) / wheelR) % (Math.PI * 2)
  if (s.occasional && lap % 2 !== 0) return false
  const u = dist - lap * SPAN - SPAN / 2
  const x = lane.dir > 0 ? u : -u
  const bob = Math.sin(t * 9 + si * 2.1) * 0.008 + Math.sin(t * 3.3 + si) * 0.006
  _pos.set(x, bob, lane.z)
  _quat.setFromAxisAngle(_Y, lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2)
  _mv.compose(_pos, _quat, _one)
  return true
}

/* ------------------------------------------------------------------ */
/* Bus stop shelter                                                    */
/* ------------------------------------------------------------------ */

let busStopParts: Parts | null = null
function buildBusStop(): Parts {
  const k = new Kit()
  const STEEL = '#59656b'
  const GREEN = '#2c6b4d'
  // footprint: x ∈ [-1.75, 1.75], z ∈ [-1.0, 0.25]; open side faces the road (+z)
  for (const x of [-1.65, 1.65])
    for (const z of [-0.9, 0.15]) {
      k.box('vcMetal', [0.07, 2.62, 0.07], [x, 1.31, z], STEEL)
      k.cyl('vc', 0.07, 0.08, 0.06, [x, 0.03, z], '#3a3a3a', undefined, 8)
    }
  // roof: gently sloping back, with a fascia strip carrying the sign
  k.box('vcGloss', [3.7, 0.08, 1.5], [0, 2.7, -0.35], GREEN, [0.07, 0, 0])
  k.box('vcGloss', [3.7, 0.32, 0.06], [0, 2.6, 0.42], '#f2efe6')
  k.box('vcGloss', [3.7, 0.04, 0.07], [0, 2.43, 0.42], GREEN)
  // back panel: perforated steel lower, clear upper
  k.box('vcMetal', [3.3, 0.9, 0.03], [0, 0.95, -0.92], '#7c8a90')
  k.box('glassClear', [3.3, 1.1, 0.02], [0, 1.95, -0.92])
  k.box('vcMetal', [3.3, 0.05, 0.05], [0, 1.4, -0.92], STEEL)
  // backlit ad lightbox at the right end
  k.box('vcMetal', [0.12, 1.9, 1.05], [1.66, 1.35, -0.38], '#2b3236')
  k.box('lit', [0.01, 1.7, 0.9], [1.6, 1.35, -0.38], '#f4ead2')
  k.box('lit', [0.01, 0.55, 0.85], [1.598, 1.82, -0.38], '#d8532b')
  // bench
  k.box('vcMetal', [2.6, 0.05, 0.42], [-0.25, 0.48, -0.62], '#8d989c')
  k.box('vcMetal', [2.6, 0.32, 0.04], [-0.25, 0.72, -0.84], '#8d989c', [-0.12, 0, 0])
  for (const x of [-1.4, -0.25, 0.9]) k.box('vcMetal', [0.05, 0.46, 0.36], [x, 0.23, -0.62], STEEL)
  // a stray dog asleep under the bench (it's Bengaluru)
  k.sphere('vcSoft', 0.22, [-0.8, 0.13, -0.55], '#9a6a3c', [1.5, 0.6, 0.85], 10)
  k.sphere('vcSoft', 0.1, [-0.48, 0.12, -0.42], '#8d5f34', [1.1, 0.9, 1.2], 8)
  k.sphere('vcSoft', 0.03, [-0.42, 0.2, -0.46], '#6b4526', undefined, 6)
  // a route pole at the kerb end
  k.cyl('vcMetal', 0.035, 0.035, 2.4, [-2.05, 1.2, 0.1], STEEL, undefined, 8)
  k.box('vcGloss', [0.5, 0.36, 0.03], [-2.05, 2.25, 0.1], '#f2efe6')
  k.box('vcGloss', [0.5, 0.08, 0.035], [-2.05, 2.39, 0.1], GREEN)
  busStopParts = k.build()
  return busStopParts
}

/**
 * Kerb-side bus shelter. Origin on the ground; footprint x ∈ [-2.1, 1.75], z ∈ [-1.0, 0.45],
 * open side toward +z (the road). Suggested obstacles (relative): {x:-1, z:-0.4, r:0.9}, {x:1, z:-0.4, r:0.9}.
 */
export function BusStop(props: ThreeElements['group']) {
  useKitEnv()
  const parts = busStopParts ?? buildBusStop()
  return (
    <group {...props}>
      <KitMeshes parts={parts} />
      <Text font={FONTS.sans} position={[0, 2.62, 0.46]} fontSize={0.17} color="#1f4d37" anchorX="center" anchorY="middle" letterSpacing={0.14}>
        BUS STOP · KORAMANGALA 5TH BLOCK
      </Text>
      <Text font={FONTS.mono} position={[-2.05, 2.2, 0.12]} fontSize={0.075} color="#222" anchorX="center" anchorY="middle" textAlign="center" lineHeight={1.25}>
        {'201  500D\n335E  KBS-11'}
      </Text>
      <Text font={FONTS.sans} position={[1.594, 1.82, -0.38]} rotation={[0, -Math.PI / 2, 0]} fontSize={0.1} color="#fff4e0" anchorX="center" anchorY="middle" textAlign="center" maxWidth={0.8}>
        HOME WIFI 300 MBPS
      </Text>
      <Text font={FONTS.sans} position={[1.594, 1.2, -0.38]} rotation={[0, -Math.PI / 2, 0]} fontSize={0.075} color="#3a2a22" anchorX="center" anchorY="middle" textAlign="center" maxWidth={0.8}>
        {'ONLY RS 499 A MONTH\nINSTALL TODAY'}
      </Text>
    </group>
  )
}

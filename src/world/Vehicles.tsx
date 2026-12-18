/**
 * The founder's own rides: second-hand scooter → classic cruiser → compact SUV → German luxury sedan.
 *
 * Conventions: origin on the ground at the vehicle centre, facing +z. India drives on the left and cars are
 * right-hand drive: facing +z the vehicle's right-hand side is -x, so the driver's seat / steering wheel are
 * at x < 0 (SEAT.x is negative for cars). Wheels spin from `motion.current.speed` (units/s; negative = reverse)
 * and the body bobs a little on its suspension while moving.
 */
import { Text } from '@react-three/drei'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { RideKind } from '../game/life'
import { FONTS } from './fonts'
import { Kit, getMat, castsShadow, paintKey, type Parts } from './vehicles/kit'
import { KitMeshes, useKitEnv } from './vehicles/KitMeshes'
import { bikeModel, luxuryModel, scooterModel, seatedFigure, suvModel, type Model } from './vehicles/models'

export type VehicleKind = Exclude<RideKind, 'bus'>

/**
 * Where the rider's hips go (vehicle-local, facing +z). For cars this is the driver's seat on the RIGHT
 * (x < 0, right-hand drive). hideRider: a 2.05-unit founder clips through the car roof, so cars expect the
 * rider hidden (Vehicle can draw its own small seated driver silhouette with `driver`).
 */
export const SEAT: Record<VehicleKind, { x: number; y: number; z: number; hideRider: boolean }> = {
  scooter: { x: 0, y: 0.9, z: -0.36, hideRider: false },
  bike: { x: 0, y: 1.0, z: -0.2, hideRider: false },
  suv: { x: -0.4, y: 0.72, z: -0.28, hideRider: true },
  luxury: { x: -0.4, y: 0.58, z: -0.32, hideRider: true },
}

/** Overall size (width x, height y, length z) for collision / parking. */
export const VEHICLE_DIMS: Record<VehicleKind, { w: number; h: number; l: number }> = {
  scooter: { w: 0.74, h: 1.36, l: 1.86 },
  bike: { w: 0.8, h: 1.42, l: 2.2 },
  suv: { w: 1.9, h: 1.68, l: 4.35 },
  luxury: { w: 2.0, h: 1.46, l: 5.08 },
}

const PLATE: Record<VehicleKind, string> = {
  scooter: 'KA 05 HX 3172',
  bike: 'KA 03 MR 8841',
  suv: 'KA 51 N 4420',
  luxury: 'KA 01 MZ 0001',
}

const cache: Partial<Record<VehicleKind, Model>> = {}
export function vehicleModel(kind: VehicleKind): Model {
  let m = cache[kind]
  if (!m) {
    m =
      kind === 'scooter'
        ? scooterModel({ paint: paintKey('#8c5450', { matte: true, rough: 0.72, metal: 0.05 }), worn: true, helmet: true })
        : kind === 'bike'
          ? bikeModel()
          : kind === 'suv'
            ? suvModel()
            : luxuryModel()
    cache[kind] = m
  }
  return m
}

const driverCache: Partial<Record<VehicleKind, Parts>> = {}
function driverParts(kind: VehicleKind) {
  let p = driverCache[kind]
  if (!p) {
    const s = SEAT[kind]
    const k = new Kit()
    // a slightly smaller silhouette so the head stays under the roof
    k.push([s.x, s.y, s.z], [0, 0, 0], [0.8, 0.8, 0.8])
    seatedFigure(k, {
      hip: [0, 0, 0],
      grip: [0.18, 0.5, 0.72],
      foot: [0.12, -0.45, 1.05],
      shirtKey: 'vc',
      shirtColor: '#2a2f3a',
      lean: -0.15,
    })
    k.pop()
    p = driverCache[kind] = k.build()
  }
  return p
}

/* ------------------------------------------------------------------ */
/* Spinning wheels (instanced: one draw call per wheel material)       */
/* ------------------------------------------------------------------ */

const _q = new THREE.Quaternion()
const _qy = new THREE.Quaternion()
const _qx = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _X = new THREE.Vector3(1, 0, 0)
const _Y = new THREE.Vector3(0, 1, 0)

/** Write wheel i's local matrix (axle along x, show-face outward, spun by `angle`). */
export function wheelMatrix(out: THREE.Matrix4, w: Model['wheels'][number], angle: number) {
  const mirrored = w.pos[0] < -0.01
  _qy.setFromAxisAngle(_Y, mirrored ? Math.PI : 0)
  _qx.setFromAxisAngle(_X, mirrored ? -angle : angle)
  _q.multiplyQuaternions(_qy, _qx)
  _p.set(w.pos[0], w.pos[1], w.pos[2])
  if (w.scale) _s.set(w.scale[0], w.scale[1], w.scale[2])
  else _s.set(1, 1, 1)
  return out.compose(_p, _q, _s)
}

function Wheels({ model, angle }: { model: Model; angle: { current: number } }) {
  const keys = Object.keys(model.wheel)
  const refs = useRef<(THREE.InstancedMesh | null)[]>([])
  useFrame(() => {
    for (let i = 0; i < model.wheels.length; i++) {
      wheelMatrix(_m, model.wheels[i], angle.current)
      for (const im of refs.current) if (im) im.setMatrixAt(i, _m)
    }
    for (const im of refs.current) if (im) im.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      {keys.map((k, j) => (
        <instancedMesh
          key={k}
          ref={(el) => {
            refs.current[j] = el
          }}
          args={[model.wheel[k], getMat(k), model.wheels.length]}
          castShadow={castsShadow(k)}
          receiveShadow
          frustumCulled={false}
        />
      ))}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Vehicle                                                             */
/* ------------------------------------------------------------------ */

export interface VehicleProps extends Omit<ThreeElements['group'], 'children'> {
  kind: VehicleKind
  /** mutable speed source (units/s), read every frame */
  motion?: { current: { speed: number } }
  /** draw a small seated driver silhouette behind the glass (cars only) */
  driver?: boolean
  /** number plates (3D text). Default true. */
  plates?: boolean
}

export function Vehicle({ kind, motion, driver = false, plates = true, ...group }: VehicleProps) {
  useKitEnv()
  const model = vehicleModel(kind)
  const body = useRef<THREE.Group>(null!)
  const angle = useRef(0)
  const isCar = kind === 'suv' || kind === 'luxury'
  const drv = useMemo(() => (driver && isCar ? driverParts(kind) : null), [driver, isCar, kind])

  useFrame((state, dt) => {
    const v = motion?.current.speed ?? 0
    const d = Math.min(dt, 0.1)
    angle.current = (angle.current + (v * d) / model.wheelR) % (Math.PI * 2)
    const k = Math.min(1, Math.abs(v) / 4)
    const t = state.clock.elapsedTime
    const b = body.current
    b.position.y = k * (Math.sin(t * 11.3) * 0.006 + Math.sin(t * 4.7) * 0.007) + (isCar ? 0.004 : 0)
    b.rotation.x = k * Math.sin(t * 3.9 + 1) * (isCar ? 0.004 : 0.006)
  })

  return (
    <group {...group}>
      <group ref={body}>
        <KitMeshes parts={model.parts} />
        {drv && <KitMeshes parts={drv} shadows={false} />}
        {plates &&
          model.plates.map((p, i) => (
            <Text
              key={i}
              font={FONTS.mono}
              position={p.pos}
              rotation={p.rot}
              fontSize={p.w * 0.14}
              color="#141414"
              anchorX="center"
              anchorY="middle"
              letterSpacing={0.02}
            >
              {PLATE[kind]}
            </Text>
          ))}
      </group>
      <Wheels model={model} angle={angle} />
    </group>
  )
}

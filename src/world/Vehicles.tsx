/**
 * Drivable vehicles, drawn one at a time (the one you drive, your own ride, other players' rides).
 * Parked rentals and city traffic are instanced in Traffic.tsx with the same shared geometry.
 *
 * Two looks per kind:
 *  - 'own': the founder's own rides (second-hand scooter → classic cruiser → compact SUV → German luxury sedan)
 *  - 'shared': rentals and traffic (paint taken from `paint`, the same geometry Traffic.tsx instances)
 *
 * Conventions: origin on the ground at the vehicle centre, facing +z. India drives on the left and cars are
 * right-hand drive: facing +z the vehicle's right-hand side is -x, so the driver's seat / steering wheel are
 * at x < 0 (SEAT.x is negative for cars). Wheels spin from `motion.current.speed` (m/s; negative = reverse),
 * front wheels steer with `motion.current.steer`, two-wheelers lean with `lean` (rad, + = to the left), cars
 * roll and pitch a little, and the body bobs on its suspension while moving.
 */
import { Text } from '@react-three/drei'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import { useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import type { RideKind } from '../game/life'
import type { DriveKind } from './city/plan'
import { SPECS } from './drive/specs'
import { FONTS } from './fonts'
import { Kit, getMat, castsShadow, paintKey, type Parts } from './vehicles/kit'
import { KitMeshes, useKitEnv } from './vehicles/KitMeshes'
import {
  autoModel,
  bikeModel,
  busModel,
  hatchModel,
  luxuryModel,
  scooterModel,
  seatedFigure,
  suvModel,
  truckModel,
  type Model,
} from './vehicles/models'

/** The founder's own rides (lifestyle tiers 1-4). */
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

/** The founder's own plate for a ride kind. */
export function ownPlate(kind: VehicleKind) {
  return PLATE[kind]
}

export const isOwnKind = (k: DriveKind): k is VehicleKind => k === 'scooter' || k === 'bike' || k === 'suv' || k === 'luxury'

const cache: Partial<Record<VehicleKind, Model>> = {}
/** The founder's own ride (distinct paint and details: the worn scooter with a helmet on the mirror, …). */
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

const shared: Partial<Record<DriveKind, Model>> = {}
/**
 * Rentals and traffic: one empty (no rider) model per kind. Body paint is the instance-tinted 'paintInst'
 * (draw it with `paint` for a single vehicle). Autos and buses keep their fixed liveries.
 */
export function sharedModel(kind: DriveKind): Model {
  let m = shared[kind]
  if (!m) {
    m =
      kind === 'scooter'
        ? scooterModel({ paint: 'paintInst' })
        : kind === 'bike'
          ? bikeModel({ paint: 'paintInst' })
          : kind === 'auto'
            ? autoModel({ driver: false })
            : kind === 'hatch'
              ? hatchModel()
              : kind === 'suv'
                ? suvModel({ paint: 'paintInst' })
                : kind === 'luxury'
                  ? luxuryModel({ paint: 'paintInst' })
                  : kind === 'truck'
                    ? truckModel()
                    : busModel()
    shared[kind] = m
  }
  return m
}

/** Model for a kind and look. */
export function modelFor(kind: DriveKind, look: 'own' | 'shared') {
  return look === 'own' && isOwnKind(kind) ? vehicleModel(kind) : sharedModel(kind)
}

const driverCache = new Map<string, Parts>()
/** Small seated driver silhouette for 4-wheelers (the founder model is too tall for a car roof). */
function driverParts(kind: DriveKind, shirt: string) {
  const key = `${kind}:${shirt}`
  let p = driverCache.get(key)
  if (!p) {
    const s = SPECS[kind].seat
    const k = new Kit()
    k.push([s.x, s.y, s.z], [0, 0, 0], [s.scale, s.scale, s.scale])
    seatedFigure(k, {
      hip: [0, 0, 0],
      grip: [0.18, 0.5, 0.72],
      foot: [0.12, -0.45, 1.05],
      shirtKey: 'vc',
      shirtColor: shirt,
      lean: -0.15,
    })
    k.pop()
    p = k.build()
    driverCache.set(key, p)
  }
  return p
}

/* ------------------------------------------------------------------ */
/* Spinning, steering wheels (instanced: one draw call per material)   */
/* ------------------------------------------------------------------ */

const _q = new THREE.Quaternion()
const _qy = new THREE.Quaternion()
const _qx = new THREE.Quaternion()
const _qs = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _X = new THREE.Vector3(1, 0, 0)
const _Y = new THREE.Vector3(0, 1, 0)

/** Write wheel i's local matrix (axle along x, show-face outward, spun by `angle`, front wheels steered). */
export function wheelMatrix(out: THREE.Matrix4, w: Model['wheels'][number], angle: number, steer = 0) {
  const mirrored = w.pos[0] < -0.01
  _qy.setFromAxisAngle(_Y, mirrored ? Math.PI : 0)
  _qx.setFromAxisAngle(_X, mirrored ? -angle : angle)
  _q.multiplyQuaternions(_qy, _qx)
  if (steer !== 0 && w.pos[2] > 0.05) {
    _qs.setFromAxisAngle(_Y, steer)
    _q.premultiply(_qs)
  }
  _p.set(w.pos[0], w.pos[1], w.pos[2])
  if (w.scale) _s.set(w.scale[0], w.scale[1], w.scale[2])
  else _s.set(1, 1, 1)
  return out.compose(_p, _q, _s)
}

function Wheels({ model, state }: { model: Model; state: { angle: number; steer: number } }) {
  const keys = Object.keys(model.wheel)
  const refs = useRef<(THREE.InstancedMesh | null)[]>([])
  useFrame(() => {
    for (let i = 0; i < model.wheels.length; i++) {
      wheelMatrix(_m, model.wheels[i], state.angle, state.steer)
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

export interface VehicleMotion {
  /** m/s along the heading (negative = reverse) */
  speed: number
  /** front wheel angle (rad, + = to the left) */
  steer?: number
  /** two-wheeler lean / car body roll (rad, + = toward the vehicle's left) */
  lean?: number
  /** nose-down pitch (rad) */
  pitch?: number
}

export interface PlateSpec {
  text: string
  /** private: black on white. rental: yellow on black (self-drive rental). commercial: black on yellow. */
  style: 'private' | 'rental' | 'commercial'
}

export interface VehicleProps extends Omit<ThreeElements['group'], 'children'> {
  kind: DriveKind
  /** 'own' (the founder's ride) or 'shared' (rentals, traffic look). Default: own where one exists. */
  look?: 'own' | 'shared'
  /** body colour for the shared look */
  paint?: string
  /** mutable motion source, read every frame */
  motion?: { current: VehicleMotion }
  /** draw a small seated driver silhouette behind the glass (4-wheelers), shirt colour */
  driver?: boolean | string
  /** number plates (3D text). Default true. */
  plates?: boolean
  plate?: PlateSpec
  /** clear glass for a camera sitting inside */
  cockpit?: boolean
  /** shadows (default true) */
  shadows?: boolean
  /** things riding on the body (the founder on a two-wheeler) */
  children?: ReactNode
}

const PLATE_COLORS = {
  private: { bg: null, ink: '#141414' },
  rental: { bg: '#121212', ink: '#f2c230' },
  commercial: { bg: '#f2c230', ink: '#141414' },
} as const

function paintMat(color: string) {
  return getMat(paintKey(color, { metal: 0.4, rough: 0.3 }))
}

export function Vehicle({
  kind,
  look,
  paint,
  motion,
  driver = false,
  plates = true,
  plate,
  cockpit = false,
  shadows = true,
  children,
  ...group
}: VehicleProps) {
  useKitEnv()
  const useLook = look ?? (isOwnKind(kind) ? 'own' : 'shared')
  const model = modelFor(kind, useLook)
  const spec = SPECS[kind]
  const tilt = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)
  const wheel = useRef({ angle: 0, steer: 0 })
  const two = spec.twoWheeler
  const drvShirt = typeof driver === 'string' ? driver : '#2a2f3a'
  const drv = useMemo(() => (driver && !spec.seat.show ? driverParts(kind, drvShirt) : null), [driver, kind, drvShirt, spec.seat.show])
  const plateSpec: PlateSpec = plate ?? { text: isOwnKind(kind) ? PLATE[kind] : 'KA 01 GK 0000', style: 'private' }
  const pc = PLATE_COLORS[plateSpec.style]

  const mats = useMemo(() => {
    const out: Record<string, THREE.Material> = {}
    for (const k of Object.keys(model.parts)) {
      let m = getMat(k)
      if (k === 'paintInst') m = paintMat(paint ?? '#d9d9d4')
      if (cockpit && k === 'glass') m = getMat('glassClear')
      out[k] = m
    }
    return out
  }, [model, paint, cockpit])

  useFrame((state, dt) => {
    const mo = motion?.current
    const v = mo?.speed ?? 0
    const d = Math.min(dt, 0.1)
    const w = wheel.current
    w.angle = (w.angle + (v * d) / model.wheelR) % (Math.PI * 2)
    w.steer = mo?.steer ?? 0
    const k = Math.min(1, Math.abs(v) / 4)
    const t = state.clock.elapsedTime
    const b = body.current
    const lean = mo?.lean ?? 0
    const pitch = mo?.pitch ?? 0
    b.position.y = k * (Math.sin(t * 11.3) * 0.006 + Math.sin(t * 4.7) * 0.007) + (two ? 0 : 0.004)
    if (two) {
      tilt.current.rotation.z = -lean
      b.rotation.set(k * Math.sin(t * 3.9 + 1) * 0.006 + pitch * 0.4, 0, 0)
    } else {
      tilt.current.rotation.z = 0
      b.rotation.set(k * Math.sin(t * 3.9 + 1) * 0.004 + pitch, 0, -lean)
    }
  })

  const parts = model.parts
  return (
    <group {...group}>
      <group ref={tilt}>
        <group ref={body}>
          {Object.keys(parts).map((k) => (
            <mesh
              key={k}
              geometry={parts[k]}
              material={mats[k]}
              castShadow={shadows && castsShadow(k)}
              receiveShadow={shadows}
            />
          ))}
          {drv && <KitMeshes parts={drv} shadows={false} />}
          {plates &&
            model.plates.map((p, i) => (
              <group key={i} position={p.pos} rotation={p.rot}>
                {pc.bg && (
                  <mesh position={[0, 0, 0.004]}>
                    <planeGeometry args={[p.w * 1.04, p.w * 0.27]} />
                    <meshStandardMaterial color={pc.bg} roughness={0.5} />
                  </mesh>
                )}
                <Text
                  font={FONTS.mono}
                  position={[0, 0, 0.008]}
                  fontSize={p.w * 0.14}
                  color={pc.ink}
                  anchorX="center"
                  anchorY="middle"
                  letterSpacing={0.02}
                >
                  {plateSpec.text}
                </Text>
              </group>
            ))}
          {children}
        </group>
        <Wheels model={model} state={wheel.current} />
      </group>
    </group>
  )
}

/**
 * City traffic and the parked rental fleet, instanced: one draw call per material per vehicle kind (wheels and
 * riders included), whatever the number of vehicles. The simulation lives in drive/traffic.ts (lanes, turns
 * along curves at junctions, signals, gaps, yielding, braking and honking for the player); this file only
 * draws it. Vehicles outside the view are skipped, riders only drawn up close. The frame loop allocates nothing.
 *
 * Also exports BusStop, a kerb-side shelter prop (the lead places it and adds obstacles).
 */
import { Text } from '@react-three/drei'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { DriveKind } from './city/plan'
import { currentVehicle, FLEET } from './drive/fleet'
import { DRIVE_KINDS, SPECS } from './drive/specs'
import { CARS, MAX_CARS, resetTraffic, stepTraffic, trafficConfig } from './drive/traffic'
import { FONTS } from './fonts'
import { useGraphics } from './graphics'
import { sharedModel, wheelMatrix } from './Vehicles'
import { castsShadow, getMat, Kit, type Parts } from './vehicles/kit'
import { KitMeshes, useKitEnv } from './vehicles/KitMeshes'
import { riderParts, type Model, type RiderKind } from './vehicles/models'

/** Tinted per instance: body paint, rider shirts, helmets. */
const TINT: Record<string, 'paint' | 'shirt' | 'helmet'> = { paintInst: 'paint', shirt: 'shirt', helmet: 'helmet' }

const RIDER: Record<DriveKind, RiderKind> = {
  scooter: 'scooter',
  bike: 'bike',
  auto: 'auto',
  hatch: 'car',
  suv: 'car',
  luxury: 'car',
  truck: 'car',
  bus: 'car',
}

/** Beyond this, riders and drivers aren't drawn (they're a few pixels tall). */
const RIDER_DIST = 75

interface Part {
  key: string
  mesh: THREE.InstancedMesh
  tint: 'paint' | 'shirt' | 'helmet' | null
}

interface Batch {
  kind: DriveKind
  model: Model
  cap: number
  bodies: Part[]
  wheels: THREE.InstancedMesh[]
  riders: Part[]
  /** for car-type drivers: the seat placement (the shared driver figure sits at the origin) */
  seat: THREE.Matrix4 | null
  n: number
  nr: number
}

// scratch
const _m = new THREE.Matrix4()
const _mw = new THREE.Matrix4()
const _mo = new THREE.Matrix4()
const _pos = new THREE.Vector3()
const _quat = new THREE.Quaternion()
const _qz = new THREE.Quaternion()
const _one = new THREE.Vector3(1, 1, 1)
const _Y = new THREE.Vector3(0, 1, 0)
const _Z = new THREE.Vector3(0, 0, 1)
const _col = new THREE.Color()
const _frustum = new THREE.Frustum()
const _proj = new THREE.Matrix4()
const _sphere = new THREE.Sphere()
const _dir = new THREE.Vector3()
const _sx = new THREE.Vector3()

function instanced(g: THREE.BufferGeometry, mat: THREE.Material, cap: number, key: string) {
  const im = new THREE.InstancedMesh(g, mat, cap)
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  im.frustumCulled = false
  im.castShadow = castsShadow(key)
  im.receiveShadow = true
  im.count = 0
  im.visible = false
  return im
}

let blobTex: THREE.Texture | null = null
function blobTexture() {
  if (blobTex) return blobTex
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(32, 32, 4, 32, 32, 32)
  g.addColorStop(0, 'rgba(0,0,0,0.85)')
  g.addColorStop(0.55, 'rgba(0,0,0,0.5)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  blobTex = new THREE.CanvasTexture(c)
  return blobTex
}

/** Parked rentals' paint as hex ints (computed once). */
const PARKED_PAINT = new Map<string, number>()
function paintOf(id: string, css: string) {
  let v = PARKED_PAINT.get(id)
  if (v === undefined) {
    v = new THREE.Color(css).getHex()
    PARKED_PAINT.set(id, v)
  }
  return v
}

export function Traffic() {
  useKitEnv()
  const quality = useGraphics((s) => s.quality)

  const { batches, byKind, blobs, root } = useMemo(() => {
    const root = new THREE.Group()
    root.name = 'traffic'
    const batches: Batch[] = []
    const byKind = {} as Record<DriveKind, Batch>
    for (const kind of DRIVE_KINDS) {
      const model = sharedModel(kind)
      const parked = FLEET.filter((d) => d.owner === 'rental' && d.kind === kind).length
      const cap = MAX_CARS + parked
      const bodies: Part[] = Object.keys(model.parts).map((key) => ({
        key,
        mesh: instanced(model.parts[key], getMat(key), cap, key),
        tint: TINT[key] === 'paint' ? 'paint' : null,
      }))
      const wheels = Object.keys(model.wheel).map((key) => instanced(model.wheel[key], getMat(key), cap * model.wheels.length, key))
      const rp = riderParts(RIDER[kind])
      const riders: Part[] = Object.keys(rp).map((key) => {
        const mesh = instanced(rp[key], getMat(key), MAX_CARS, key)
        mesh.castShadow = false
        return { key, mesh, tint: TINT[key] && TINT[key] !== 'paint' ? TINT[key] : null }
      })
      let seat: THREE.Matrix4 | null = null
      if (RIDER[kind] === 'car') {
        const s = SPECS[kind].seat
        const k = s.scale / 0.8
        seat = new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion(), new THREE.Vector3(k, k, k))
      }
      const b: Batch = { kind, model, cap, bodies, wheels, riders, seat, n: 0, nr: 0 }
      batches.push(b)
      byKind[kind] = b
      for (const p of bodies) root.add(p.mesh)
      for (const w of wheels) root.add(w)
      for (const r of riders) root.add(r.mesh)
    }
    // soft contact shadows under every vehicle (all there is on LOW)
    const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    const blobMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.5 })
    const blobs = new THREE.InstancedMesh(blobGeo, blobMat, MAX_CARS + FLEET.length)
    blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    blobs.frustumCulled = false
    blobs.renderOrder = -1
    blobs.count = 0
    root.add(blobs)
    return { batches, byKind, blobs, root }
  }, [])

  useEffect(() => {
    resetTraffic()
    return () => {
      for (const b of batches) {
        for (const p of b.bodies) p.mesh.dispose()
        for (const w of b.wheels) w.dispose()
        for (const r of b.riders) r.mesh.dispose()
      }
      blobs.geometry.dispose()
      ;(blobs.material as THREE.Material).dispose()
      blobs.dispose()
    }
  }, [batches, blobs])

  // LOW: fewer vehicles, no real shadows (the blobs do it); HIGH: real shadows from the bodies
  useEffect(() => {
    const high = quality === 'high'
    trafficConfig.target = high ? 40 : 16
    for (const b of batches) {
      for (const p of b.bodies) p.mesh.castShadow = high && castsShadow(p.key)
      for (const w of b.wheels) w.castShadow = high
    }
    ;(blobs.material as THREE.MeshBasicMaterial).opacity = high ? 0.3 : 0.55
  }, [quality, batches, blobs])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20)
    const cam = state.camera
    cam.getWorldDirection(_dir)
    stepTraffic(dt, performance.now() / 1000, cam.position.x, cam.position.z, _dir.x, _dir.z)

    _proj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    _frustum.setFromProjectionMatrix(_proj)
    for (const b of batches) {
      b.n = 0
      b.nr = 0
    }
    let nb = 0
    const cx = cam.position.x
    const cz = cam.position.z
    const t = state.clock.elapsedTime

    // AI traffic
    for (let i = 0; i < CARS.length; i++) {
      const c = CARS[i]
      if (!c.on) continue
      const b = byKind[c.kind]
      const sp = SPECS[c.kind]
      _sphere.center.set(c.x, sp.height / 2, c.z)
      _sphere.radius = sp.length / 2 + 1.5
      if (!_frustum.intersectsSphere(_sphere)) continue
      const bob = c.v > 0.5 ? Math.sin(t * 9 + i * 2.1) * 0.008 + Math.sin(t * 3.3 + i) * 0.006 : 0
      const near = Math.hypot(c.x - cx, c.z - cz) < RIDER_DIST
      nb = add(b, nb, c.x, bob, c.z, c.h, c.lean, c.wheel, c.steer, c.paint, near, c.shirt, c.helmet)
    }
    // the parked rentals (not the one you're driving: Player draws that)
    const cur = currentVehicle()
    for (const d of FLEET) {
      if (d.owner !== 'rental' || !d.active || d === cur) continue
      const sp = SPECS[d.kind]
      const bd = d.body
      _sphere.center.set(bd.x, sp.height / 2, bd.z)
      _sphere.radius = sp.length / 2 + 1.5
      if (!_frustum.intersectsSphere(_sphere)) continue
      nb = add(byKind[d.kind], nb, bd.x, 0, bd.z, bd.heading, bd.lean, 0, 0, paintOf(d.id, d.paint), false, 0, 0)
    }

    for (const b of batches) {
      for (const p of b.bodies) finish(p.mesh, b.n)
      for (const w of b.wheels) finish(w, b.n * b.model.wheels.length)
      for (const r of b.riders) finish(r.mesh, b.nr)
    }
    finish(blobs, nb)
  })

  /** Write one vehicle (and its rider) into its batch; returns the new blob count. */
  function add(
    b: Batch,
    nb: number,
    x: number,
    y: number,
    z: number,
    h: number,
    lean: number,
    wheel: number,
    steer: number,
    paint: number,
    rider: boolean,
    shirt: number,
    helmet: number,
  ) {
    if (b.n >= b.cap) return nb
    const i = b.n++
    _quat.setFromAxisAngle(_Y, h)
    if (lean !== 0) {
      _qz.setFromAxisAngle(_Z, -lean)
      _quat.multiply(_qz)
    }
    _pos.set(x, y, z)
    _m.compose(_pos, _quat, _one)
    for (const p of b.bodies) {
      p.mesh.setMatrixAt(i, _m)
      if (p.tint === 'paint') p.mesh.setColorAt(i, _col.setHex(paint))
    }
    const nw = b.model.wheels.length
    for (let w = 0; w < nw; w++) {
      wheelMatrix(_mw, b.model.wheels[w], wheel, steer)
      _mo.multiplyMatrices(_m, _mw)
      for (const wm of b.wheels) wm.setMatrixAt(i * nw + w, _mo)
    }
    if (rider) {
      const r = b.nr++
      if (b.seat) _mo.multiplyMatrices(_m, b.seat)
      else _mo.copy(_m)
      for (const p of b.riders) {
        p.mesh.setMatrixAt(r, _mo)
        if (p.tint === 'shirt') p.mesh.setColorAt(r, _col.setHex(shirt))
        else if (p.tint === 'helmet') p.mesh.setColorAt(r, _col.setHex(helmet))
      }
    }
    // contact shadow
    const sp = SPECS[b.kind]
    _sx.set(sp.width * 1.3, 1, sp.length * 1.08)
    _pos.set(x, 0.035, z)
    _quat.setFromAxisAngle(_Y, h)
    _mo.compose(_pos, _quat, _sx)
    blobs.setMatrixAt(nb, _mo)
    return nb + 1
  }

  return <primitive object={root} />
}

function finish(m: THREE.InstancedMesh, n: number) {
  m.count = n
  m.visible = n > 0
  if (n > 0) {
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }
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

/**
 * Other live players walking and driving around the city.
 *
 * Cheap by design, for phones: ONE instanced mesh draws every figure (legs and arms swing in the vertex
 * shader, colours come from per-instance attributes), one instanced mesh each for two-wheelers, cars and
 * blob shadows, plus a name label per player. Positions arrive every ~3 s; each ghost is drawn ~3.4 s in
 * the past, interpolated between the two samples around that moment, so movement is smooth, not steppy.
 * Nothing here allocates per frame.
 */
import { Billboard, Text } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clock, ghostSamples, useGhosts, useLive, type GhostInfo } from '../live/client'
import { FONTS } from './fonts'

const MAX = 25
/** draw others this far in the past (ms): one update interval plus jitter */
const DELAY = 3400
const LABEL_FAR = 70
const TWO_WHEEL = new Set(['scooter', 'bike'])

// ────────────────────────────────────────────────────────────── geometry

type Part = 0 | 1 | 2 | 3 | 4 // fixed colour, shirt, pants, skin, hair

/** Tag a primitive with its colour, part (for per-player tints) and limb swing (for the walk). */
function part(g: THREE.BufferGeometry, x: number, y: number, z: number, o: { color?: string; part?: Part; swing?: number; pivot?: number; sx?: number; sy?: number; sz?: number; rx?: number; rz?: number }) {
  const geo = g.index ? g.toNonIndexed() : g
  geo.scale(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)
  if (o.rx) geo.rotateX(o.rx)
  if (o.rz) geo.rotateZ(o.rz)
  geo.translate(x, y, z)
  const n = geo.attributes.position.count
  const c = new THREE.Color(o.color ?? '#ffffff')
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(o.part ?? 0), 1))
  geo.setAttribute('aSwing', new THREE.BufferAttribute(new Float32Array(n).fill(o.swing ?? 0), 1))
  geo.setAttribute('aPivot', new THREE.BufferAttribute(new Float32Array(n).fill(o.pivot ?? 0), 1))
  geo.deleteAttribute('uv')
  return geo
}

const HIP = 0.95
const SHOULDER = 1.47

/** A low-poly person, ~1.8 m, feet at the origin, facing +z. */
function figureGeometry() {
  const P: THREE.BufferGeometry[] = []
  for (const s of [-1, 1]) {
    const swing = s // left leg forward while the right arm goes forward
    P.push(part(new THREE.CylinderGeometry(0.075, 0.06, 0.86, 8), s * 0.1, 0.52, 0, { part: 2, swing, pivot: HIP }))
    P.push(part(new THREE.BoxGeometry(0.12, 0.08, 0.26), s * 0.1, 0.04, 0.035, { color: '#2a2420', swing, pivot: HIP }))
    // arm: sleeve, forearm, hand
    P.push(part(new THREE.CylinderGeometry(0.06, 0.055, 0.26, 8), s * 0.255, 1.35, 0, { part: 1, swing: -swing, pivot: SHOULDER, rz: s * 0.06 }))
    P.push(part(new THREE.CylinderGeometry(0.046, 0.038, 0.3, 8), s * 0.265, 1.08, 0.005, { part: 3, swing: -swing, pivot: SHOULDER, rz: s * 0.04 }))
    P.push(part(new THREE.SphereGeometry(0.048, 8, 6), s * 0.27, 0.9, 0.01, { part: 3, swing: -swing, pivot: SHOULDER, sy: 1.3 }))
    P.push(part(new THREE.SphereGeometry(0.06, 8, 6), s * 0.235, 1.47, 0, { part: 1 }))
    P.push(part(new THREE.SphereGeometry(0.013, 6, 4), s * 0.04, 1.765, 0.105, { color: '#141110' })) // eyes
  }
  P.push(part(new THREE.BoxGeometry(0.34, 0.16, 0.21), 0, 0.98, 0, { part: 2 })) // hips
  P.push(part(new THREE.CylinderGeometry(0.205, 0.17, 0.52, 12), 0, 1.25, 0, { part: 1, sz: 0.62 })) // torso
  P.push(part(new THREE.SphereGeometry(1, 12, 8), 0, 1.46, 0, { part: 1, sx: 0.215, sy: 0.1, sz: 0.13 })) // shoulders
  P.push(part(new THREE.BoxGeometry(0.17, 0.045, 0.07), 0, 1.535, 0.07, { color: '#e9e3d8', part: 1 })) // collar
  P.push(part(new THREE.CylinderGeometry(0.05, 0.055, 0.12, 8), 0, 1.6, 0, { part: 3 })) // neck
  P.push(part(new THREE.SphereGeometry(1, 14, 10), 0, 1.745, 0.008, { part: 3, sx: 0.1, sy: 0.123, sz: 0.112 })) // head
  P.push(part(new THREE.BoxGeometry(0.03, 0.05, 0.04), 0, 1.735, 0.115, { part: 3, rx: -0.3 })) // nose
  P.push(part(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, 1.77, -0.008, { part: 4, sx: 0.108, sy: 0.125, sz: 0.12, rx: -0.25 }))
  const g = mergeGeometries(P, false)!
  P.forEach((p) => p.dispose())
  return g
}

/** Scooter / motorcycle, ~1.8 m long, facing +z. Body takes the instance colour; dark parts stay dark. */
function bikeGeometry() {
  const P: THREE.BufferGeometry[] = []
  for (const z of [-0.62, 0.62]) P.push(part(new THREE.CylinderGeometry(0.29, 0.29, 0.1, 14), 0, 0.29, z, { color: '#18181a', rz: Math.PI / 2 }))
  P.push(part(new THREE.BoxGeometry(0.32, 0.32, 1.0), 0, 0.52, -0.05, { color: '#ffffff' }))
  P.push(part(new THREE.BoxGeometry(0.3, 0.5, 0.18), 0, 0.72, 0.5, { color: '#ffffff', rx: -0.25 }))
  P.push(part(new THREE.BoxGeometry(0.27, 0.09, 0.56), 0, 0.8, -0.18, { color: '#1d1a19' })) // seat
  P.push(part(new THREE.BoxGeometry(0.06, 0.4, 0.06), 0, 0.95, 0.58, { color: '#4a4a4f' })) // stem
  P.push(part(new THREE.BoxGeometry(0.62, 0.045, 0.05), 0, 1.13, 0.6, { color: '#3a3a3f' })) // handlebar
  P.push(part(new THREE.BoxGeometry(0.14, 0.1, 0.06), 0, 1.0, 0.66, { color: '#fff7d6' })) // headlight
  const g = mergeGeometries(P, false)!
  P.forEach((p) => p.dispose())
  return g
}

/** A unit car (hatchback size: 1.7 × 1.45 × 3.8 m); other kinds are scaled versions of it. */
function carGeometry() {
  const P: THREE.BufferGeometry[] = []
  P.push(part(new THREE.BoxGeometry(1.7, 0.62, 3.8), 0, 0.6, 0, { color: '#ffffff' }))
  P.push(part(new THREE.BoxGeometry(1.5, 0.56, 2.0), 0, 1.17, -0.25, { color: '#3b4252' })) // cabin glass
  P.push(part(new THREE.BoxGeometry(1.56, 0.07, 2.1), 0, 1.47, -0.25, { color: '#ffffff' })) // roof
  for (const x of [-0.8, 0.8]) for (const z of [-1.25, 1.25]) P.push(part(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12), x, 0.32, z, { color: '#141416', rz: Math.PI / 2 }))
  for (const x of [-0.55, 0.55]) P.push(part(new THREE.BoxGeometry(0.34, 0.12, 0.04), x, 0.72, 1.91, { color: '#fff4cc' })) // headlights
  const g = mergeGeometries(P, false)!
  P.forEach((p) => p.dispose())
  return g
}

const CARS: Record<string, { s: [number, number, number]; color: string }> = {
  auto: { s: [0.82, 1.15, 0.72], color: '#3c9a3f' },
  hatch: { s: [1, 1, 1], color: '#c8352d' },
  suv: { s: [1.12, 1.22, 1.2], color: '#e8e6e1' },
  luxury: { s: [1.12, 0.95, 1.3], color: '#22232a' },
  truck: { s: [1.4, 2.0, 1.9], color: '#e0a526' },
  bus: { s: [1.5, 2.15, 2.9], color: '#2f6fb3' },
}
const BIKE_COLORS: Record<string, string> = { scooter: '#d9483b', bike: '#2b2b30' }

// ────────────────────────────────────────────────────────────── per-player look

const SHIRTS = ['#e76f51', '#2a9d8f', '#e9c46a', '#f4a261', '#7b8cde', '#d8e2dc', '#9d4edd', '#ef476f', '#118ab2', '#06d6a0', '#f7f3e3', '#ff8a5b']
const PANTS = ['#2b2d42', '#3d405b', '#264653', '#4a4e69', '#5c4033', '#22223b', '#6c757d']
const SKINS = ['#8d5524', '#a86c42', '#c68642', '#b98258', '#7a4a2a', '#e0ac69']
const HAIRS = ['#15100e', '#1e1612', '#2b1d14', '#3b2a1e', '#0e0c0b']

function hashOf(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

// ────────────────────────────────────────────────────────────── material: tints + walk in the shader

function figureMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aPart; attribute float aSwing; attribute float aPivot;
attribute vec3 iShirt; attribute vec3 iPants; attribute vec3 iSkin; attribute vec3 iHair; attribute vec3 iAnim;
float limbAngle() {
  // iAnim: x = walk phase, y = swing amplitude, z = seated (riding a two-wheeler)
  float legs = step(aPivot, 1.2);
  return aSwing * iAnim.y * sin(iAnim.x) - abs(aSwing) * iAnim.z * mix(0.85, 0.55, legs);
}
vec3 limb(vec3 p, float a) {
  if (aSwing == 0.0) return p;
  float c = cos(a), s = sin(a);
  p.y -= aPivot;
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  p.y += aPivot;
  return p;
}`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
{ float a = limbAngle(); if (aSwing != 0.0) { float c = cos(a), s = sin(a); objectNormal = vec3(objectNormal.x, objectNormal.y * c - objectNormal.z * s, objectNormal.y * s + objectNormal.z * c); } }`,
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = limb(transformed, limbAngle());')
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
if (aPart > 0.5) vColor.xyz *= aPart < 1.5 ? iShirt : aPart < 2.5 ? iPants : aPart < 3.5 ? iSkin : iHair;`,
      )
  }
  return m
}

function blobTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 31)
  grd.addColorStop(0, 'rgba(255,255,255,1)')
  grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.NoColorSpace
  return t
}

// ────────────────────────────────────────────────────────────── interpolation (no allocation)

interface Pose {
  x: number
  z: number
  h: number
  speed: number
  /** walk phase and smoothed amplitude, kept per ghost */
  phase: number
  amp: number
  ok: boolean
}
const poses = new Map<string, Pose>()

function lerpAngle(a: number, b: number, t: number) {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

/** Where a ghost is at server time t, into `out`. */
function poseAt(id: string, t: number, out: Pose) {
  const buf = ghostSamples.get(id)
  out.ok = !!buf && buf.length > 0
  if (!out.ok) return
  const list = buf!
  const first = list[0]
  const last = list[list.length - 1]
  if (t <= first.t || list.length === 1) {
    out.x = first.x
    out.z = first.z
    out.h = first.h
    out.speed = 0
    if (list.length === 1 || t <= first.t) return
  }
  for (let i = 0; i + 1 < list.length; i++) {
    const a = list[i]
    const b = list[i + 1]
    if (t > b.t) continue
    const dist = Math.hypot(b.x - a.x, b.z - a.z)
    if (dist > 45) {
      // fast travel (metro, bus): jump, don't glide across the city
      const p = t < b.t - 150 ? a : b
      out.x = p.x
      out.z = p.z
      out.h = p.h
      out.speed = 0
      return
    }
    const k = (t - a.t) / Math.max(1, b.t - a.t)
    out.x = a.x + (b.x - a.x) * k
    out.z = a.z + (b.z - a.z) * k
    out.h = lerpAngle(a.h, b.h, k)
    out.speed = dist / Math.max(0.001, (b.t - a.t) / 1000)
    return
  }
  // past the newest sample: coast briefly along the last direction, then stand still
  const prev = list.length > 1 ? list[list.length - 2] : last
  const dt = Math.min(1200, t - last.t) / 1000
  const span = Math.max(0.001, (last.t - prev.t) / 1000)
  const vx = (last.x - prev.x) / span
  const vz = (last.z - prev.z) / span
  const sp = Math.hypot(vx, vz)
  const ok = sp < 30 && t - last.t < 1200
  out.x = last.x + (ok ? vx * dt : 0)
  out.z = last.z + (ok ? vz * dt : 0)
  out.h = last.h
  out.speed = ok ? sp : 0
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _up = new THREE.Vector3(0, 1, 0)
const _c = new THREE.Color()
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)
const _tmp: Pose = { x: 0, z: 0, h: 0, speed: 0, phase: 0, amp: 0, ok: false }

function finish(mesh: THREE.InstancedMesh, n: number) {
  // stays "visible" at count 0: its shader compiles with the rest of the scene at load, not as a hitch
  // the moment the first player shows up (count 0 draws nothing)
  mesh.count = n
  if (n) mesh.instanceMatrix.needsUpdate = true
}

// ────────────────────────────────────────────────────────────── component

export function Ghosts() {
  const on = useLive((s) => s.status === 'on')
  const roster = useGhosts((s) => s.roster)
  // stays mounted while live play is on (an empty crowd costs nothing), so geometry isn't rebuilt as people come and go
  if (!on) return null
  return <GhostCrowd roster={roster} />
}

function GhostCrowd({ roster }: { roster: GhostInfo[] }) {
  const res = useMemo(() => {
    const fig = figureGeometry()
    const attrs = {
      iShirt: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3),
      iPants: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3),
      iSkin: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3),
      iHair: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3),
      iAnim: new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3),
    }
    for (const [k, a] of Object.entries(attrs)) {
      a.setUsage(THREE.DynamicDrawUsage)
      fig.setAttribute(k, a)
    }
    const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    return {
      fig,
      attrs,
      figMat: figureMaterial(),
      bike: bikeGeometry(),
      car: carGeometry(),
      vehMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 }),
      shadowGeo,
      shadowMat: new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: blobTexture(), transparent: true, opacity: 0.42, depthWrite: false }),
    }
  }, [])
  useEffect(
    () => () => {
      res.fig.dispose()
      res.figMat.dispose()
      res.bike.dispose()
      res.car.dispose()
      res.vehMat.dispose()
      res.shadowGeo.dispose()
      res.shadowMat.alphaMap?.dispose()
      res.shadowMat.dispose()
    },
    [res],
  )

  const figs = useRef<THREE.InstancedMesh>(null!)
  const bikes = useRef<THREE.InstancedMesh>(null!)
  const cars = useRef<THREE.InstancedMesh>(null!)
  const blobs = useRef<THREE.InstancedMesh>(null!)
  const labels = useRef(new Map<string, THREE.Group>())

  // per-player colours: written when the roster changes, not per frame
  useEffect(() => {
    const { iShirt, iPants, iSkin, iHair } = res.attrs
    roster.slice(0, MAX).forEach((g, i) => {
      const h = hashOf(g.id)
      iShirt.setXYZ(i, ...(_c.set(SHIRTS[h % SHIRTS.length]).toArray() as [number, number, number]))
      iPants.setXYZ(i, ...(_c.set(PANTS[(h >>> 4) % PANTS.length]).toArray() as [number, number, number]))
      iSkin.setXYZ(i, ...(_c.set(SKINS[(h >>> 8) % SKINS.length]).toArray() as [number, number, number]))
      iHair.setXYZ(i, ...(_c.set(HAIRS[(h >>> 12) % HAIRS.length]).toArray() as [number, number, number]))
      bikes.current?.setColorAt(i, _c.set(BIKE_COLORS[g.v ?? ''] ?? '#d9483b'))
      cars.current?.setColorAt(i, _c.set(CARS[g.v ?? '']?.color ?? '#c8352d'))
    })
    iShirt.needsUpdate = iPants.needsUpdate = iSkin.needsUpdate = iHair.needsUpdate = true
    if (bikes.current?.instanceColor) bikes.current.instanceColor.needsUpdate = true
    if (cars.current?.instanceColor) cars.current.instanceColor.needsUpdate = true
    for (const id of poses.keys()) if (!roster.some((g) => g.id === id)) poses.delete(id)
  }, [roster, res])

  useFrame(({ camera }, dt) => {
    const n = Math.min(MAX, roster.length)
    const t = Date.now() + clock.offset - DELAY
    const anim = res.attrs.iAnim
    for (let i = 0; i < n; i++) {
      const g = roster[i]
      let pose = poses.get(g.id)
      if (!pose) poses.set(g.id, (pose = { x: 0, z: 0, h: 0, speed: 0, phase: Math.random() * 6, amp: 0, ok: false }))
      poseAt(g.id, t, _tmp)
      const label = labels.current.get(g.id)
      if (!_tmp.ok) {
        figs.current.setMatrixAt(i, ZERO)
        bikes.current.setMatrixAt(i, ZERO)
        cars.current.setMatrixAt(i, ZERO)
        blobs.current.setMatrixAt(i, ZERO)
        if (label) label.visible = false
        continue
      }
      pose.x = _tmp.x
      pose.z = _tmp.z
      pose.h = _tmp.h
      pose.speed += (_tmp.speed - pose.speed) * Math.min(1, dt * 6)
      const kind = g.v
      const twoWheel = !!kind && TWO_WHEEL.has(kind)
      const car = kind && !twoWheel ? CARS[kind] : undefined
      const walking = !kind
      // walk cycle: stride ~1.4 m, amplitude grows with speed
      pose.phase += walking ? dt * Math.min(14, pose.speed * 4.4) : 0
      pose.amp += ((walking ? Math.min(0.6, pose.speed * 0.16) : 0) - pose.amp) * Math.min(1, dt * 8)
      anim.setXYZ(i, pose.phase, pose.amp, twoWheel ? 1 : 0)
      _q.setFromAxisAngle(_up, pose.h)
      const bob = walking ? Math.abs(Math.sin(pose.phase)) * pose.amp * 0.06 : 0
      // figure (hidden inside a car)
      if (car) figs.current.setMatrixAt(i, ZERO)
      else figs.current.setMatrixAt(i, _m.compose(_p.set(pose.x, twoWheel ? 0.0 : bob, pose.z), _q, _s.set(1, 1, 1)))
      bikes.current.setMatrixAt(i, twoWheel ? _m.compose(_p.set(pose.x, 0, pose.z), _q, _s.set(1, 1, 1)) : ZERO)
      cars.current.setMatrixAt(i, car ? _m.compose(_p.set(pose.x, 0, pose.z), _q, _s.set(car.s[0], car.s[1], car.s[2])) : ZERO)
      const shadowW = car ? 2.2 * car.s[0] : twoWheel ? 1.0 : 0.9
      const shadowL = car ? 4.4 * car.s[2] : twoWheel ? 2.0 : 0.9
      blobs.current.setMatrixAt(i, _m.compose(_p.set(pose.x, 0.025, pose.z), _q, _s.set(shadowW, 1, shadowL)))
      if (label) {
        const d = camera.position.distanceTo(_p.set(pose.x, 1.5, pose.z))
        label.visible = d < LABEL_FAR
        label.position.set(pose.x, car ? 1.45 * car.s[1] + 0.65 : twoWheel ? 2.35 : 2.2 + bob, pose.z)
      }
    }
    finish(figs.current, n)
    finish(bikes.current, n)
    finish(cars.current, n)
    finish(blobs.current, n)
    anim.needsUpdate = true
  })

  return (
    <group>
      <instancedMesh ref={figs} args={[res.fig, res.figMat, MAX]} frustumCulled={false} castShadow={false} />
      <instancedMesh ref={bikes} args={[res.bike, res.vehMat, MAX]} frustumCulled={false} />
      <instancedMesh ref={cars} args={[res.car, res.vehMat, MAX]} frustumCulled={false} />
      <instancedMesh ref={blobs} args={[res.shadowGeo, res.shadowMat, MAX]} frustumCulled={false} renderOrder={1} />
      {roster.slice(0, MAX).map((g) => (
        <group
          key={g.id}
          visible={false}
          ref={(el) => {
            if (el) labels.current.set(g.id, el)
            else labels.current.delete(g.id)
          }}
        >
          <Billboard>
            <Text font={FONTS.sans} fontSize={0.22} color="#fff4e6" outlineWidth={0.018} outlineColor="#1b1530" anchorX="center" anchorY="bottom">
              {g.label}
            </Text>
            <Text font={FONTS.mono} position={[0, -0.13, 0]} fontSize={0.1} color="#4fd1c5" outlineWidth={0.01} outlineColor="#1b1530" anchorX="center" letterSpacing={0.2}>
              PLAYER
            </Text>
          </Billboard>
        </group>
      ))}
    </group>
  )
}

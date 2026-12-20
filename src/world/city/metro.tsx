/**
 * The purple line: an elevated viaduct over MG Road on round piers in the median, four stations straddling the
 * road, and a three-car train shuttling end to end, pausing at every station. The viaduct and stations are
 * static chunk geometry (addMetro); the train is one moving mesh (MetroTrain).
 */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { Batch } from './batch'
import type { ChunkSink } from './chunks'
import { MAT } from './cityMats'
import { MASK, setGroup, type Shape } from './collide'
import { metroCar } from './models'
import { METRO } from './plan'
import { signUV } from './signs'

const Z = METRO.z
const DECK = METRO.deckY
/** top of the deck slab: rails and the train floor sit here */
export const RAIL_Y = DECK + 1.7
const TRACK_Z = Z - 2.1
const STATION_HALF = 30
const DECK_W = 9.4

/** Viaduct, piers, stations and their colliders. */
export function addMetro(sink: ChunkSink) {
  const cols: Shape[] = []
  const x0 = METRO.x0
  const x1 = METRO.x1
  // deck: built in 32 m spans so each lands in its own chunk
  for (let a = x0; a < x1; a += 32) {
    const b = Math.min(x1, a + 32)
    const L = b - a
    const cx = (a + b) / 2
    const k = sink.kit(cx, Z)
    // box girder with chamfered underside, parapets, track beds, rails, cable trays
    k.box(MAT.concrete, '#cfcac2', L, 1.1, DECK_W - 2.4, cx, DECK + 0.55, Z, { uv: 3 })
    k.box(MAT.concrete, '#d8d3cb', L, 0.6, DECK_W, cx, DECK + 1.4, Z, { uv: 3 })
    for (const s of [-1, 1]) {
      k.box(MAT.concrete, '#d8d3cb', L, 1.0, 0.25, cx, RAIL_Y + 0.5, Z + s * (DECK_W / 2 - 0.12), { uv: 3 })
      k.box(MAT.paint, '#5b2c8a', L, 0.12, 0.27, cx, RAIL_Y + 0.98, Z + s * (DECK_W / 2 - 0.12))
      const tz = Z + s * 2.1
      k.box(MAT.ballast, '#8a857c', L, 0.12, 2.6, cx, RAIL_Y + 0.06, tz, { uv: 2 })
      for (const r of [-0.72, 0.72]) k.box(MAT.steel, '#8f9499', L, 0.14, 0.08, cx, RAIL_Y + 0.19, tz + r)
    }
    // catenary masts every span
    for (const s of [-1, 1]) {
      k.box(MAT.steel, '#9aa2a8', 0.18, 5.2, 0.18, a + 1, RAIL_Y + 2.6, Z + s * (DECK_W / 2 - 0.5))
      k.box(MAT.steel, '#9aa2a8', 0.12, 0.12, 2.8, a + 1, RAIL_Y + 5.0, Z + s * (DECK_W / 2 - 1.8))
    }
    k.cable(MAT.rubber, '#2b2b2b', a + 1, RAIL_Y + 4.7, Z - 2.1, b + 1, RAIL_Y + 4.7, Z - 2.1, 0.25, 0.02, 4)
    k.cable(MAT.rubber, '#2b2b2b', a + 1, RAIL_Y + 4.7, Z + 2.1, b + 1, RAIL_Y + 4.7, Z + 2.1, 0.25, 0.02, 4)
  }
  // piers: round column, flared pier cap
  for (const p of METRO.pillars) {
    const k = sink.kit(p.x, p.z)
    k.cyl(MAT.concrete, '#c9c4bb', 0.85, 0.85, DECK - 1.2, 14, p.x, (DECK - 1.2) / 2, p.z, { uv: 3, caps: false })
    k.cyl(MAT.concrete, '#c9c4bb', 1.8, 0.85, 1.2, 14, p.x, DECK - 0.6, p.z, { sz: 2.4, uv: 3 })
    k.box(MAT.concrete, '#b9b4aa', 2.4, 0.3, 2.4, p.x, 0.15, p.z)
  }
  // stations: concourse under the platforms, glass sides, a curved purple-and-white roof, the name boards
  for (const st of METRO.stations) {
    const k = sink.kit(st.x, Z)
    const x = st.x
    const z0 = Z - 12
    const z1 = Z + 12
    const L = STATION_HALF * 2
    k.box(MAT.concrete, '#e2ded6', L, 2.6, z1 - z0, x, DECK - 0.4, Z, { uv: 3 })
    k.box(MAT.concrete, '#d8d3cb', L, 0.5, z1 - z0, x, RAIL_Y - 0.25, Z, { uv: 3 })
    // platforms either side of the tracks
    for (const s of [-1, 1]) {
      const pz = Z + s * 6.2
      k.box(MAT.tiles, '#dcd8d0', L - 2, 1.05, 4.4, x, RAIL_Y + 0.52, pz, { uv: 1 })
      k.box(MAT.paint, '#f2c230', L - 2, 0.02, 0.25, x, RAIL_Y + 1.06, pz - s * 2.05)
      // glass wall and mullions
      k.box(MAT.glass, '#a8c4d2', L, 4.6, 0.08, x, RAIL_Y + 3.4, Z + s * 11.9)
      for (let i = 0; i <= 12; i++) k.box(MAT.steel, '#d9dde0', 0.15, 4.8, 0.2, x - L / 2 + (i * L) / 12, RAIL_Y + 3.4, Z + s * 11.9)
      k.quad(MAT.sign, '#ffffff', 9, 9 / 4.7, x, RAIL_Y + 6.6, Z + s * 12.05, { ry: s > 0 ? 0 : Math.PI, uv: signUV(`metro:${st.id}`) })
      // concourse: lit band of windows below the platforms
      k.quad(MAT.glassLit, '#f6efe2', L - 4, 1.3, x, DECK - 0.5, Z + s * 12.02, { ry: s > 0 ? 0 : Math.PI })
      // benches and lights on the platform
      for (let i = -2; i <= 2; i++) k.box(MAT.steel, '#9aa2a8', 2.0, 0.45, 0.5, x + i * 10, RAIL_Y + 1.28, pz + s * 1.2)
      for (let i = -3; i <= 3; i++) k.box(MAT.neon, '#f4fbff', 2.4, 0.06, 0.15, x + i * 8, RAIL_Y + 5.4, pz)
    }
    // curved roof: a shallow vault of segments, purple fascia
    const R = 15
    const n = 8
    for (let i = 0; i < n; i++) {
      const a0 = -0.9 + (1.8 * i) / n
      const a1 = -0.9 + (1.8 * (i + 1)) / n
      const za = Z + Math.sin(a0) * R
      const zb = Z + Math.sin(a1) * R
      const ya = RAIL_Y + 5.8 + (Math.cos(a0) - Math.cos(0.9)) * R * 0.45
      const yb = RAIL_Y + 5.8 + (Math.cos(a1) - Math.cos(0.9)) * R * 0.45
      const len = Math.hypot(zb - za, yb - ya)
      k.box(MAT.metalV, i % 2 ? '#f1f0ee' : '#e6e3ea', L + 3, 0.2, len + 0.05, x, (ya + yb) / 2, (za + zb) / 2, { rx: -Math.atan2(yb - ya, zb - za), uv: 2 })
    }
    for (const s of [-1, 1]) k.box(MAT.paint, '#5b2c8a', L + 3.2, 0.7, 0.3, x, RAIL_Y + 5.85, Z + s * 12.4)
    // station columns on the median (and the sidewalk edges) carrying the concourse
    for (const dx of [-STATION_HALF + 4, -12, 12, STATION_HALF - 4]) {
      if (METRO.pillars.some((p) => Math.abs(p.x - (x + dx)) < 3)) continue
      k.cyl(MAT.concrete, '#c9c4bb', 0.75, 0.75, DECK - 1.7, 12, x + dx, (DECK - 1.7) / 2, Z, { uv: 3, caps: false })
      cols.push({ t: 'circle', x: x + dx, z: Z, r: 0.8, mask: MASK.both })
    }
  }
  setGroup('city:metro', cols)
}

// ------------------------------------------------------------------ the train

const CAR = 17
const GAP = 0.9
const CARS = 3
const TRAIN_L = CARS * CAR + (CARS - 1) * GAP
const V = 15
const ACC = 1.1
const DWELL = 14

interface Leg {
  t0: number
  from: number
  to: number
  /** run time and dwell at the end */
  run: number
}

/** The shuttle timetable: station to station along the line and back, as a loop. */
function timetable() {
  const xs = METRO.stations.map((s) => s.x).sort((a, b) => a - b)
  const stops = [...xs, ...xs.slice(1, -1).reverse()]
  const legs: Leg[] = []
  let t = 0
  for (let i = 0; i < stops.length; i++) {
    const a = stops[i]
    const b = stops[(i + 1) % stops.length]
    const d = Math.abs(b - a)
    // trapezoid profile (accelerate, cruise, brake)
    const ta = V / ACC
    const da = 0.5 * ACC * ta * ta
    const run = d > 2 * da ? 2 * ta + (d - 2 * da) / V : 2 * Math.sqrt(d / ACC)
    legs.push({ t0: t, from: a, to: b, run })
    t += run + DWELL
  }
  return { legs, period: t }
}

const TT = timetable()

function trainX(t: number) {
  const tt = ((t % TT.period) + TT.period) % TT.period
  let leg = TT.legs[0]
  for (const l of TT.legs) if (l.t0 <= tt) leg = l
  const lt = tt - leg.t0
  const d = Math.abs(leg.to - leg.from)
  const sgn = Math.sign(leg.to - leg.from)
  if (lt >= leg.run) return { x: leg.to, dir: sgn }
  const ta = V / ACC
  const da = 0.5 * ACC * ta * ta
  let s: number
  if (d > 2 * da) {
    const cruise = (d - 2 * da) / V
    if (lt < ta) s = 0.5 * ACC * lt * lt
    else if (lt < ta + cruise) s = da + V * (lt - ta)
    else {
      const u = leg.run - lt
      s = d - 0.5 * ACC * u * u
    }
  } else {
    const half = leg.run / 2
    s = lt < half ? 0.5 * ACC * lt * lt : d - 0.5 * ACC * (leg.run - lt) ** 2
  }
  return { x: leg.from + sgn * s, dir: sgn }
}

export function MetroTrain({ mat }: { mat: THREE.Material }) {
  const mesh = useMemo(() => {
    const b = new Batch()
    for (let i = 0; i < CARS; i++) {
      const cx = -TRAIN_L / 2 + CAR / 2 + i * (CAR + GAP)
      metroCar(b, cx, 0.55, 0, CAR, i === 0 ? -1 : i === CARS - 1 ? 1 : 0)
    }
    // gangways between the cars
    for (let i = 0; i < CARS - 1; i++) b.box(MAT.rubber, '#2b2b2b', GAP + 0.2, 2.3, 2.3, -TRAIN_L / 2 + (i + 1) * (CAR + GAP) - GAP / 2, 2.0, 0)
    const g = b.build()!
    return g
  }, [])
  useEffect(() => () => mesh.dispose(), [mesh])
  const obj = useMemo(() => {
    const m = new THREE.Mesh(mesh, mat)
    m.castShadow = true
    m.name = 'city-metro-train'
    return m
  }, [mesh, mat])
  useFrame(() => {
    const { x } = trainX(performance.now() / 1000)
    obj.position.set(x, RAIL_Y, TRACK_Z)
  })
  return <primitive object={obj} />
}

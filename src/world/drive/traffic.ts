/**
 * City traffic simulation (pure logic; Traffic.tsx draws it). Vehicles keep LEFT in their lane on plan.SEGMENTS,
 * turn at junctions along smooth curves into a valid lane of a connected road (never a U-turn unless it is a dead
 * end), stop at red / amber lines (`signalFor(j, axis, performance.now() / 1000)`, the same clock as the signal
 * heads), yield and slow at unsignalled junctions, keep a gap to whatever is ahead (other vehicles, the player on
 * foot or driving, parked vehicles), honk when the player holds them up, and spawn / despawn in a ring around the
 * player so the city always feels busy.
 *
 * Fixed pool, no allocation per frame.
 */
import * as THREE from 'three'
import {
  JUNCTIONS,
  ROAD_BY_ID,
  SEGMENTS,
  signalFor,
  type DriveKind,
  type Junction,
  type Lane,
  type Road,
} from '../city/plan'
import { PED_BLOCKERS } from '../city/peds'
import { player } from '../playerState'
import { honk } from './audio'
import { SPECS } from './specs'

// ------------------------------------------------------------------ road graph (precomputed)

interface Seg {
  i: number
  road: Road
  axis: 'x' | 'z'
  c: number
  ja: number // junction index at the low end
  jb: number // junction index at the high end
  /** drivable span along the axis (outside the junction boxes) */
  s0: number
  s1: number
  major: boolean
  /** bounding box of the carriageway (for spawning near the player) */
  x0: number
  x1: number
  z0: number
  z1: number
}

type Arm = 'n' | 's' | 'e' | 'w'
const ARMS: Arm[] = ['n', 's', 'e', 'w']

const JIDX = new Map<string, number>(JUNCTIONS.map((j, i) => [j.id, i]))
const half = (j: Junction, axis: 'x' | 'z') => (axis === 'x' ? j.hx : j.hz)

export const SEGS: Seg[] = SEGMENTS.map((s, i) => {
  const road = ROAD_BY_ID[s.road]
  const ja = JIDX.get(s.a)!
  const jb = JIDX.get(s.b)!
  const s0 = s.from + half(JUNCTIONS[ja], road.axis) + 0.3
  const s1 = s.to - half(JUNCTIONS[jb], road.axis) - 0.3
  const hw = road.w / 2
  return {
    i,
    road,
    axis: road.axis,
    c: road.c,
    ja,
    jb,
    s0,
    s1,
    major: road.major,
    x0: road.axis === 'x' ? s.from : road.c - hw,
    x1: road.axis === 'x' ? s.to : road.c + hw,
    z0: road.axis === 'x' ? road.c - hw : s.from,
    z1: road.axis === 'x' ? road.c + hw : s.to,
  }
})

/** For each junction: the segment leaving through each arm (-1 if none). */
const JARM: Record<Arm, number>[] = JUNCTIONS.map(() => ({ n: -1, s: -1, e: -1, w: -1 }))
for (const s of SEGS) {
  if (s.axis === 'x') {
    JARM[s.ja].e = s.i // the segment east of its low-end junction
    JARM[s.jb].w = s.i
  } else {
    JARM[s.ja].s = s.i // south of the low-end junction (z grows south)
    JARM[s.jb].n = s.i
  }
}

/** Unit travel vector leaving a junction through an arm. */
const ARM_DIR: Record<Arm, [number, number]> = { e: [1, 0], w: [-1, 0], s: [0, 1], n: [0, -1] }
/** Travel direction (+1 / -1 along the road axis) when leaving through an arm. */
const ARM_SIGN: Record<Arm, 1 | -1> = { e: 1, w: -1, s: 1, n: -1 }

// ------------------------------------------------------------------ the pool

export interface TrafficCar {
  on: boolean
  kind: DriveKind
  seg: number
  lane: number
  /** along-axis world coordinate while on a segment */
  s: number
  /** travel sign along the road axis */
  dir: 1 | -1
  // turn through a junction (cubic bezier)
  turn: boolean
  tj: number
  t: number
  tl: number
  p0x: number
  p0z: number
  p1x: number
  p1z: number
  p2x: number
  p2z: number
  p3x: number
  p3z: number
  nextSeg: number
  nextLane: number
  nextDir: 1 | -1
  /** chosen exit for the junction ahead (decided when entering the segment) */
  exitArm: Arm | null
  v: number
  vmax: number
  x: number
  z: number
  h: number
  steer: number
  lean: number
  wheel: number
  len: number
  halfW: number
  wait: number
  stuck: number
  honkIn: number
  bumped: number
  /** colours (hex ints) for paint, shirt, helmet */
  paint: number
  shirt: number
  helmet: number
}

export const MAX_CARS = 44

function blankCar(): TrafficCar {
  return {
    on: false,
    kind: 'hatch',
    seg: 0,
    lane: 0,
    s: 0,
    dir: 1,
    turn: false,
    tj: 0,
    t: 0,
    tl: 1,
    p0x: 0,
    p0z: 0,
    p1x: 0,
    p1z: 0,
    p2x: 0,
    p2z: 0,
    p3x: 0,
    p3z: 0,
    nextSeg: 0,
    nextLane: 0,
    nextDir: 1,
    exitArm: null,
    v: 0,
    vmax: 10,
    x: 0,
    z: 0,
    h: 0,
    steer: 0,
    lean: 0,
    wheel: 0,
    len: 4,
    halfW: 0.9,
    wait: 0,
    stuck: 0,
    honkIn: 0,
    bumped: 0,
    paint: 0xffffff,
    shirt: 0xffffff,
    helmet: 0x111111,
  }
}

export const CARS: TrafficCar[] = Array.from({ length: MAX_CARS }, blankCar)

/** How many vehicles to keep around the player (set from graphics quality). */
export const trafficConfig = { target: 40 }

// ------------------------------------------------------------------ randomness (deterministic stream)

let seed = 0x9e3779b9
function rnd() {
  seed = (seed + 0x6d2b79f5) >>> 0
  let t = seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const MIX: [DriveKind, number][] = [
  ['auto', 0.2],
  ['scooter', 0.21],
  ['bike', 0.1],
  ['hatch', 0.2],
  ['suv', 0.11],
  ['luxury', 0.04],
  ['bus', 0.07],
  ['truck', 0.07],
]

const PAINTS: Partial<Record<DriveKind, number[]>> = {
  scooter: [0xd9d9d4, 0x1d5aa0, 0x8e1b1b, 0x2a2a2c, 0x5f8a3a, 0xe0c341, 0x9aa3ab],
  bike: [0x141416, 0x5a0d14, 0x1c2f5a, 0x2b2b2b, 0x6b6e70, 0x0d3b2a],
  hatch: [0xe8e8e4, 0xa7acb1, 0xa3231c, 0x27466f, 0x3b3b3d, 0xd8d2c0, 0x7b2a3a, 0xc46a1c],
  suv: [0xeceeef, 0x1b1c1f, 0x6b7076, 0x8a1d1d, 0x24405f, 0xb7a58a],
  luxury: [0x0d0e10, 0x0f2142, 0xc9ccd1, 0x3a3d42, 0xf2f2f0],
  truck: [0xe86b1a, 0x1f6fb5, 0xc62828, 0x2e7d32, 0xf2b705, 0x6a1b9a],
}
const SHIRTS = [0x2d6cdf, 0xe8e2d0, 0x8b1e3f, 0x3f7d4f, 0xf0b429, 0x5b4b8a, 0xd35400, 0x1d1d1d, 0xffffff, 0x88a0b8]
const HELMETS = [0x121212, 0xc8102e, 0xefefef, 0x1f4e9c, 0xd7b021, 0x3a3a3a]

function pickKind(major: boolean): DriveKind {
  for (let tries = 0; tries < 4; tries++) {
    let r = rnd()
    for (const [k, p] of MIX) {
      r -= p
      if (r <= 0) {
        if (!major && (k === 'bus' || k === 'truck')) break
        return k
      }
    }
  }
  return 'scooter'
}

const pick = (a: number[]) => a[Math.floor(rnd() * a.length) % a.length]

/** Cruise speed for a kind on a road (m/s). */
function cruise(kind: DriveKind, major: boolean, road: Road) {
  const roadV = road.id === 'eighty' ? 9 : major ? 12.5 : 8
  const kindV: Record<DriveKind, number> = { auto: 10, scooter: 12, bike: 14, hatch: 14, suv: 14, luxury: 15.5, bus: 10.5, truck: 10 }
  return Math.min(roadV, kindV[kind]) * (0.85 + rnd() * 0.25)
}

// ------------------------------------------------------------------ geometry helpers

function lanePoint(seg: Seg, lane: Lane, s: number, out: { x: number; z: number }) {
  if (seg.axis === 'x') {
    out.x = s
    out.z = seg.c + lane.off
  } else {
    out.x = seg.c + lane.off
    out.z = s
  }
  return out
}

/** Heading of travel along an axis (0 faces +z, π/2 faces +x). */
const axisHeading = (axis: 'x' | 'z', dir: number) => (axis === 'x' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI)

function bez(c: TrafficCar, u: number, o: { x: number; z: number; tx: number; tz: number }) {
  const a = 1 - u
  const b0 = a * a * a
  const b1 = 3 * a * a * u
  const b2 = 3 * a * u * u
  const b3 = u * u * u
  o.x = b0 * c.p0x + b1 * c.p1x + b2 * c.p2x + b3 * c.p3x
  o.z = b0 * c.p0z + b1 * c.p1z + b2 * c.p2z + b3 * c.p3z
  const d0 = 3 * a * a
  const d1 = 6 * a * u
  const d2 = 3 * u * u
  o.tx = d0 * (c.p1x - c.p0x) + d1 * (c.p2x - c.p1x) + d2 * (c.p3x - c.p2x)
  o.tz = d0 * (c.p1z - c.p0z) + d1 * (c.p2z - c.p1z) + d2 * (c.p3z - c.p2z)
  return o
}

const _pt = { x: 0, z: 0 }
const _pt2 = { x: 0, z: 0 }
const _bz = { x: 0, z: 0, tx: 0, tz: 0 }

/** The arm a vehicle enters junction j through, given its travel along an axis. */
function entryArm(axis: 'x' | 'z', dir: number): Arm {
  return axis === 'x' ? (dir > 0 ? 'w' : 'e') : dir > 0 ? 'n' : 's'
}

/** Rank of a lane among those with the same direction: 0 = innermost (median side). */
function laneRank(road: Road, li: number) {
  const l = road.lanes[li]
  let r = 0
  for (const o of road.lanes) if (o.dir === l.dir && Math.abs(o.off) < Math.abs(l.off) - 1e-6) r++
  return r
}
function lanesWithDir(road: Road, dir: number) {
  let n = 0
  for (const l of road.lanes) if (l.dir === dir) n++
  return n
}
/** The lane with a given direction and rank (clamped to the outermost one there is). */
function laneByRank(road: Road, dir: number, rank: number) {
  let best = -1
  let bestR = -1
  for (let i = 0; i < road.lanes.length; i++) {
    if (road.lanes[i].dir !== dir) continue
    const r = laneRank(road, i)
    if (r === rank) return i
    if (r > bestR) {
      bestR = r
      best = i
    }
  }
  return best
}

const _w: Record<Arm, number> = { n: 0, s: 0, e: 0, w: 0 }

/** Choose where to go at the junction ahead (called when a vehicle starts a segment). */
function chooseExit(c: TrafficCar) {
  const seg = SEGS[c.seg]
  const j = c.dir > 0 ? seg.jb : seg.ja
  const arms = JARM[j]
  const inArm = entryArm(seg.axis, c.dir)
  const road = seg.road
  const nLanes = lanesWithDir(road, c.dir)
  const rank = laneRank(road, c.lane)
  const outer = nLanes > 1 && rank === nLanes - 1
  const inner = nLanes > 1 && rank === 0
  const dInX = seg.axis === 'x' ? c.dir : 0
  const dInZ = seg.axis === 'z' ? c.dir : 0
  // weights: straight 0.55, left 0.25, right 0.2 (lane discipline on multi-lane roads)
  let total = 0
  let first: Arm | null = null
  for (const a of ARMS) {
    _w[a] = 0
    if (a === inArm || arms[a] < 0) continue
    const d = ARM_DIR[a]
    const cross = dInX * d[1] - dInZ * d[0]
    let wt = cross === 0 ? 0.55 : cross < 0 ? 0.25 : 0.2
    if (cross < 0 && inner) wt *= 0.15 // left turns from the kerb lane
    if (cross > 0 && outer) wt *= 0.15 // right turns from the median lane
    // big vehicles stay on major roads
    if ((c.kind === 'bus' || c.kind === 'truck') && !SEGS[arms[a]].major) wt *= 0.05
    _w[a] = wt
    total += wt
    if (!first) first = a
  }
  if (total <= 0 || !first) {
    c.exitArm = inArm // dead end: U-turn
    return
  }
  let r = rnd() * total
  for (const a of ARMS) {
    if (!_w[a]) continue
    r -= _w[a]
    if (r <= 0) {
      c.exitArm = a
      return
    }
  }
  c.exitArm = first
}

/** Build the turn curve from the end of the current segment into the chosen exit. */
function beginTurn(c: TrafficCar) {
  const seg = SEGS[c.seg]
  const j = c.dir > 0 ? seg.jb : seg.ja
  const arm = c.exitArm ?? entryArm(seg.axis, c.dir)
  const outSeg = SEGS[JARM[j][arm]]
  const outDir = ARM_SIGN[arm]
  const dInX = seg.axis === 'x' ? c.dir : 0
  const dInZ = seg.axis === 'z' ? c.dir : 0
  const dOut = ARM_DIR[arm]
  const cross = dInX * dOut[1] - dInZ * dOut[0]
  const road = outSeg.road
  const n = lanesWithDir(road, outDir)
  const rank = cross < 0 ? n - 1 : cross > 0 ? 0 : Math.min(laneRank(seg.road, c.lane), n - 1)
  const outLane = laneByRank(road, outDir, rank)
  const sEnd = c.dir > 0 ? seg.s1 : seg.s0
  lanePoint(seg, seg.road.lanes[c.lane], sEnd, _pt)
  const sStart = outDir > 0 ? outSeg.s0 : outSeg.s1
  lanePoint(outSeg, road.lanes[outLane], sStart, _pt2)
  const chord = Math.hypot(_pt2.x - _pt.x, _pt2.z - _pt.z)
  const k = cross === 0 ? chord / 3 : dInX * dOut[0] + dInZ * dOut[1] < -0.5 ? Math.max(4, chord * 0.9) : chord * 0.39
  c.p0x = _pt.x
  c.p0z = _pt.z
  c.p1x = _pt.x + dInX * k
  c.p1z = _pt.z + dInZ * k
  c.p3x = _pt2.x
  c.p3z = _pt2.z
  c.p2x = _pt2.x - dOut[0] * k
  c.p2z = _pt2.z - dOut[1] * k
  // arc length
  let L = 0
  let px = c.p0x
  let pz = c.p0z
  for (let i = 1; i <= 10; i++) {
    bez(c, i / 10, _bz)
    L += Math.hypot(_bz.x - px, _bz.z - pz)
    px = _bz.x
    pz = _bz.z
  }
  c.turn = true
  c.tj = j
  c.t = 0
  c.tl = Math.max(0.5, L)
  c.nextSeg = outSeg.i
  c.nextLane = outLane
  c.nextDir = outDir
}

function place(c: TrafficCar) {
  if (c.turn) {
    bez(c, Math.min(1, c.t / c.tl), _bz)
    c.x = _bz.x
    c.z = _bz.z
    if (_bz.tx * _bz.tx + _bz.tz * _bz.tz > 1e-8) c.h = Math.atan2(_bz.tx, _bz.tz)
  } else {
    const seg = SEGS[c.seg]
    lanePoint(seg, seg.road.lanes[c.lane], c.s, _pt)
    c.x = _pt.x
    c.z = _pt.z
    c.h = axisHeading(seg.axis, c.dir)
  }
}

// ------------------------------------------------------------------ spawning

function spawnAt(c: TrafficCar, segI: number, laneI: number, s: number) {
  const seg = SEGS[segI]
  const lane = seg.road.lanes[laneI]
  c.on = true
  c.kind = pickKind(seg.major)
  const sp = SPECS[c.kind]
  c.seg = segI
  c.lane = laneI
  c.dir = lane.dir
  c.s = s
  c.turn = false
  c.v = 0
  c.vmax = cruise(c.kind, seg.major, seg.road)
  c.len = sp.length
  c.halfW = sp.width / 2
  c.wait = 0
  c.stuck = 0
  c.honkIn = 2 + rnd() * 4
  c.bumped = 0
  c.steer = 0
  c.lean = 0
  c.wheel = rnd() * 6
  c.paint = pick(PAINTS[c.kind] ?? [0xffffff])
  c.shirt = pick(SHIRTS)
  c.helmet = pick(HELMETS)
  chooseExit(c)
  place(c)
  c.v = c.vmax * (0.6 + rnd() * 0.3)
  // never pop up too fast to stop for a light that isn't green
  const j = JUNCTIONS[c.dir > 0 ? seg.jb : seg.ja]
  if (j.signal && signalFor(j, seg.axis, simT) !== 'green') {
    const stopDist = (c.dir > 0 ? seg.s1 - s : s - seg.s0) - 1.2
    c.v = Math.min(c.v, Math.sqrt(2 * 3 * Math.max(0, stopDist - 1.5)))
  }
}

/** Distance from (x, z) to a segment's carriageway box. */
function segDist(seg: Seg, x: number, z: number) {
  const dx = Math.max(seg.x0 - x, 0, x - seg.x1)
  const dz = Math.max(seg.z0 - z, 0, z - seg.z1)
  return Math.hypot(dx, dz)
}

const _cand: number[] = []

/** Try to put one vehicle on a lane somewhere in the ring [rMin, rMax] around (px, pz). */
function trySpawn(c: TrafficCar, px: number, pz: number, rMin: number, rMax: number, camX: number, camZ: number, fx: number, fz: number, hidden: boolean) {
  _cand.length = 0
  for (const s of SEGS) if (s.s1 - s.s0 > 8 && segDist(s, px, pz) < rMax) _cand.push(s.i)
  if (!_cand.length) return false
  for (let attempt = 0; attempt < 6; attempt++) {
    const seg = SEGS[_cand[Math.floor(rnd() * _cand.length) % _cand.length]]
    const li = Math.floor(rnd() * seg.road.lanes.length) % seg.road.lanes.length
    const s = seg.s0 + 2 + rnd() * (seg.s1 - seg.s0 - 4)
    lanePoint(seg, seg.road.lanes[li], s, _pt)
    const d = Math.hypot(_pt.x - px, _pt.z - pz)
    if (d < rMin || d > rMax) continue
    if (hidden && d < 110) {
      // don't pop into view: only spawn behind the camera when close
      const rx = _pt.x - camX
      const rz = _pt.z - camZ
      if (rx * fx + rz * fz > -0.25 * Math.hypot(rx, rz)) continue
    }
    let clear = true
    for (const o of CARS) {
      if (!o.on) continue
      if (Math.abs(o.x - _pt.x) < 11 && Math.abs(o.z - _pt.z) < 11) {
        clear = false
        break
      }
    }
    if (!clear) continue
    spawnAt(c, seg.i, li, s)
    return true
  }
  return false
}

// ------------------------------------------------------------------ obstacles from outside

/** Parked drivable vehicles that traffic must not drive through (set by the fleet). */
export const trafficObstacles: { x: number; z: number; r: number }[] = []

/** The player's own footprint as traffic sees it (updated by Player each frame). */
export const playerBody = { x: 0, z: 0, r: 0.45, driving: false, h: 0, len: 0.6 }

// ------------------------------------------------------------------ the step

const _f = new THREE.Vector2()
let lastPX = 0
let lastPZ = 0
let primed = false
let spawnClock = 0
/** the signal clock of the current step (seconds), for spawning */
let simT = 0

export function resetTraffic() {
  for (const c of CARS) c.on = false
  primed = false
}

/**
 * Advance the traffic by dt. `cam` is the camera position and forward (x, z) for spawn-out-of-sight.
 * `listen` is where the ears are (for horn volume).
 */
export function stepTraffic(dt: number, now: number, camX: number, camZ: number, camFX: number, camFZ: number) {
  const px = player.pos.x
  const pz = player.pos.z
  const t = now
  simT = now
  // a teleport (or the first frame): refill around the new spot at once
  const jumped = !primed || Math.hypot(px - lastPX, pz - lastPZ) > 60
  lastPX = px
  lastPZ = pz
  if (jumped) {
    for (const c of CARS) if (c.on && Math.hypot(c.x - px, c.z - pz) > 150) c.on = false
    let n = 0
    for (const c of CARS) if (c.on) n++
    for (const c of CARS) {
      if (n >= trafficConfig.target) break
      if (c.on) continue
      if (trySpawn(c, px, pz, 12, 140, camX, camZ, camFX, camFZ, false)) n++
    }
    primed = true
  }
  // keep the count up: one spawn attempt every few frames
  spawnClock -= dt
  let active = 0
  for (const c of CARS) {
    if (!c.on) continue
    const d = Math.hypot(c.x - px, c.z - pz)
    // despawn far away, or stuck for a long time out of sight
    if (d > 175 || (c.stuck > 25 && d > 40)) {
      c.on = false
      continue
    }
    active++
  }
  if (spawnClock <= 0 && active < trafficConfig.target) {
    spawnClock = 0.12
    for (const c of CARS) {
      if (c.on) continue
      trySpawn(c, px, pz, 55, 150, camX, camZ, camFX, camFZ, true)
      break
    }
  }

  // ---- drive every vehicle
  for (const c of CARS) {
    if (!c.on) continue
    const sp = SPECS[c.kind]
    _f.set(Math.sin(c.h), Math.cos(c.h))
    const fx = _f.x
    const fz = _f.y
    let target = c.vmax
    let blockedByPlayer = false
    let forSignal = false

    // 1. what's ahead (vehicles, the player, parked vehicles)
    let gap = 1e9
    let leadV = 0
    for (const o of CARS) {
      if (o === c || !o.on) continue
      const rx = o.x - c.x
      const rz = o.z - c.z
      if (rx * rx + rz * rz > 1600) continue
      const ahead = rx * fx + rz * fz
      if (ahead <= 0) continue
      const lat = Math.abs(rx * fz - rz * fx)
      if (lat > c.halfW + o.halfW + 0.35) continue
      // ignore oncoming traffic in the other lane of a curve
      const ofx = Math.sin(o.h)
      const ofz = Math.cos(o.h)
      if (ofx * fx + ofz * fz < -0.3 && lat > 1.2) continue
      const g = ahead - (c.len + o.len) / 2
      if (g < gap) {
        gap = g
        leadV = Math.max(0, o.v * (ofx * fx + ofz * fz))
      }
    }
    {
      // the player
      const rx = playerBody.x - c.x
      const rz = playerBody.z - c.z
      if (rx * rx + rz * rz < 1600) {
        const ahead = rx * fx + rz * fz
        const lat = Math.abs(rx * fz - rz * fx)
        const reach = playerBody.driving ? playerBody.r + 0.25 : 0.6
        if (ahead > -0.5 && lat < c.halfW + reach) {
          const g = ahead - c.len / 2 - (playerBody.driving ? playerBody.len / 2 : 0.4)
          if (g < gap) {
            gap = g
            leadV = 0
            blockedByPlayer = true
          }
        }
      }
    }
    for (const o of trafficObstacles) {
      const rx = o.x - c.x
      const rz = o.z - c.z
      if (rx * rx + rz * rz > 900) continue
      const ahead = rx * fx + rz * fz
      if (ahead <= 0) continue
      const lat = Math.abs(rx * fz - rz * fx)
      if (lat > c.halfW + o.r) continue
      const g = ahead - c.len / 2 - o.r
      if (g < gap) {
        gap = g
        leadV = 0
      }
    }
    // people already on the carriageway (zebras, mid-block crossings): stop for them too
    for (const o of PED_BLOCKERS) {
      const rx = o.x - c.x
      const rz = o.z - c.z
      if (rx * rx + rz * rz > 900) continue
      const ahead = rx * fx + rz * fz
      if (ahead <= 0) continue
      const lat = Math.abs(rx * fz - rz * fx)
      if (lat > c.halfW + o.r) continue
      const g = ahead - c.len / 2 - o.r
      if (g < gap) {
        gap = g
        leadV = 0
      }
    }
    if (gap < 1e8) {
      const minGap = 1.6 + c.v * 0.6
      const follow = Math.max(0, (gap - minGap) * 0.9) + leadV * 0.9
      target = Math.min(target, follow)
      if (gap < 1.2) target = 0
    }

    // 2. the junction ahead: signals, yielding, turning speed
    if (!c.turn) {
      const seg = SEGS[c.seg]
      const jI = c.dir > 0 ? seg.jb : seg.ja
      const j = JUNCTIONS[jI]
      const dist = c.dir > 0 ? seg.s1 - c.s : c.s - seg.s0
      if (j.signal) {
        const light = signalFor(j, seg.axis, t)
        if (light !== 'green') {
          const stopDist = dist - 1.2
          const canStop = c.v * c.v < 2 * 6 * Math.max(0, stopDist) + 1
          if (light === 'red' || canStop) {
            if (stopDist < 60) target = Math.min(target, Math.sqrt(2 * 3.2 * Math.max(0, stopDist)))
            if (stopDist < 0.4) target = 0
            forSignal = true
          }
        }
      } else if (dist < 18) {
        target = Math.min(target, 4 + dist * 0.45)
        // yield to anyone already crossing on the other road
        if (dist < 5) {
          for (const o of CARS) {
            if (!o.on || o === c || !o.turn || o.tj !== jI) continue
            const oAxis = SEGS[o.seg].axis
            if (oAxis !== seg.axis) {
              target = Math.min(target, Math.max(0, (dist - 1.5) * 0.8))
              break
            }
          }
        }
      }
      // slow for the coming turn
      if (dist < 25 && c.exitArm) {
        const dIn = seg.axis === 'x' ? c.dir : 0
        const dInZ = seg.axis === 'z' ? c.dir : 0
        const d = ARM_DIR[c.exitArm]
        const straight = dIn * d[0] + dInZ * d[1] > 0.5
        if (!straight) target = Math.min(target, 5.5 + dist * 0.35)
      }
    } else {
      // on the curve
      const dIn0 = c.p1x - c.p0x
      const dIn1 = c.p1z - c.p0z
      const dOut0 = c.p3x - c.p2x
      const dOut1 = c.p3z - c.p2z
      const straight = dIn0 * dOut0 + dIn1 * dOut1 > 0.5 * Math.hypot(dIn0, dIn1) * Math.hypot(dOut0, dOut1)
      if (!straight) target = Math.min(target, c.kind === 'bus' || c.kind === 'truck' ? 4.5 : 6)
    }

    // 3. bumped by the player: brake, honk
    if (c.bumped > 0) {
      c.bumped -= dt
      target = Math.min(target, 0)
    }

    // 4. speed control
    const accel = Math.min(2.8, sp.accel * 0.75)
    if (c.v < target) c.v = Math.min(target, c.v + accel * dt)
    else c.v = Math.max(target, c.v - (target < 0.5 && gap < 3 ? 9 : forSignal ? 8 : 6) * dt)
    if (c.v < 0) c.v = 0

    // 5. held up by the player: honk (Bengaluru)
    if (blockedByPlayer && c.v < 0.4) c.wait += dt
    else c.wait = Math.max(0, c.wait - dt * 2)
    c.honkIn -= dt
    if ((c.wait > 1.4 || c.bumped > 1.2) && c.honkIn <= 0) {
      c.honkIn = 2.2 + rnd() * 2.5
      const dx = c.x - px
      const dz = c.z - pz
      const d = Math.hypot(dx, dz)
      const vol = Math.max(0, 1 - d / 45)
      // pan relative to the camera's right vector (camera forward rotated)
      const rightX = -camFZ
      const rightZ = camFX
      const pan = d > 0.1 ? ((dx * rightX + dz * rightZ) / d) * 0.7 : 0
      honk(sp.horn.kind, sp.horn.hz * (0.95 + rnd() * 0.1), { volume: vol * 0.8, pan, long: c.wait > 6 })
    }
    if (c.v < 0.2) c.stuck += dt
    else c.stuck = 0

    // 6. move
    const step = c.v * dt
    const prevH = c.h
    if (c.turn) {
      c.t += step
      if (c.t >= c.tl) {
        const extra = c.t - c.tl
        const seg = SEGS[c.nextSeg]
        c.seg = c.nextSeg
        c.lane = c.nextLane
        c.dir = c.nextDir
        c.s = (c.dir > 0 ? seg.s0 : seg.s1) + c.dir * extra
        c.turn = false
        chooseExit(c)
      }
    } else {
      const seg = SEGS[c.seg]
      c.s += c.dir * step
      const over = c.dir > 0 ? c.s - seg.s1 : seg.s0 - c.s
      if (over >= 0) {
        beginTurn(c)
        c.t = over
      }
    }
    place(c)
    // 7. looks: wheel spin, steer and lean from the yaw rate
    let dh = c.h - prevH
    if (dh > Math.PI) dh -= Math.PI * 2
    if (dh < -Math.PI) dh += Math.PI * 2
    const yawRate = dt > 0 ? dh / dt : 0
    const steerT = c.v > 0.3 ? Math.atan((yawRate * sp.wheelbase) / Math.max(c.v, 0.5)) : 0
    c.steer += (Math.max(-sp.lock, Math.min(sp.lock, steerT)) - c.steer) * Math.min(1, dt * 8)
    const leanT = sp.twoWheeler ? Math.max(-sp.lean, Math.min(sp.lean, Math.atan((c.v * yawRate) / 9.81))) : 0
    c.lean += (leanT - c.lean) * Math.min(1, dt * 6)
    c.wheel = (c.wheel + (c.v * dt) / (sp.kind === 'truck' || sp.kind === 'bus' ? 0.5 : 0.32)) % (Math.PI * 2)
  }
}

// ------------------------------------------------------------------ the player bumping into traffic

const _hit = { nx: 0, nz: 0, depth: 0, car: -1 }

/**
 * Push a circle (the player's body or one of their vehicle's circles) out of every traffic vehicle.
 * Returns the hit (normal points away from the traffic vehicle) or null. The vehicle hit brakes and honks.
 */
export function collideTraffic(p: { x: number; z: number }, r: number, strength = 1) {
  let any = false
  for (let i = 0; i < CARS.length; i++) {
    const c = CARS[i]
    if (!c.on) continue
    const dx0 = p.x - c.x
    const dz0 = p.z - c.z
    const reach = c.len / 2 + r + 0.5
    if (dx0 * dx0 + dz0 * dz0 > reach * reach) continue
    const circles = SPECS[c.kind].circles
    const fx = Math.sin(c.h)
    const fz = Math.cos(c.h)
    for (const cc of circles) {
      const cx = c.x + fx * cc.off
      const cz = c.z + fz * cc.off
      const dx = p.x - cx
      const dz = p.z - cz
      const min = cc.r + r
      const d2 = dx * dx + dz * dz
      if (d2 >= min * min) continue
      const d = Math.sqrt(d2) || 1e-4
      const nx = d2 > 0 ? dx / d : 1
      const nz = d2 > 0 ? dz / d : 0
      p.x = cx + nx * min
      p.z = cz + nz * min
      _hit.nx = nx
      _hit.nz = nz
      _hit.depth = min - d
      _hit.car = i
      any = true
      if (strength > 0) c.bumped = Math.max(c.bumped, 1.6 * strength)
    }
  }
  return any ? _hit : null
}

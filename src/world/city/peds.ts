/**
 * Pedestrians (visual only): a fixed pool of walkers on the sidewalk network around the focus (the player).
 *
 * The network: one walking line per road side (a little toward the shops from the middle of the sidewalk), cut
 * where a crossing road's carriageway opens on that side. At the end of a line a walker crosses straight over at the
 * zebra (if there is one), turns the corner onto the other road, or turns back; passing a zebra on its own road it
 * sometimes crosses to the other side. At signals walkers only step off the kerb while the road's traffic has red
 * (same clock as traffic: signalFor(j, axis, performance.now() / 1000)) with time to get across, and nowhere while a
 * car or the player's vehicle is coming. On the carriageway they stop for anything close; anyone near the path of
 * the player's vehicle steps aside out of its way. Walkers that are on a carriageway are listed in PED_BLOCKERS for
 * traffic to stop for.
 *
 * Fixed-size typed arrays, no allocation per frame.
 */
import { hashStr, mulberry32 } from '../../game/rng'
import { CARS } from '../drive/traffic'
import { player } from '../playerState'
import { CROSSINGS } from './ground'
import { JUNCTIONS, ROADS, SIGNAL_CYCLE, signalFor, type Axis } from './plan'

export const MAX_PEDS = 120

// ------------------------------------------------------------------ network

interface Run {
  road: string
  axis: Axis
  /** the line's coordinate on the other axis */
  line: number
  a0: number
  a1: number
  low: boolean
  /** connections at the low (a0) and high (a1) ends: straight crossing, corner run */
  crossLo: number
  crossHi: number
  nextLo: number
  nextHi: number
  cornerLo: number
  cornerHi: number
  /** crossings over this run's own road that lie along it */
  sides: number[]
}

interface Cross {
  axis: Axis
  at: number
  a0: number
  a1: number
  /** signalled junction controlling it, or -1 */
  j: number
}

// the original street block draws its own people and props on the eighty-road north pavement
const SKIP = { x0: -60, x1: 60, z0: -6, z1: 1.6 }

let RUNS: Run[] = []
let XS: Cross[] = []
let JOFF: number[] = []

function sideRuns(r: (typeof ROADS)[number], low: boolean): [number, number][] {
  let runs: [number, number][] = [[r.from, r.to]]
  for (const j of JUNCTIONS) {
    if (j.ew !== r.id && j.ns !== r.id) continue
    const arm = r.axis === 'x' ? (low ? j.arms.n : j.arms.s) : low ? j.arms.w : j.arms.e
    if (!arm) continue
    const c = r.axis === 'x' ? j.x : j.z
    const h = (r.axis === 'x' ? j.hx : j.hz) + 0.4
    const next: [number, number][] = []
    for (const [a, b] of runs) {
      if (c + h <= a || c - h >= b) next.push([a, b])
      else {
        if (c - h > a) next.push([a, c - h])
        if (c + h < b) next.push([c + h, b])
      }
    }
    runs = next
  }
  return runs.filter(([a, b]) => b - a > 3)
}

function buildNetwork() {
  if (RUNS.length) return
  JOFF = JUNCTIONS.map((j) => hashStr(j.id) % SIGNAL_CYCLE)
  for (const r of ROADS) {
    for (const low of [true, false]) {
      const walk = r.walk[low ? 0 : 1]
      if (walk < 2) continue
      const line = r.c + (low ? -1 : 1) * (r.w / 2 + walk * 0.55)
      for (const [a0, a1] of sideRuns(r, low)) {
        // cut out the original street pavement
        const pieces: [number, number][] = []
        const inSkip = r.axis === 'x' && line > SKIP.z0 && line < SKIP.z1
        if (inSkip && a1 > SKIP.x0 && a0 < SKIP.x1) {
          if (SKIP.x0 - a0 > 3) pieces.push([a0, SKIP.x0])
          if (a1 - SKIP.x1 > 3) pieces.push([SKIP.x1, a1])
        } else pieces.push([a0, a1])
        for (const [p0, p1] of pieces)
          RUNS.push({ road: r.id, axis: r.axis, line, a0: p0, a1: p1, low, crossLo: -1, crossHi: -1, nextLo: -1, nextHi: -1, cornerLo: -1, cornerHi: -1, sides: [] })
      }
    }
  }
  XS = CROSSINGS.map((c) => {
    const r = ROADS.find((q) => q.id === c.road)!
    let j = -1
    JUNCTIONS.forEach((J, i) => {
      if (!J.signal || (J.ew !== r.id && J.ns !== r.id)) return
      const along = r.axis === 'x' ? J.x : J.z
      const h = r.axis === 'x' ? J.hx : J.hz
      if (Math.abs(along - c.at) < h + 6) j = i
    })
    return { axis: c.axis, at: c.at, a0: c.a0, a1: c.a1, j }
  })
  // connections
  RUNS.forEach((run) => {
    for (const hi of [false, true]) {
      const e = hi ? run.a1 : run.a0
      // straight over a crossing road's zebra, onto the same line beyond it
      for (let ci = 0; ci < XS.length; ci++) {
        const c = XS[ci]
        if (c.axis === run.axis || Math.abs(c.at - run.line) > 1.8) continue
        const near = hi ? c.a0 : c.a1
        if (Math.abs(near - e) > 1.6) continue
        const far = hi ? c.a1 : c.a0
        const nx = RUNS.findIndex((q) => q !== run && q.axis === run.axis && Math.abs(q.line - run.line) < 0.8 && Math.abs((hi ? q.a0 : q.a1) - far) < 1.6)
        if (nx < 0) continue
        if (hi) {
          run.crossHi = ci
          run.nextHi = nx
        } else {
          run.crossLo = ci
          run.nextLo = nx
        }
        break
      }
      // round the corner onto the crossing road's pavement
      const cn = RUNS.findIndex(
        (q) => q.axis !== run.axis && Math.abs(q.line - e) < 3.2 && (Math.abs(q.a0 - run.line) < 3.2 || Math.abs(q.a1 - run.line) < 3.2),
      )
      if (hi) run.cornerHi = cn
      else run.cornerLo = cn
    }
    // zebras over its own road along the run
    XS.forEach((c, ci) => {
      if (c.axis === run.axis && c.at > run.a0 + 0.5 && c.at < run.a1 - 0.5 && (run.low ? c.a0 > run.line : c.a1 < run.line) && Math.abs((run.low ? c.a0 : c.a1) - run.line) < 8)
        run.sides.push(ci)
    })
  })
}

/** Point on a run at along-coordinate s. */
function runXZ(r: Run, s: number, out: { x: number; z: number }) {
  if (r.axis === 'x') {
    out.x = s
    out.z = r.line
  } else {
    out.x = r.line
    out.z = s
  }
}

// ------------------------------------------------------------------ the pool

const enum St {
  Off = 0,
  Walk = 1,
  Goto = 2,
  Wait = 3,
  Cross = 4,
  Idle = 5,
}

export const peds = {
  n: 0,
  st: new Uint8Array(MAX_PEDS),
  x: new Float32Array(MAX_PEDS),
  z: new Float32Array(MAX_PEDS),
  h: new Float32Array(MAX_PEDS),
  /** offset from the path (stepping aside) */
  ex: new Float32Array(MAX_PEDS),
  ez: new Float32Array(MAX_PEDS),
  run: new Int32Array(MAX_PEDS),
  s: new Float32Array(MAX_PEDS),
  dir: new Int8Array(MAX_PEDS),
  speed: new Float32Array(MAX_PEDS),
  /** current walking speed (eased), drives the walk cycle */
  v: new Float32Array(MAX_PEDS),
  phase: new Float32Array(MAX_PEDS),
  timer: new Float32Array(MAX_PEDS),
  /** Goto/Cross target, and what follows it (run index, along, direction) */
  tx: new Float32Array(MAX_PEDS),
  tz: new Float32Array(MAX_PEDS),
  nRun: new Int32Array(MAX_PEDS),
  nS: new Float32Array(MAX_PEDS),
  nDir: new Int8Array(MAX_PEDS),
  cross: new Int32Array(MAX_PEDS),
  /** last zebra considered (so each is decided once per pass) */
  seen: new Int32Array(MAX_PEDS),
  scared: new Float32Array(MAX_PEDS),
  seed: new Float32Array(MAX_PEDS),
}

/** Walkers on a carriageway right now; traffic should stop for these like for any obstacle. */
export const PED_BLOCKERS: { x: number; z: number; r: number }[] = []
const blockerPool = Array.from({ length: MAX_PEDS }, () => ({ x: 0, z: 0, r: 0.45 }))

const rand = mulberry32(hashStr('city-peds'))
const _pt = { x: 0, z: 0 }
const nearRuns: number[] = []
let nearTick = 0
let lastPX = 0
let lastPZ = 0
let pSpeed = 0

function startRun(i: number, run: number, s: number, dir: 1 | -1) {
  const P = peds
  P.st[i] = St.Walk
  P.run[i] = run
  P.s[i] = s
  P.dir[i] = dir
  P.seen[i] = -1
}

function gotoThen(i: number, x: number, z: number, run: number, s: number, dir: 1 | -1) {
  const P = peds
  P.st[i] = St.Goto
  P.tx[i] = x
  P.tz[i] = z
  P.nRun[i] = run
  P.nS[i] = s
  P.nDir[i] = dir
}

/** Stand at the kerb of crossing c, then cross to (x, z) and walk on along `run`. */
function waitCross(i: number, c: number, x: number, z: number, run: number, s: number, dir: 1 | -1) {
  const P = peds
  P.st[i] = St.Wait
  P.cross[i] = c
  P.tx[i] = x
  P.tz[i] = z
  P.nRun[i] = run
  P.nS[i] = s
  P.nDir[i] = dir
  P.timer[i] = 0.4 + rand() * 1.2
}

function spawn(i: number, fx: number, fz: number, radius: number) {
  const P = peds
  if (!nearRuns.length) {
    P.st[i] = St.Off
    return
  }
  for (let tries = 0; tries < 6; tries++) {
    const k = nearRuns[(rand() * nearRuns.length) | 0]
    const r = RUNS[k]
    const s = r.a0 + 0.5 + rand() * (r.a1 - r.a0 - 1)
    runXZ(r, s, _pt)
    const d2 = (_pt.x - fx) ** 2 + (_pt.z - fz) ** 2
    if (d2 > radius * radius) continue
    startRun(i, k, s, rand() < 0.5 ? 1 : -1)
    P.x[i] = _pt.x
    P.z[i] = _pt.z
    P.ex[i] = P.ez[i] = 0
    P.speed[i] = 1.05 + rand() * 0.55
    P.v[i] = P.speed[i]
    P.h[i] = r.axis === 'x' ? (P.dir[i] > 0 ? Math.PI / 2 : -Math.PI / 2) : P.dir[i] > 0 ? 0 : Math.PI
    P.seed[i] = rand()
    P.scared[i] = 0
    // some people are just standing about (phone, chat, waiting for someone)
    if (rand() < 0.14) {
      P.st[i] = St.Idle
      P.timer[i] = 4 + rand() * 14
    }
    return
  }
  P.st[i] = St.Off
}

/** metres of walkable line near the focus (caps the crowd so a quiet corner of the city never gets a queue) */
let nearLen = 0
let lastReq = -1
let lastFX = 0
let lastFZ = 0

function refreshNear(fx: number, fz: number, radius: number) {
  nearRuns.length = 0
  nearLen = 0
  for (let k = 0; k < RUNS.length; k++) {
    const r = RUNS[k]
    const along = r.axis === 'x' ? fx : fz
    const across = r.axis === 'x' ? fz : fx
    const da = along < r.a0 ? r.a0 - along : along > r.a1 ? along - r.a1 : 0
    const dc = across - r.line
    if (da * da + dc * dc < radius * radius) {
      nearRuns.push(k)
      const half = Math.sqrt(Math.max(0, radius * radius - dc * dc))
      nearLen += Math.max(0, Math.min(r.a1, along + half) - Math.max(r.a0, along - half))
    }
  }
}

/** Is anything moving toward point (x, z) within `range` (cars, the player's vehicle) or standing on it? */
function threatNear(x: number, z: number, range: number) {
  for (let k = 0; k < CARS.length; k++) {
    const c = CARS[k]
    if (!c.on) continue
    const rx = x - c.x
    const rz = z - c.z
    const d2 = rx * rx + rz * rz
    if (d2 > range * range) continue
    if (d2 < 16) return true
    if (c.v < 0.4) continue
    const fx = Math.sin(c.h)
    const fz = Math.cos(c.h)
    if (rx * fx + rz * fz > 0) return true
  }
  if (player.vehicle) {
    const rx = x - player.pos.x
    const rz = z - player.pos.z
    const d2 = rx * rx + rz * rz
    if (d2 < 25) return true
    if (d2 < range * range && pSpeed > 0.5 && rx * Math.sin(player.heading) + rz * Math.cos(player.heading) > 0) return true
  }
  return false
}

/** Something right in front of a walker on the carriageway: a car or the player's vehicle about to pass. */
function blockedOnRoad(x: number, z: number) {
  for (let k = 0; k < CARS.length; k++) {
    const c = CARS[k]
    if (!c.on) continue
    const rx = x - c.x
    const rz = z - c.z
    if (rx * rx + rz * rz > 100 || c.v < 0.5) continue // a stopped car is waiting for us: carry on
    const fx = Math.sin(c.h)
    const fz = Math.cos(c.h)
    const ahead = rx * fx + rz * fz
    const lat = Math.abs(rx * fz - rz * fx)
    if (ahead > -c.len / 2 - 0.6 && ahead < c.len / 2 + 2.5 + c.v * 0.6 && lat < c.halfW + 1.4) return true
  }
  return false
}

function signalSafe(c: Cross, t: number, need: number) {
  if (c.j < 0) return true
  const J = JUNCTIONS[c.j]
  if (signalFor(J, c.axis, t) !== 'red') return false
  const ph = (((t + JOFF[c.j]) % SIGNAL_CYCLE) + SIGNAL_CYCLE) % SIGNAL_CYCLE
  // red for east-west traffic: 17..34; for north-south: 0..17 (plan.signalFor)
  const since = c.axis === 'x' ? ph - 17 : ph
  const left = c.axis === 'x' ? SIGNAL_CYCLE - ph : 17 - ph
  return since > 1.5 && left > need
}

/** Decide what a walker does at the end of its run. */
function atRunEnd(i: number) {
  const P = peds
  const r = RUNS[P.run[i]]
  const hi = P.dir[i] > 0
  const ci = hi ? r.crossHi : r.crossLo
  const nx = hi ? r.nextHi : r.nextLo
  const cn = hi ? r.cornerHi : r.cornerLo
  const u = rand()
  if (ci >= 0 && nx >= 0 && u < 0.35) {
    const q = RUNS[nx]
    const s = hi ? q.a0 + 0.3 : q.a1 - 0.3
    runXZ(q, s, _pt)
    waitCross(i, ci, _pt.x, _pt.z, nx, s, P.dir[i] as 1 | -1)
    return
  }
  if (cn >= 0 && u < 0.8) {
    const q = RUNS[cn]
    // walk away from the junction along the crossing road
    const toHi = Math.abs(q.a0 - r.line) < Math.abs(q.a1 - r.line)
    const s = toHi ? q.a0 + 0.3 : q.a1 - 0.3
    runXZ(q, s, _pt)
    gotoThen(i, _pt.x, _pt.z, cn, s, toHi ? 1 : -1)
    return
  }
  // turn back, after a moment
  P.dir[i] = -P.dir[i]
  P.st[i] = St.Idle
  P.timer[i] = 0.5 + rand() * 2.5
}

const TURN = 6

function faceToward(i: number, hx: number, hz: number, dt: number) {
  const P = peds
  if (hx * hx + hz * hz < 1e-6) return
  const want = Math.atan2(hx, hz)
  let d = want - P.h[i]
  d = Math.atan2(Math.sin(d), Math.cos(d))
  P.h[i] += d * Math.min(1, dt * TURN)
}

/**
 * Advance every walker. `count` walkers are active (quality), kept within `radius` of the focus.
 */
export function stepPeds(dt: number, t: number, fx: number, fz: number, count: number, radius: number) {
  buildNetwork()
  const P = peds
  dt = Math.min(dt, 0.1)
  // the player's vehicle speed, from its movement
  const pdx = player.pos.x - lastPX
  const pdz = player.pos.z - lastPZ
  lastPX = player.pos.x
  lastPZ = player.pos.z
  const ps = dt > 0 ? Math.hypot(pdx, pdz) / dt : 0
  pSpeed = ps > 60 ? 0 : pSpeed + (ps - pSpeed) * Math.min(1, dt * 6)
  const driving = !!player.vehicle
  const pfx = Math.sin(player.heading)
  const pfz = Math.cos(player.heading)

  if (--nearTick <= 0 || count !== lastReq || (fx - lastFX) ** 2 + (fz - lastFZ) ** 2 > 400) {
    lastReq = count
    lastFX = fx
    lastFZ = fz
    nearTick = 30
    refreshNear(fx, fz, radius)
  }
  count = Math.min(count, Math.floor(nearLen / 9))
  for (let i = count; i < P.n; i++) P.st[i] = St.Off
  P.n = count
  PED_BLOCKERS.length = 0
  const far2 = (radius + 25) ** 2

  for (let i = 0; i < count; i++) {
    if (P.st[i] === St.Off || (P.x[i] - fx) ** 2 + (P.z[i] - fz) ** 2 > far2) {
      spawn(i, fx, fz, radius)
      if (P.st[i] === St.Off) continue
    }
    let moveX = 0
    let moveZ = 0
    let want = 0 // desired speed

    // ---------------------------------------------------- the player's vehicle: step aside
    let threatened = false
    if (driving) {
      const rx = P.x[i] + P.ex[i] - player.pos.x
      const rz = P.z[i] + P.ez[i] - player.pos.z
      if (rx * rx + rz * rz < 225) {
        const ahead = rx * pfx + rz * pfz
        const lat = rx * pfz - rz * pfx
        const reach = 3 + pSpeed * 1.1
        const half = 1.6
        if (ahead > -2.2 && ahead < reach && Math.abs(lat) < half + 0.6 && (pSpeed > 0.4 || ahead < 2.5)) {
          threatened = true
          const side = lat >= 0 ? 1 : -1
          const push = 4.2 * dt
          P.ex[i] += pfz * side * push
          P.ez[i] += -pfx * side * push
          P.scared[i] = 1.6
          faceToward(i, -rx, -rz, dt)
        }
      }
    }
    if (!threatened && P.scared[i] > 0) P.scared[i] -= dt
    if (!threatened && P.scared[i] <= 0) {
      // drift back onto the path
      const e = Math.hypot(P.ex[i], P.ez[i])
      if (e > 0.01) {
        const k = Math.max(0, e - 0.6 * dt) / e
        P.ex[i] *= k
        P.ez[i] *= k
      }
    }
    {
      const e = Math.hypot(P.ex[i], P.ez[i])
      if (e > 3.2) {
        P.ex[i] *= 3.2 / e
        P.ez[i] *= 3.2 / e
      }
    }

    // ---------------------------------------------------- the walker's own plan
    const st = P.st[i]
    if (st === St.Walk) {
      const r = RUNS[P.run[i]]
      want = P.speed[i]
      if (P.scared[i] > 0) want = 0
      const ns = P.s[i] + P.dir[i] * P.v[i] * dt
      // a zebra over its own road: sometimes cross to the other side
      for (let q = 0; q < r.sides.length; q++) {
        const ci = r.sides[q]
        const c = XS[ci]
        if (P.seen[i] === ci) continue
        if ((P.s[i] - c.at) * (ns - c.at) <= 0) {
          P.seen[i] = ci
          if (rand() < 0.15) {
            // the run on the other side at this point
            let other = -1
            for (let k = 0; k < RUNS.length; k++) {
              const o = RUNS[k]
              if (o.road === r.road && o.low !== r.low && c.at > o.a0 + 0.5 && c.at < o.a1 - 0.5) {
                other = k
                break
              }
            }
            if (other >= 0) {
              const o = RUNS[other]
              runXZ(o, c.at, _pt)
              runXZ(r, c.at, _pt2)
              P.x[i] = _pt2.x
              P.z[i] = _pt2.z
              P.s[i] = c.at
              waitCross(i, ci, _pt.x, _pt.z, other, c.at, rand() < 0.5 ? 1 : -1)
              break
            }
          }
        }
      }
      if (P.st[i] === St.Walk) {
        if (ns <= r.a0 || ns >= r.a1) {
          P.s[i] = Math.min(r.a1, Math.max(r.a0, ns))
          atRunEnd(i)
        } else {
          P.s[i] = ns
          if (rand() < dt * 0.012) {
            // stop for a moment (phone, shop window)
            P.st[i] = St.Idle
            P.timer[i] = 2 + rand() * 5
          }
        }
        runXZ(r, P.s[i], _pt)
        moveX = _pt.x - P.x[i]
        moveZ = _pt.z - P.z[i]
        P.x[i] = _pt.x
        P.z[i] = _pt.z
      }
    } else if (st === St.Goto || st === St.Cross) {
      const dx = P.tx[i] - P.x[i]
      const dz = P.tz[i] - P.z[i]
      const d = Math.hypot(dx, dz)
      want = P.speed[i] * (st === St.Cross ? 1.15 : 1)
      if (P.scared[i] > 0) want = 0
      if (st === St.Cross) {
        const b = blockerPool[i]
        b.x = P.x[i]
        b.z = P.z[i]
        PED_BLOCKERS.push(b)
        if (blockedOnRoad(P.x[i], P.z[i])) want = 0
      }
      const step = P.v[i] * dt
      if (d <= step + 0.02) {
        P.x[i] = P.tx[i]
        P.z[i] = P.tz[i]
        startRun(i, P.nRun[i], P.nS[i], P.nDir[i] as 1 | -1)
      } else {
        moveX = (dx / d) * step
        moveZ = (dz / d) * step
        P.x[i] += moveX
        P.z[i] += moveZ
      }
    } else if (st === St.Wait) {
      const c = XS[P.cross[i]]
      faceToward(i, P.tx[i] - P.x[i], P.tz[i] - P.z[i], dt)
      P.timer[i] -= dt
      if (P.timer[i] <= 0) {
        P.timer[i] = 0.25
        const need = (c.a1 - c.a0 + 2) / (P.speed[i] * 1.15) + 1
        const cx = c.axis === 'x' ? c.at : (c.a0 + c.a1) / 2
        const cz = c.axis === 'x' ? (c.a0 + c.a1) / 2 : c.at
        const range = c.j >= 0 ? 26 : 42
        if (signalSafe(c, t, need) && !threatNear(cx, cz, range)) P.st[i] = St.Cross
      }
    } else if (st === St.Idle) {
      P.timer[i] -= dt
      if (P.timer[i] <= 0) P.st[i] = St.Walk
    }

    // ease speed, advance the walk cycle, face the way of travel
    P.v[i] += (want - P.v[i]) * Math.min(1, dt * 5)
    P.phase[i] += P.v[i] * 4.3 * dt
    if (!threatened && (moveX !== 0 || moveZ !== 0)) faceToward(i, moveX, moveZ, dt)
  }
}

const _pt2 = { x: 0, z: 0 }

/** Clear the pool (e.g. when the city unmounts). */
export function resetPeds() {
  peds.st.fill(0)
  peds.n = 0
  PED_BLOCKERS.length = 0
}

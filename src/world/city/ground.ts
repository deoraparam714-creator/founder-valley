/**
 * The city floor, built once at load:
 *   roads     – every carriageway, junction box, zebra and stop line as flat quads for the road material; lane paint,
 *               potholes, patches and manholes are drawn per pixel from a small per-profile line table (cityMats.ts).
 *   streets   – sidewalks, kerbs, medians and rental-yard floors, merged into one uber mesh.
 *   ground    – everything between the roads (minus landmarks, which lay their own ground) and the land beyond the
 *               city edge, for the ground material.
 * Also exports the crossings (for pedestrians) and the median strips (for shrubs and lamps).
 */
import * as THREE from 'three'
import { hashStr, mulberry32 } from '../../game/rng'
import { Batch, F_NX, F_NZ, F_PX, F_PY, F_PZ, mix } from './batch'
import { MAT, MAX_LINES, ROAD_KIND, type PaintLine } from './cityMats'
import { subtractAll } from './geom'
import {
  CITY,
  JUNCTION_BY_ID,
  JUNCTIONS,
  LANDMARKS,
  METRO,
  PLACE_GEO,
  RENTALS,
  ROADS,
  SEGMENTS,
  corridorRect,
  districtAt,
  roadRect,
  type Junction,
  type Rect,
  type Road,
  type Style,
} from './plan'

// ------------------------------------------------------------------ paint profiles

const solid = (off: number, hw = 0.06, color: 0 | 1 = 0): PaintLine => ({ off, hw, period: 0, duty: 1, color })
const dashed = (off: number, period = 9, duty = 0.35, hw = 0.06): PaintLine => ({ off, hw, period, duty, color: 0 })
const stain = (off: number, hw = 0.75): PaintLine => ({ off, hw, period: 0, duty: 1, color: 2 })

/** Lines of one road, most important first (the table holds MAX_LINES per profile). */
function linesOf(r: Road): PaintLine[] {
  const L: PaintLine[] = []
  const lanes = [...r.lanes].sort((a, b) => a.off - b.off)
  const pos = lanes.filter((l) => l.dir === lanes[lanes.length - 1].dir)
  const neg = lanes.filter((l) => l.dir !== lanes[lanes.length - 1].dir)
  const boundary = neg.length && pos.length ? (Math.max(...neg.map((l) => l.off)) + Math.min(...pos.map((l) => l.off))) / 2 : 0
  if (r.parking) {
    const [a, b] = r.parking
    const inner = Math.abs(a) < Math.abs(b) ? a : b
    L.push(solid(inner, 0.07))
    // bay ticks across the strip: a wide band with a short duty along the road
    L.push({ off: (a + b) / 2, hw: Math.abs(b - a) / 2 - 0.1, period: 5, duty: 0.03, color: 0 })
    L.push(dashed(boundary, 6, 0.5, 0.07))
    // edge line on the far kerb
    L.push(solid(-Math.sign(inner) * (r.w / 2 - 0.3)))
  } else if (r.median > 0) {
    L.push(solid(-r.median / 2 - 0.3, 0.07, 1), solid(r.median / 2 + 0.3, 0.07, 1))
    L.push(solid(-r.w / 2 + 0.3, 0.07), solid(r.w / 2 - 0.3, 0.07))
  } else if (r.major) {
    L.push(solid(boundary - 0.11, 0.055, 1), solid(boundary + 0.11, 0.055, 1))
    L.push(solid(-r.w / 2 + 0.3, 0.07), solid(r.w / 2 - 0.3, 0.07))
  } else {
    L.push(dashed(boundary, 4, 0.5, 0.06))
  }
  // dashed dividers between lanes running the same way
  for (const grp of [neg, pos])
    for (let i = 0; i + 1 < grp.length; i++) L.push(dashed((grp[i].off + grp[i + 1].off) / 2))
  // oil and tyre polish down the middle of each lane
  for (const l of lanes) if (L.length < MAX_LINES) L.push(stain(l.off, r.major ? 0.8 : 0.6))
  return L.slice(0, MAX_LINES)
}

export const PROFILES: PaintLine[][] = []
const PROFILE_OF: Record<string, number> = {}
{
  const seen = new Map<string, number>()
  for (const r of ROADS) {
    const lines = linesOf(r)
    const key = JSON.stringify(lines)
    let id = seen.get(key)
    if (id === undefined) {
      id = PROFILES.length
      PROFILES.push(lines)
      seen.set(key, id)
    }
    PROFILE_OF[r.id] = id
  }
}

// ------------------------------------------------------------------ crossings, medians

export interface Crossing {
  road: string
  /** centre along the road axis and half length along it (the zebra is 3 m wide) */
  at: number
  /** carriageway extent across (absolute coordinate on the other axis) */
  a0: number
  a1: number
  axis: 'x' | 'z'
}
export const CROSSINGS: Crossing[] = []

export interface MedianStrip {
  road: string
  axis: 'x' | 'z'
  c: number
  w: number
  from: number
  to: number
}
export const MEDIANS: MedianStrip[] = []

/** Where a road's carriageway leaves junction `j` (along its axis), on the side toward `dir`. */
function boxHalf(r: Road, j: Junction) {
  return r.axis === 'x' ? j.hx : j.hz
}

function armCount(j: Junction) {
  return Number(j.arms.n) + Number(j.arms.s) + Number(j.arms.e) + Number(j.arms.w)
}

/** Zebras at junction arms: signalled junctions, minor roads, and T-junctions. */
function zebraAtArm(r: Road, j: Junction) {
  const n = armCount(j)
  if (n <= 2) return false
  return j.signal || !r.major || n === 3
}

const PILLAR_XS = METRO.pillars.map((p) => p.x)

/** Mid-block zebras: under metro stations, along Food Street, at the busy places, and on some long majors. */
function midBlockZebras(r: Road, from: number, to: number): number[] {
  const out: number[] = []
  const len = to - from
  const ok = (p: number) => p - 4 > from + 12 && p + 4 < to - 12
  if (r.id === 'mg') {
    for (const s of METRO.stations) {
      let p = s.x
      for (let k = 0; k < 6 && PILLAR_XS.some((x) => Math.abs(x - p) < 3.5); k++) p += 3
      if (ok(p)) out.push(p)
    }
    return out
  }
  if (r.id === 'food') {
    for (const p of [40, 96]) if (ok(p)) out.push(p)
    return out
  }
  if (r.id === 'eighty') {
    for (const p of [-160, -250, 160]) if (ok(p)) out.push(p)
    return out
  }
  if (r.major && len > 90) {
    const h = (hashStr(`${r.id}:${from}`) % 100) / 100
    if (h < 0.45) {
      const p = Math.round((from + to) / 2 + (h - 0.22) * 20)
      if (ok(p)) out.push(p)
    }
  }
  return out
}

// ------------------------------------------------------------------ road surfaces (road material)

class RoadGeo {
  pos: number[] = []
  rd: number[] = []
  rd2: number[] = []
  uv: number[] = []
  idx: number[] = []

  rect(x0: number, z0: number, x1: number, z1: number, rd: (x: number, z: number) => [number, number, number, number], rd2: [number, number, number, number]) {
    const a = this.pos.length / 3
    const corners: [number, number][] = [
      [x0, z1],
      [x1, z1],
      [x1, z0],
      [x0, z0],
    ]
    for (const [x, z] of corners) {
      this.pos.push(x, 0, z)
      this.uv.push(x / 4, -z / 4)
      this.rd.push(...rd(x, z))
      this.rd2.push(...rd2)
    }
    this.idx.push(a, a + 1, a + 2, a, a + 2, a + 3)
  }

  build() {
    const g = new THREE.BufferGeometry()
    const n = this.pos.length / 3
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    const nrm = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) nrm[i * 3 + 1] = 1
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('aRd', new THREE.Float32BufferAttribute(this.rd, 4))
    g.setAttribute('aRd2', new THREE.Float32BufferAttribute(this.rd2, 4))
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1))
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
}

interface Span {
  a0: number
  a1: number
  kind: number
  /** for stop lines: the half of the road (across range) the paint covers; the rest stays plain lanes */
  c0?: number
  c1?: number
}

/** The across-range of the lanes travelling `dir` (where their stop line goes). */
function approachHalf(r: Road, dir: 1 | -1): [number, number] {
  const offs = r.lanes.filter((l) => l.dir === dir).map((l) => l.off)
  const others = r.lanes.filter((l) => l.dir !== dir).map((l) => l.off)
  const lo = Math.min(...offs) < Math.min(...others)
  const boundary = lo ? (Math.max(...offs) + Math.min(...others)) / 2 : (Math.min(...offs) + Math.max(...others)) / 2
  return lo ? [-r.w / 2, boundary] : [boundary, r.w / 2]
}

function buildRoads(): THREE.BufferGeometry {
  const G = new RoadGeo()
  for (const s of SEGMENTS) {
    const r = ROADS.find((q) => q.id === s.road)!
    const ja = JUNCTION_BY_ID[s.a]
    const jb = JUNCTION_BY_ID[s.b]
    const start = s.from + boxHalf(r, ja)
    const end = s.to - boxHalf(r, jb)
    if (end - start < 0.5) continue
    const prof = PROFILE_OF[r.id]
    const hw = r.w / 2
    const spans: Span[] = []
    const zebra = (p0: number, p1: number) => {
      spans.push({ a0: p0, a1: p1, kind: ROAD_KIND.zebra })
      CROSSINGS.push({ road: r.id, at: (p0 + p1) / 2, a0: r.c - hw, a1: r.c + hw, axis: r.axis })
    }
    const stop = (p0: number, p1: number, dir: 1 | -1) => {
      const [c0, c1] = approachHalf(r, dir)
      spans.push({ a0: p0, a1: p1, kind: ROAD_KIND.paint, c0, c1 })
    }
    let medFrom = start + 1.5
    let medTo = end - 1.5
    if (zebraAtArm(r, ja)) {
      zebra(start + 0.6, start + 3.6)
      // traffic heading toward `a` travels dir -1
      stop(start + 4.2, start + 4.65, -1)
      medFrom = start + 5.4
    }
    if (zebraAtArm(r, jb)) {
      zebra(end - 3.6, end - 0.6)
      stop(end - 4.65, end - 4.2, 1)
      medTo = end - 5.4
    }
    const mids = midBlockZebras(r, start, end)
    for (const p of mids) {
      zebra(p - 1.5, p + 1.5)
      stop(p - 3.15, p - 2.7, 1)
      stop(p + 2.7, p + 3.15, -1)
    }
    if (r.median > 0) {
      // the median runs between the stop lines, with a gap at each mid-block crossing
      const cuts = mids.map((p) => [p - 3.6, p + 3.6] as const).sort((a, b) => a[0] - b[0])
      let a = medFrom
      for (const [c0, c1] of cuts) {
        if (c0 - a > 2) MEDIANS.push({ road: r.id, axis: r.axis, c: r.c, w: r.median, from: a, to: c0 })
        a = c1
      }
      if (medTo - a > 2) MEDIANS.push({ road: r.id, axis: r.axis, c: r.c, w: r.median, from: a, to: medTo })
    }
    spans.sort((p, q) => p.a0 - q.a0)
    // fill the gaps with plain lanes
    const all: Span[] = []
    let cur = start
    for (const sp of spans) {
      if (sp.a0 > cur + 1e-4) all.push({ a0: cur, a1: sp.a0, kind: ROAD_KIND.lanes })
      all.push(sp)
      cur = Math.max(cur, sp.a1)
    }
    if (end > cur + 1e-4) all.push({ a0: cur, a1: end, kind: ROAD_KIND.lanes })

    const emit = (a0: number, a1: number, c0: number, c1: number, kind: number) => {
      const len = a1 - a0
      const rd = (x: number, z: number): [number, number, number, number] => {
        const across = r.axis === 'x' ? z - r.c : x - r.c
        const along = r.axis === 'x' ? x : z
        return [across, kind === ROAD_KIND.lanes ? along : along - a0, prof, kind]
      }
      const rd2: [number, number, number, number] = kind === ROAD_KIND.lanes ? [-hw, hw, 0, 0] : [-hw, hw, len, 0]
      if (r.axis === 'x') G.rect(a0, r.c + c0, a1, r.c + c1, rd, rd2)
      else G.rect(r.c + c0, a0, r.c + c1, a1, rd, rd2)
    }
    for (const sp of all) {
      if (sp.kind === ROAD_KIND.paint) {
        const c0 = sp.c0!
        const c1 = sp.c1!
        emit(sp.a0, sp.a1, c0, c1, ROAD_KIND.paint)
        if (c0 > -hw + 1e-3) emit(sp.a0, sp.a1, -hw, c0, ROAD_KIND.lanes)
        if (c1 < hw - 1e-3) emit(sp.a0, sp.a1, c1, hw, ROAD_KIND.lanes)
      } else emit(sp.a0, sp.a1, -hw, hw, sp.kind)
    }
  }
  for (const j of JUNCTIONS) {
    const mask = (j.arms.n ? 1 : 0) + (j.arms.s ? 2 : 0) + (j.arms.e ? 4 : 0) + (j.arms.w ? 8 : 0)
    G.rect(j.x - j.hx, j.z - j.hz, j.x + j.hx, j.z + j.hz, (x, z) => [x - j.x, z - j.z, 0, ROAD_KIND.box], [j.hx, j.hz, mask, 0])
  }
  return G.build()
}

// ------------------------------------------------------------------ sidewalks, kerbs, medians (uber)

const PAVER_TINT: Partial<Record<Style, string>> = {
  cbd: '#d9d3ca',
  shopping: '#e0d2c2',
  startup: '#d8cbbb',
  techpark: '#d4d2cc',
  hospital: '#d6d0c6',
  food: '#d9c4ae',
  market: '#c9b8a2',
  bazaar: '#cdb59a',
  industrial: '#b9b2a6',
  depot: '#b9b2a6',
  outskirts: '#c2b49e',
}

/** Paved areas: every road corridor minus every carriageway, without overlaps. */
export function pavedRects(): Rect[] {
  const roads = ROADS.map(roadRect)
  const out: Rect[] = []
  for (const r of ROADS) {
    const pieces = subtractAll([corridorRect(r)], [...roads, ...out])
    out.push(...pieces)
  }
  return out
}

/** Intervals along a road's kerb on one side, minus where crossing carriageways cut through. */
function kerbRuns(r: Road, lowSide: boolean): [number, number][] {
  let runs: [number, number][] = [[r.from, r.to]]
  for (const j of JUNCTIONS) {
    if (j.ew !== r.id && j.ns !== r.id) continue
    const arm = r.axis === 'x' ? (lowSide ? j.arms.n : j.arms.s) : lowSide ? j.arms.w : j.arms.e
    if (!arm) continue
    const c = r.axis === 'x' ? j.x : j.z
    const h = r.axis === 'x' ? j.hx : j.hz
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
  return runs.filter(([a, b]) => b - a > 0.05)
}

function buildStreets(): THREE.BufferGeometry {
  const b = new Batch()
  const rand = mulberry32(hashStr('city-streets'))
  // sidewalks
  for (const p of pavedRects()) {
    const st = districtAt((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2).style
    const tint = PAVER_TINT[st] ?? '#d6cbbd'
    b.floor(MAT.pavers, mix(tint, '#b8ad9e', rand() * 0.25), p.x0, p.z0, p.x1, p.z1, 0, 2)
  }
  // kerbs: just outside each carriageway edge; x-roads extend 0.3 into the corner so the two kerbs meet
  for (const r of ROADS) {
    const mat = r.major ? MAT.kerb : MAT.concrete
    const col = r.major ? '#ffffff' : '#b5afa5'
    for (const low of [true, false]) {
      const e = low ? r.c - r.w / 2 - 0.15 : r.c + r.w / 2 + 0.15
      for (const [a0, a1] of kerbRuns(r, low)) {
        const ext = r.axis === 'x' ? 0.3 : 0
        const s0 = a0 - (a0 > r.from + 1e-3 ? ext : 0)
        const s1 = a1 + (a1 < r.to - 1e-3 ? ext : 0)
        if (r.axis === 'x') b.aabb(mat, col, s0, 0, e - 0.15, s1, 0.16, e + 0.15, { uv: [2, 2] })
        else b.aabb(mat, col, e - 0.15, 0, s0, e + 0.15, 0.16, s1, { uv: [2, 2] })
      }
    }
  }
  // medians: painted kerb sides, a soil bed on top (shrubs are added by the street-life pass)
  for (const m of MEDIANS) {
    const h = 0.24
    if (m.axis === 'x') {
      b.aabb(MAT.kerb, '#ffffff', m.from, 0, m.c - m.w / 2, m.to, h, m.c + m.w / 2, { uv: [2, 2], faces: F_PZ | F_NZ | F_PX | F_NX })
      b.floor(MAT.soil, '#9a8a74', m.from + 0.15, m.c - m.w / 2 + 0.15, m.to - 0.15, m.c + m.w / 2 - 0.15, h, 2.5)
      b.aabb(MAT.concrete, '#a9a398', m.from, h - 0.04, m.c - m.w / 2, m.to, h + 0.02, m.c - m.w / 2 + 0.15, { faces: F_PY })
      b.aabb(MAT.concrete, '#a9a398', m.from, h - 0.04, m.c + m.w / 2 - 0.15, m.to, h + 0.02, m.c + m.w / 2, { faces: F_PY })
    } else {
      b.aabb(MAT.kerb, '#ffffff', m.c - m.w / 2, 0, m.from, m.c + m.w / 2, h, m.to, { uv: [2, 2], faces: F_PX | F_NX | F_PZ | F_NZ })
      b.floor(MAT.soil, '#9a8a74', m.c - m.w / 2 + 0.15, m.from + 0.15, m.c + m.w / 2 - 0.15, m.to - 0.15, h, 2.5)
    }
  }
  // rental yards: swept concrete with painted bays
  for (const y of RENTALS) {
    b.floor(MAT.concrete, '#c2bcb2', y.yard.x0, y.yard.z0, y.yard.x1, y.yard.z1, 0, 3)
    for (const s of y.spots) {
      const along = Math.abs(Math.sin(s.heading)) > 0.5 ? 'z' : 'x'
      // white bay outline: two side lines
      for (const d of [-1.4, 1.4]) {
        if (along === 'x') b.floor(MAT.paint, '#e8e4da', s.x - 0.04 + d, s.z - 2.4, s.x + 0.04 + d, s.z + 2.4, 0.012)
        else b.floor(MAT.paint, '#e8e4da', s.x - 2.4, s.z - 0.04 + d, s.x + 2.4, s.z + 0.04 + d, 0.012)
      }
    }
  }
  return b.build()!
}

// ------------------------------------------------------------------ the ground between roads

const GREEN: Partial<Record<Style, number>> = {
  lake: 0.9,
  park: 0.95,
  garden: 0.95,
  campus: 0.8,
  techpark: 0.7,
  residential: 0.55,
  apartments: 0.55,
  oldres: 0.45,
  hospital: 0.5,
  stadium: 0.7,
  startup: 0.35,
  cbd: 0.35,
  shopping: 0.25,
  food: 0.2,
  market: 0.12,
  bazaar: 0.1,
  industrial: 0.05,
  depot: 0.1,
  outskirts: 0.7,
}

/** Rectangles the ground mesh leaves out (other systems draw their own floor there). */
export const GROUND_HOLES: Rect[] = [
  ...LANDMARKS.map((l) => l.rect),
  ...RENTALS.map((r) => r.yard),
  { x0: -39, x1: -23, z0: -22, z1: -5 }, // home plot (HomePlot.tsx draws it)
  ...PLACE_GEO.filter((p) => p.lot && !p.solid).map((p) => p.lot!),
]

function buildGround(): THREE.BufferGeometry {
  const pos: number[] = []
  const gr: number[] = []
  const idx: number[] = []
  const put = (r: Rect, g: number, y = 0) => {
    const a = pos.length / 3
    pos.push(r.x0, y, r.z1, r.x1, y, r.z1, r.x1, y, r.z0, r.x0, y, r.z0)
    gr.push(g, g, g, g)
    idx.push(a, a + 1, a + 2, a, a + 2, a + 3)
  }
  const corridors = ROADS.map(corridorRect)
  const blocks = subtractAll([CITY], [...corridors, ...GROUND_HOLES])
  for (const r of blocks) {
    const d = districtAt((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2)
    put(r, GREEN[d.style] ?? 0.5)
  }
  // beyond the city edge: scrub, fields and village land out to the haze
  const FAR = 1600
  const outer = subtractAll([{ x0: -FAR, x1: FAR, z0: -FAR, z1: FAR }], [CITY])
  for (const r of outer) put(r, 0.75)
  const g = new THREE.BufferGeometry()
  const n = pos.length / 3
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  const nrm = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) nrm[i * 3 + 1] = 1
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  g.setAttribute('aGr', new THREE.Float32BufferAttribute(gr, 1))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}

// ------------------------------------------------------------------ public

let CACHE: { roads: THREE.BufferGeometry; streets: THREE.BufferGeometry; ground: THREE.BufferGeometry } | null = null

/** Build (once) the road, street and ground geometries. Also fills CROSSINGS and MEDIANS. */
export function groundGeometries() {
  if (CACHE) return CACHE
  const roads = buildRoads()
  CACHE = { roads, streets: buildStreets(), ground: buildGround() }
  return CACHE
}

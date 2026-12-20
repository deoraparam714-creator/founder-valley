/**
 * The landmarks the plan leaves as empty rectangles: Ulsoor Lake, Orbit Tech Park, Cubbon Park, the cricket
 * stadium, Sri Ganapathi Temple, Noor Masjid, the Church of Good Hope, the Nandi Temple, Lalbagh, the Vidya
 * campus, the metro depot and the bus depot. Each draws its own ground (the city ground has holes there), its
 * buildings and furniture into the chunk sink, its trees into LANDMARK_TREES (canopies are instanced by
 * trees.tsx) and registers its colliders as `city:<id>`.
 * Religious buildings are generic and respectful: recognisable forms, no real institution's details.
 */
import { hashStr, mulberry32 } from '../../game/rng'
import { Batch, mix, shade } from './batch'
import type { ChunkSink } from './chunks'
import { FK, GS, MAT } from './cityMats'
import { MASK, setGroup, type Shape } from './collide'
import { subtractAll } from './geom'
import { LAYER } from './layers'
import { bench, cityBus, metroCar, palm, parkedCar, parkLamp, treeTrunk } from './models'
import { LANDMARKS, PLACE_GEO, RENTALS, WATER, overlaps, type Landmark, type Rect, type Side } from './plan'
import { signUV } from './signs'
import type { TreeSpec } from './trees'

export const LANDMARK_TREES: TreeSpec[] = []
/** Lamp bulbs in the landmarks (for the few real lights near the camera at night). */
export const LANDMARK_LIGHTS: { x: number; y: number; z: number }[] = []

interface L {
  lm: Landmark
  r: Rect
  sink: ChunkSink
  cols: Shape[]
  rand: () => number
  /** rects inside the landmark that belong to someone else (place lots, rental yards) */
  taken: Rect[]
}

const k = (c: L, x: number, z: number) => c.sink.kit(x, z)

// ------------------------------------------------------------------ helpers

/** Floor over a rect, split into ≤ 32 m tiles so each lands in its chunk; skips the taken rects. */
function floor(c: L, r: Rect, mat: number, col: string, y = 0, tile = 3) {
  for (const p of subtractAll([r], c.taken))
    for (let x = p.x0; x < p.x1 - 0.01; x += 32)
      for (let z = p.z0; z < p.z1 - 0.01; z += 32) {
        const x1 = Math.min(p.x1, x + 32)
        const z1 = Math.min(p.z1, z + 32)
        k(c, (x + x1) / 2, (z + z1) / 2).floor(mat, col, x, z, x1, z1, y, tile)
      }
}

/** A straight strip (path, road) from (ax, az) to (bx, bz), w wide, slightly above the ground. */
function strip(c: L, ax: number, az: number, bx: number, bz: number, w: number, mat: number, col: string, y = 0.02) {
  const L = Math.hypot(bx - ax, bz - az)
  const n = Math.max(1, Math.ceil(L / 30))
  const ux = (bx - ax) / L
  const uz = (bz - az) / L
  const px = -uz * (w / 2)
  const pz = ux * (w / 2)
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * L
    const t1 = ((i + 1) / n) * L
    const x0 = ax + ux * t0
    const z0 = az + uz * t0
    const x1 = ax + ux * t1
    const z1 = az + uz * t1
    k(c, (x0 + x1) / 2, (z0 + z1) / 2).quad4(mat, col, [x0 + px, y, z0 + pz, x1 + px, y, z1 + pz, x1 - px, y, z1 - pz, x0 - px, y, z0 - pz], [0, 1, 0], 2.5)
  }
}

function tree(c: L, x: number, z: number, s: number, gulmohar = false, guard = false) {
  const seed = c.rand()
  treeTrunk(k(c, x, z), x, z, s, guard, seed)
  LANDMARK_TREES.push({ x, z, s, gulmohar, seed })
  c.cols.push({ t: 'circle', x, z, r: 0.3 * s, mask: MASK.both })
}

function lampAt(c: L, x: number, z: number) {
  parkLamp(k(c, x, z), x, z)
  LANDMARK_LIGHTS.push({ x, y: 3.6, z })
  c.cols.push({ t: 'circle', x, z, r: 0.2, mask: MASK.both })
}

function benchAt(c: L, x: number, z: number, ry: number) {
  bench(k(c, x, z), x, z, ry)
  c.cols.push({ t: 'box', x0: x - 0.95, x1: x + 0.95, z0: z - 0.95, z1: z + 0.95, mask: MASK.walk })
}

function boxCol(c: L, x0: number, z0: number, x1: number, z1: number, mask: number = MASK.both) {
  c.cols.push({ t: 'box', x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), mask })
}

/** Is (x, z) clear of the taken rects (with a margin)? */
function free(c: L, x: number, z: number, m = 2) {
  return !c.taken.some((t) => x > t.x0 - m && x < t.x1 + m && z > t.z0 - m && z < t.z1 + m)
}

type WallStyle = 'plaster' | 'railing' | 'stripes' | 'stone' | 'grill'

/**
 * Compound wall / railing along one side of the landmark (inset 0.3 m), with gaps (along-axis ranges) and
 * skipping the taken rects. Colliders follow the solid runs.
 */
function wallSide(c: L, side: Side, h: number, style: WallStyle, col: string, gaps: [number, number][] = []) {
  const r = c.r
  const alongX = side === 'n' || side === 's'
  const fixed = side === 'n' ? r.z0 + 0.3 : side === 's' ? r.z1 - 0.3 : side === 'w' ? r.x0 + 0.3 : r.x1 - 0.3
  const a0 = alongX ? r.x0 : r.z0
  const a1 = alongX ? r.x1 : r.z1
  // cut by gaps and taken rects
  const cuts = [...gaps]
  for (const t of c.taken) {
    const hit = alongX ? fixed > t.z0 - 1 && fixed < t.z1 + 1 : fixed > t.x0 - 1 && fixed < t.x1 + 1
    if (hit) cuts.push(alongX ? [t.x0 - 0.5, t.x1 + 0.5] : [t.z0 - 0.5, t.z1 + 0.5])
  }
  cuts.sort((p, q) => p[0] - q[0])
  let runs: [number, number][] = [[a0, a1]]
  for (const [g0, g1] of cuts) {
    const next: [number, number][] = []
    for (const [s0, s1] of runs) {
      if (g1 <= s0 || g0 >= s1) next.push([s0, s1])
      else {
        if (g0 > s0) next.push([s0, g0])
        if (g1 < s1) next.push([g1, s1])
      }
    }
    runs = next
  }
  for (const [s0, s1] of runs) {
    if (s1 - s0 < 0.4) continue
    // split long runs per 32 m for chunking
    for (let a = s0; a < s1 - 0.01; a += 32) {
      const b2 = Math.min(s1, a + 32)
      const L = b2 - a
      const m = (a + b2) / 2
      const x = alongX ? m : fixed
      const z = alongX ? fixed : m
      const kb = k(c, x, z)
      const w = alongX ? L : 0.25
      const d = alongX ? 0.25 : L
      if (style === 'railing' || style === 'grill') {
        const base = style === 'grill' ? 0.6 : 0.3
        kb.box(MAT.concrete, '#b9b2a6', alongX ? L : 0.35, base, alongX ? 0.35 : L, x, base / 2, z)
        kb.box(MAT.steel, '#2f3a34', alongX ? L : 0.05, 0.05, alongX ? 0.05 : L, x, h, z)
        kb.box(MAT.steel, '#2f3a34', alongX ? L : 0.04, 0.04, alongX ? 0.04 : L, x, base + 0.15, z)
        for (let t = 0.6; t < L; t += 0.6) {
          const px = alongX ? a + t : x
          const pz = alongX ? z : a + t
          kb.box(MAT.steel, '#2f3a34', 0.035, h - base, 0.035, px, base + (h - base) / 2, pz)
        }
        for (let t = 0; t <= L; t += 6) {
          const px = alongX ? a + t : x
          const pz = alongX ? z : a + t
          kb.box(MAT.concrete, '#a8a196', 0.4, h + 0.2, 0.4, px, (h + 0.2) / 2, pz)
        }
      } else if (style === 'stripes') {
        // temple wall: vertical red and white bands, a stone coping
        const n = Math.max(1, Math.round(L / 0.9))
        for (let i = 0; i < n; i++) {
          const t0 = a + (i * L) / n
          const t1 = a + ((i + 1) * L) / n
          const bx = alongX ? (t0 + t1) / 2 : x
          const bz = alongX ? z : (t0 + t1) / 2
          kb.box(MAT.plaster, i % 2 ? '#f4efe2' : '#b8452a', alongX ? t1 - t0 : 0.4, h, alongX ? 0.4 : t1 - t0, bx, h / 2, bz, { uv: 2 })
        }
        kb.box(MAT.stone, '#c9c2b4', alongX ? L : 0.55, 0.15, alongX ? 0.55 : L, x, h + 0.075, z)
      } else {
        const mat = style === 'stone' ? MAT.stone : MAT.plaster
        kb.box(mat, col, w, h, d, x, h / 2, z, { uv: 2 })
        kb.box(MAT.concrete, shade(col, 0.85), alongX ? L : 0.35, 0.1, alongX ? 0.35 : L, x, h + 0.05, z)
      }
      if (alongX) boxCol(c, a, fixed - 0.2, b2, fixed + 0.2)
      else boxCol(c, fixed - 0.2, a, fixed + 0.2, b2)
    }
  }
}

/** Gate pillars with an arched board over a gap of width w centred at (x, z), facing out of `side`. */
function gateArch(c: L, side: Side, x: number, z: number, w: number, key: string, h = 5.2, col = '#e8e2d6') {
  const kb = k(c, x, z)
  const alongX = side === 'n' || side === 's'
  const ry = side === 's' ? 0 : side === 'n' ? Math.PI : side === 'e' ? Math.PI / 2 : -Math.PI / 2
  for (const s of [-1, 1]) {
    const px = alongX ? x + s * (w / 2 + 0.4) : x
    const pz = alongX ? z : z + s * (w / 2 + 0.4)
    kb.box(MAT.plaster, col, 0.8, h, 0.8, px, h / 2, pz, { uv: 2 })
    kb.box(MAT.concrete, shade(col, 0.85), 1.0, 0.25, 1.0, px, h + 0.12, pz)
    kb.sphere(MAT.paint, '#d9a54a', 0.25, px, h + 0.45, pz, { w: 8, h: 5 })
    c.cols.push({ t: 'box', x0: px - 0.45, x1: px + 0.45, z0: pz - 0.45, z1: pz + 0.45, mask: MASK.both })
  }
  const bw = w + 0.4
  const bh = Math.min(1.1, bw / 5.63)
  kb.box(MAT.plaster, col, alongX ? bw + 1.6 : 0.6, 0.9, alongX ? 0.6 : bw + 1.6, x, h - 0.45, z, { uv: 2 })
  const nx = side === 'e' ? 1 : side === 'w' ? -1 : 0
  const nz = side === 's' ? 1 : side === 'n' ? -1 : 0
  kb.quad(MAT.sign, '#ffffff', bh * 5.63, bh, x + nx * 0.32, h - 0.45, z + nz * 0.32, { ry, uv: signUV(key) })
}

/** A facade-material box (windows by kind) facing `front`. */
function block(c: L, r: Rect, h: number, o: { kind: number; tint: string; layer?: number; floorH?: number; groundH?: number; gs?: number; front: Side; roof?: boolean }) {
  c.sink.box({
    ...r,
    y0: 0,
    y1: h,
    kind: o.kind,
    front: o.front,
    gs: o.gs ?? GS.none,
    floorH: o.floorH ?? 3.4,
    groundH: o.groundH ?? 0.4,
    topY: h - 0.9,
    seed: (hashStr(`${r.x0},${r.z0}`) % 1000) / 1000,
    tint: mix(o.tint, o.tint, 0),
    layer: o.layer ?? LAYER.plaster,
    roof: o.roof ?? true,
  })
  boxCol(c, r.x0, r.z0, r.x1, r.z1)
}

function segDist(x: number, z: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax
  const dz = bz - az
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(x - ax - dx * t, z - az - dz * t)
}

/** Ellipse ring helpers. */
function ell(cx: number, cz: number, rx: number, rz: number, a: number): [number, number] {
  return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]
}

/** Ground of a rect with an elliptic hole (star-shaped around the ellipse centre). */
function floorAroundEllipse(c: L, w: { x: number; z: number; rx: number; rz: number }, pad: number, mat: number, col: string) {
  const r = c.r
  const N = 64
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2
    const a1 = ((i + 1) / N) * Math.PI * 2
    const [ix0, iz0] = ell(w.x, w.z, w.rx + pad, w.rz + pad, a0)
    const [ix1, iz1] = ell(w.x, w.z, w.rx + pad, w.rz + pad, a1)
    const ray = (a: number): [number, number] => {
      const dx = Math.cos(a)
      const dz = Math.sin(a)
      const tx = dx > 0 ? (r.x1 - w.x) / dx : dx < 0 ? (r.x0 - w.x) / dx : Infinity
      const tz = dz > 0 ? (r.z1 - w.z) / dz : dz < 0 ? (r.z0 - w.z) / dz : Infinity
      const t = Math.min(tx, tz)
      return [w.x + dx * t, w.z + dz * t]
    }
    const [ox0, oz0] = ray(a0)
    const [ox1, oz1] = ray(a1)
    // corners of the rect between the two rays: split the outer edge at them
    const pts: [number, number][] = [[ox0, oz0]]
    for (const [qx, qz] of [
      [r.x0, r.z0],
      [r.x1, r.z0],
      [r.x1, r.z1],
      [r.x0, r.z1],
    ]) {
      let qa = Math.atan2(qz - w.z, qx - w.x)
      if (qa < 0) qa += Math.PI * 2
      if (qa > a0 && qa < a1) pts.push([qx, qz])
    }
    pts.push([ox1, oz1])
    const kb = k(c, (ix0 + ox0) / 2, (iz0 + oz0) / 2)
    // fan: inner edge to each outer piece
    for (let j = 0; j + 1 < pts.length; j++) {
      const [p0x, p0z] = pts[j]
      const [p1x, p1z] = pts[j + 1]
      const ax = j === 0 ? ix0 : ix1
      const az = j === 0 ? iz0 : iz1
      kb.quad4(mat, col, [ax, 0, az, p0x, 0, p0z, p1x, 0, p1z, j === 0 ? ix1 : ix1, 0, j === 0 ? iz1 : iz1], [0, 1, 0], 3)
    }
  }
}

/** Stone embankment and railing around a water ellipse; returns nothing (the water itself is Lakes). */
function embankment(c: L, w: { x: number; z: number; rx: number; rz: number }, promenade: number, rail: boolean) {
  const N = 64
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2
    const a1 = ((i + 1) / N) * Math.PI * 2
    const [x0, z0] = ell(w.x, w.z, w.rx, w.rz, a0)
    const [x1, z1] = ell(w.x, w.z, w.rx, w.rz, a1)
    const [px0, pz0] = ell(w.x, w.z, w.rx + promenade, w.rz + promenade, a0)
    const [px1, pz1] = ell(w.x, w.z, w.rx + promenade, w.rz + promenade, a1)
    const kb = k(c, x0, z0)
    // promenade paving between the water's edge and the lawn
    kb.quad4(MAT.pavers, '#c9b9a0', [x0, 0.02, z0, x1, 0.02, z1, px1, 0.02, pz1, px0, 0.02, pz0], [0, 1, 0], 2)
    // inner wall down to below the water, coping on top
    const nx = Math.cos((a0 + a1) / 2)
    const nz = Math.sin((a0 + a1) / 2)
    kb.quad4(MAT.stone, '#8f877c', [x0, 0.35, z0, x1, 0.35, z1, x1, -0.9, z1, x0, -0.9, z0], [-nx, 0, -nz], 1.5)
    const [cx0, cz0] = ell(w.x, w.z, w.rx + 0.5, w.rz + 0.5, a0)
    const [cx1, cz1] = ell(w.x, w.z, w.rx + 0.5, w.rz + 0.5, a1)
    kb.quad4(MAT.stone, '#b5ad9f', [x0, 0.35, z0, x1, 0.35, z1, cx1, 0.35, cz1, cx0, 0.35, cz0], [0, 1, 0], 1.5)
    kb.quad4(MAT.stone, '#a39b8e', [cx0, 0.35, cz0, cx1, 0.35, cz1, cx1, 0.02, cz1, cx0, 0.02, cz0], [nx, 0, nz], 1.5)
    if (rail) {
      const [rx0, rz0] = ell(w.x, w.z, w.rx + 0.25, w.rz + 0.25, a0)
      const [rx1, rz1] = ell(w.x, w.z, w.rx + 0.25, w.rz + 0.25, a1)
      kb.cable(MAT.steel, '#d9dde0', rx0, 1.2, rz0, rx1, 1.2, rz1, 0, 0.03, 1)
      kb.cable(MAT.steel, '#d9dde0', rx0, 0.75, rz0, rx1, 0.75, rz1, 0, 0.02, 1)
      kb.cyl(MAT.steel, '#d9dde0', 0.04, 0.04, 0.9, 5, rx0, 0.8, rz0)
    }
  }
}

// ------------------------------------------------------------------ the landmarks

function lake(c: L) {
  const w = WATER[0]
  const r = c.r
  floorAroundEllipse(c, w, 5, MAT.grass, '#9fb070')
  embankment(c, w, 5, true)
  // island with trees
  const kb = k(c, w.x - 6, w.z - 4)
  kb.sphere(MAT.grass, '#8aa060', 1, w.x - 6, -0.9, w.z - 4, { sx: 10, sy: 1.6, sz: 7, dome: true, w: 14, h: 4 })
  for (const [dx, dz, s] of [
    [-3, -1, 1.1],
    [2, 1.5, 0.9],
    [-8, 1, 0.8],
  ])
    tree(c, w.x - 6 + dx, w.z - 4 + dz, s)
  // boat jetty off the south shore by the boat club and the pedal boats
  const jx = -236
  const jz0 = w.z + w.rz * Math.sqrt(Math.max(0, 1 - ((jx - w.x) / w.rx) ** 2))
  const jb = k(c, jx, jz0)
  jb.box(MAT.wood, '#8a6a48', 3, 0.2, 9, jx, 0.25, jz0 - 4, { uv: 1 })
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) jb.cyl(MAT.wood, '#5a4430', 0.12, 0.12, 1.4, 6, jx + s * 1.3, -0.4, jz0 - 1 - i * 2.6)
  for (let i = 0; i < 6; i++) {
    const bx = jx + (i % 3 - 1) * 4.5 + (i > 2 ? 2 : 0)
    const bz = jz0 - 9 - (i > 2 ? 5 : 0) - c.rand() * 2
    swanBoat(jb, bx, bz, c.rand() * 6.28, i)
  }
  // lawn: trees in a loose ring, benches and lamps on the promenade
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + c.rand() * 0.08
    const pad = 8 + c.rand() * 14
    const [x, z] = ell(w.x, w.z, w.rx + pad, w.rz + pad, a)
    if (x < r.x0 + 3 || x > r.x1 - 3 || z < r.z0 + 3 || z > r.z1 - 3 || !free(c, x, z, 3)) continue
    tree(c, x, z, 0.9 + c.rand() * 0.5, c.rand() < 0.2)
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.1
    const [x, z] = ell(w.x, w.z, w.rx + 3.2, w.rz + 3.2, a)
    if (!free(c, x, z, 1)) continue
    if (i % 2) lampAt(c, x, z)
    else benchAt(c, x, z, Math.atan2(Math.cos(a) * w.rz, Math.sin(a) * w.rx) + Math.PI)
  }
  // a path from the MG Road gate to the promenade
  strip(c, -262, r.z1, -262, w.z + w.rz + 4, 4, MAT.pavers, '#c9b9a0')
  wallSide(c, 'n', 1.3, 'railing', '#2f3a34')
  wallSide(c, 'w', 1.3, 'railing', '#2f3a34')
  wallSide(c, 'e', 1.3, 'railing', '#2f3a34')
  wallSide(c, 's', 1.3, 'railing', '#2f3a34', [[-268, -256]])
  gateArch(c, 's', -262, r.z1 - 0.3, 5, 'b:ulsoor', 4.6)
}

function swanBoat(b: Batch, x: number, z: number, ry: number, i: number) {
  b.frame(x, -0.35, z, ry)
  const col = ['#ffffff', '#ffd23f', '#ff8fa3', '#8fd3ff'][i % 4]
  b.sphere(MAT.gloss, col, 1, 0, 0.25, 0, { sx: 0.9, sy: 0.45, sz: 1.5, dome: true, w: 10, h: 3 })
  b.box(MAT.gloss, shade(col, 0.9), 1.4, 0.15, 1.8, 0, 0.55, -0.1)
  b.cyl(MAT.gloss, col, 0.12, 0.18, 1.2, 6, 0, 1.0, 1.1, { rx: 0.35 })
  b.sphere(MAT.gloss, col, 0.2, 0, 1.6, 1.35, { w: 6, h: 4 })
  b.box(MAT.paint, '#f08a1c', 0.08, 0.08, 0.25, 0, 1.58, 1.6)
  b.box(MAT.paint, '#c8102e', 1.2, 0.08, 1.0, 0, 1.5, -0.4)
  for (const s of [-1, 1]) b.box(MAT.steel, '#9aa2a8', 0.04, 0.9, 0.04, s * 0.55, 1.05, -0.4)
  b.unframe()
}

function techpark(c: L) {
  const r = c.r
  floor(c, r, MAT.grass, '#8fa860')
  // internal ring road and the plaza in front of the lobby
  strip(c, -5, r.z1, -5, -170, 7, MAT.asphalt, '#5a5a58')
  strip(c, -46, -170, 46, -170, 7, MAT.asphalt, '#5a5a58')
  strip(c, -46, -170, -46, -195, 7, MAT.asphalt, '#5a5a58')
  strip(c, 46, -170, 46, -195, 7, MAT.asphalt, '#5a5a58')
  floor(c, { x0: -1, x1: 14, z0: -166, z1: -150 }, MAT.pavers, '#d4d0c8', 0.03, 2)
  // towers
  const towers: [Rect, number, string][] = [
    [{ x0: -48, x1: -20, z0: -234, z1: -200 }, 46, '#a9c2cf'],
    [{ x0: -12, x1: 16, z0: -234, z1: -204 }, 62, '#9fb6c8'],
    [{ x0: 24, x1: 50, z0: -232, z1: -200 }, 52, '#b4c8d0'],
    [{ x0: 18, x1: 38, z0: -190, z1: -177 }, 30, '#a3bccb'],
  ]
  towers.forEach(([t, h, tint], i) => {
    block(c, t, h, { kind: FK.curtain, tint, layer: LAYER.concrete, floorH: 3.8, groundH: 5, gs: GS.lobby, front: 's' })
    const cx = (t.x0 + t.x1) / 2
    const kb = k(c, cx, t.z1)
    kb.box(MAT.concrete, '#e8e6e0', t.x1 - t.x0 - 3, 4, t.z1 - t.z0 - 3, cx, h + 2, (t.z0 + t.z1) / 2)
    kb.quad(MAT.sign, '#ffffff', 12, 12 / 5.63, cx, h - 2, t.z1 + 0.05, { uv: signUV('b:techpark') })
    kb.box(MAT.glass, '#9fc0d0', 8, 0.2, 4, cx, 5.2, t.z1 + 2)
    void i
  })
  // food court pavilion and a fountain on the plaza
  const fc: Rect = { x0: -40, x1: -16, z0: -190, z1: -178 }
  block(c, fc, 6, { kind: FK.office, tint: '#efe6d6', front: 's', gs: GS.lobby, groundH: 6 })
  k(c, -28, -178).box(MAT.awning, '#ff6b4a', 24, 0.2, 3, -28, 4.2, -176.5, { uv: [1.6, 1] })
  k(c, -28, -178).quad(MAT.sign, '#ffffff', 6, 6 / 5.63, -28, 5.3, -177.9, { uv: signUV('b:foodcourt') })
  const fb = k(c, 6, -158)
  fb.cyl(MAT.stone, '#bdb5a5', 4, 4.2, 0.6, 24, 6, 0.3, -158)
  fb.cyl(MAT.water, '#4a8ca0', 3.7, 3.7, 0.05, 24, 6, 0.58, -158)
  fb.cyl(MAT.stone, '#d6cfc2', 0.5, 0.7, 1.6, 10, 6, 1.2, -158)
  fb.sphere(MAT.glass, '#cfe6f0', 0.8, 6, 2.2, -158, { sy: 1.4, w: 8, h: 5 })
  c.cols.push({ t: 'circle', x: 6, z: -158, r: 4.2, mask: MASK.both })
  // parked cars along the ring road
  const cols = ['#e8e6e0', '#1d1d1f', '#6b6f73', '#8a1f3a', '#1f3f8a', '#c9ccd0']
  for (let i = 0; i < 10; i++) {
    const x = -40 + i * 3
    if (x > -20) break
    parkedCar(k(c, x, -164), x, -164, Math.PI, cols[i % cols.length])
    boxCol(c, x - 1, -166.2, x + 1, -161.8, MASK.both)
  }
  // trees along the roads and lawns
  for (let x = -44; x <= 44; x += 11) if (free(c, x, -197) && !(x > -14 && x < 18)) tree(c, x, -197, 1)
  for (let z = -140; z > -166; z -= 8) for (const x of [-10.5, 0.5]) if (free(c, x, z, 1)) tree(c, x, z, 0.9)
  for (let i = 0; i < 6; i++) lampAt(c, -40 + i * 16, -175.2)
  wallSide(c, 'n', 2.4, 'plaster', '#d8d3cb')
  wallSide(c, 'w', 2.4, 'plaster', '#d8d3cb')
  wallSide(c, 'e', 2.4, 'plaster', '#d8d3cb')
  wallSide(c, 's', 1.6, 'grill', '#2f3a34', [[-9, -1]])
  // gate: security cabin and boom barrier
  const gb = k(c, -5, r.z1)
  gb.box(MAT.plaster, '#e8e2d6', 2, 2.5, 2, 1.2, 1.25, r.z1 - 2)
  gb.box(MAT.glassLit, '#ffe0b0', 1.4, 0.8, 0.05, 1.2, 1.6, r.z1 - 0.98)
  gb.box(MAT.paint, '#c8102e', 6, 0.12, 0.12, -5, 1.0, r.z1 - 0.8)
  gb.quad(MAT.sign, '#ffffff', 2.6, 2.6 / 5.63, 1.2, 2.9, r.z1 - 0.95, { uv: signUV('b:gate') })
  boxCol(c, 0.2, r.z1 - 3, 2.2, r.z1 - 1)
}

function park(c: L) {
  const r = c.r
  floor(c, r, MAT.grass, '#93ad62')
  // laterite paths: the main avenue from the MG Road gate, a cross path, diagonals, a loop round the bandstand
  const bx = 124
  const bz = -192
  strip(c, 110, r.z1, 110, r.z0, 6, MAT.soil, '#b98a62')
  strip(c, r.x0, -190, r.x1, -190, 4, MAT.soil, '#b98a62')
  strip(c, r.x0 + 4, r.z1 - 4, bx, bz, 3, MAT.soil, '#b98a62')
  strip(c, r.x1 - 4, r.z0 + 4, bx, bz, 3, MAT.soil, '#b98a62')
  strip(c, r.x1 - 4, -150, 140, -175, 3, MAT.soil, '#b98a62')
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * Math.PI * 2
    const a1 = ((i + 1) / 16) * Math.PI * 2
    strip(c, bx + Math.cos(a0) * 11, bz + Math.sin(a0) * 11, bx + Math.cos(a1) * 11, bz + Math.sin(a1) * 11, 2.5, MAT.soil, '#b98a62', 0.025)
  }
  // bandstand: octagonal plinth, slender columns, a dome with a finial
  const kb = k(c, bx, bz)
  kb.cyl(MAT.stone, '#c9c2b4', 5, 5.3, 0.9, 8, bx, 0.45, bz)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8
    kb.cyl(MAT.paint, '#f2efe6', 0.16, 0.18, 3.6, 8, bx + Math.cos(a) * 4.4, 2.7, bz + Math.sin(a) * 4.4)
  }
  kb.cyl(MAT.paint, '#2f6a4a', 5.4, 5.0, 0.5, 8, bx, 4.75, bz)
  kb.sphere(MAT.metalV, '#3f7a5a', 4.6, bx, 5.0, bz, { dome: true, sy: 0.6, w: 8, h: 4 })
  kb.cyl(MAT.paint, '#d9a54a', 0.08, 0.2, 1.2, 6, bx, 8.2, bz)
  c.cols.push({ t: 'circle', x: bx, z: bz, r: 5.3, mask: MASK.both })
  // a statue at the avenue crossing (a generic figure with a book, on a plinth)
  const sb = k(c, 110, -190)
  sb.box(MAT.stone, '#bdb5a5', 2.6, 0.6, 2.6, 110, 0.3, -190)
  sb.box(MAT.stone, '#a8a090', 1.6, 2.2, 1.6, 110, 1.7, -190)
  sb.cyl(MAT.chrome, '#4a5a52', 0.35, 0.45, 1.8, 8, 110, 3.7, -190)
  sb.sphere(MAT.chrome, '#4a5a52', 0.3, 110, 4.85, -190, { w: 8, h: 6 })
  sb.box(MAT.chrome, '#4a5a52', 0.5, 0.35, 0.1, 110.35, 4.0, -189.6)
  c.cols.push({ t: 'box', x0: 108.6, x1: 111.4, z0: -191.4, z1: -188.6, mask: MASK.both })
  // dense trees, avoiding paths, the bandstand and the library
  const diag: [number, number, number, number][] = [
    [r.x0 + 4, r.z1 - 4, bx, bz],
    [r.x1 - 4, r.z0 + 4, bx, bz],
    [r.x1 - 4, -150, 140, -175],
  ]
  const onPath = (x: number, z: number) =>
    Math.abs(x - 110) < 5 || Math.abs(z + 190) < 4.5 || Math.hypot(x - bx, z - bz) < 15 || !free(c, x, z, 4) || diag.some((d) => segDist(x, z, ...d) < 3.5)
  for (let gx = r.x0 + 5; gx < r.x1 - 3; gx += 8.5)
    for (let gz = r.z0 + 5; gz < r.z1 - 3; gz += 8.5) {
      const x = gx + (c.rand() - 0.5) * 6
      const z = gz + (c.rand() - 0.5) * 6
      if (onPath(x, z) || c.rand() < 0.2) continue
      tree(c, x, z, 0.9 + c.rand() * 0.7, c.rand() < 0.12)
    }
  for (let z = r.z1 - 12; z > r.z0 + 8; z -= 14) {
    benchAt(c, 106.6, z, Math.PI / 2)
    lampAt(c, 113.4, z - 7)
  }
  wallSide(c, 'n', 1.4, 'railing', '#2f3a34', [[108, 112]])
  wallSide(c, 'w', 1.4, 'railing', '#2f3a34', [[-192, -188]])
  wallSide(c, 'e', 1.4, 'railing', '#2f3a34', [[-192, -188]])
  wallSide(c, 's', 1.4, 'railing', '#2f3a34', [[106, 114]])
  gateArch(c, 's', 110, r.z1 - 0.3, 7, 'b:cubbon', 4.8)
}

function stadium(c: L) {
  const r = c.r
  floor(c, r, MAT.pavers, '#cfc6b8', 0, 2.5)
  const cx = 256
  const cz = -191
  const RX = 46
  const RZ = 40
  const FX = 30
  const FZ = 25
  // the field: grass oval, square, pitch, boundary rope (all inside; seen from the air)
  const N = 48
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2
    const a1 = ((i + 1) / N) * Math.PI * 2
    const [x0, z0] = ell(cx, cz, FX, FZ, a0)
    const [x1, z1] = ell(cx, cz, FX, FZ, a1)
    const kb = k(c, (x0 + cx) / 2, (z0 + cz) / 2)
    kb.quad4(MAT.grass, i % 2 ? '#6fa04a' : '#7aad52', [cx, 0.03, cz, cx, 0.03, cz, x1, 0.03, z1, x0, 0.03, z0], [0, 1, 0], 3)
    const [b0x, b0z] = ell(cx, cz, FX - 3, FZ - 3, a0)
    const [b1x, b1z] = ell(cx, cz, FX - 3, FZ - 3, a1)
    kb.cable(MAT.paint, '#ffffff', b0x, 0.1, b0z, b1x, 0.1, b1z, 0, 0.06, 1)
  }
  k(c, cx, cz).box(MAT.soil, '#c9a77a', 3.2, 0.04, 22, cx, 0.05, cz, { uv: 1 })
  // stands: tiers stepping up and out around the field, seat bands in colours, a roof over the west stand
  const seats = ['#1f5fa8', '#f2a51a', '#c8102e', '#2f8a3a']
  for (let i = 0; i < N; i++) {
    const am = ((i + 0.5) / N) * Math.PI * 2
    const ca = Math.cos(am)
    const sa = Math.sin(am)
    const ry = Math.atan2(ca / RX, sa / RZ) // face the centre (outward normal of the ellipse)
    const tiers = 4
    for (let t = 0; t < tiers; t++) {
      const f0 = t / tiers
      const f1 = (t + 1) / tiers
      const rx0 = FX + 1 + (RX - FX - 1) * f0
      const rz0 = FZ + 1 + (RZ - FZ - 1) * f0
      const rx1 = FX + 1 + (RX - FX - 1) * f1
      const rz1 = FZ + 1 + (RZ - FZ - 1) * f1
      const mx = cx + ca * (rx0 + rx1) / 2
      const mz = cz + sa * (rz0 + rz1) / 2
      const depth = Math.hypot(ca * (rx1 - rx0), sa * (rz1 - rz0))
      const arc = (2 * Math.PI * Math.sqrt((((rx0 + rx1) / 2) ** 2 + ((rz0 + rz1) / 2) ** 2) / 2)) / N + 0.25
      const top = 2.2 + t * 3.4
      const kb = k(c, mx, mz)
      kb.box(MAT.concrete, '#bdb7ad', arc, top, depth, mx, top / 2, mz, { ry, uv: 3 })
      kb.box(MAT.paint, seats[(t + (i >> 2)) % seats.length], arc, 0.12, depth * 0.8, mx, top + 0.06, mz, { ry })
    }
    // outer wall with entrance openings
    const [ox, oz] = ell(cx, cz, RX + 0.2, RZ + 0.2, am)
    const kb = k(c, ox, oz)
    const arcO = (2 * Math.PI * Math.sqrt((RX * RX + RZ * RZ) / 2)) / N + 0.3
    kb.box(MAT.concrete, '#d8d2c6', arcO, 16, 0.5, ox, 8, oz, { ry, uv: 3 })
    if (i % 3 === 0) kb.quad(MAT.interior, '#4a4038', 2.6, 3.2, ox + ca * 0.27, 1.6, oz + sa * 0.27, { ry: Math.atan2(ca, sa) })
    kb.box(MAT.paint, '#1f5c3a', arcO, 0.7, 0.55, ox, 15.2, oz, { ry })
    // roof canopy on the western half
    if (ca < -0.2) {
      const [rx, rz] = ell(cx, cz, RX - 6, RZ - 6, am)
      kb.box(MAT.metalV, '#e8e6e0', arcO * 0.9, 0.3, 14, rx, 18.5, rz, { ry, uv: 2 })
      kb.box(MAT.steel, '#9aa2a8', 0.4, 3.0, 0.4, ox - ca * 1.5, 17, oz - sa * 1.5)
    }
  }
  c.cols.push({ t: 'ellipse', x: cx, z: cz, rx: RX + 0.5, rz: RZ + 0.5, mask: MASK.both })
  // floodlight towers
  for (const [fx, fz] of [
    [cx - RX + 2, cz - RZ + 6],
    [cx + RX - 2, cz - RZ + 6],
    [cx - RX + 2, cz + RZ - 6],
    [cx + RX - 2, cz + RZ - 6],
  ]) {
    const kb = k(c, fx, fz)
    for (const [dx, dz] of [
      [-0.8, -0.8],
      [0.8, -0.8],
      [-0.8, 0.8],
      [0.8, 0.8],
    ])
      kb.box(MAT.steel, '#aab2b8', 0.18, 44, 0.18, fx + dx * (1 - 0.0), 22, fz + dz)
    for (let y = 4; y < 44; y += 4) kb.box(MAT.steel, '#aab2b8', 1.8, 0.1, 1.8, fx, y, fz)
    const ry = Math.atan2(cx - fx, cz - fz)
    kb.box(MAT.steel, '#5a6066', 7, 4.2, 0.4, fx, 46, fz, { ry })
    for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) kb.box(MAT.bulb, '#f8fbff', 0.7, 0.7, 0.1, fx + Math.sin(ry) * 0.25 + Math.cos(ry) * (-2.85 + j * 0.95), 44.4 + i * 0.95, fz + Math.cos(ry) * 0.25 - Math.sin(ry) * (-2.85 + j * 0.95), { ry })
    LANDMARK_LIGHTS.push({ x: fx, y: 46, z: fz })
  }
  // main gate facing MG Road
  const gb = k(c, cx, cz + RZ)
  gb.box(MAT.paint, '#1f5c3a', 14, 2.2, 0.8, cx, 9, cz + RZ + 0.6)
  gb.quad(MAT.sign, '#ffffff', 11, 11 / 5.63, cx, 9, cz + RZ + 1.02, { uv: signUV('b:stadium') })
  for (let i = 0; i < 6; i++) if (free(c, cx - 30 + i * 12, r.z1 - 8, 2)) lampAt(c, cx - 30 + i * 12, r.z1 - 8)
  for (let i = 0; i < 14; i++) {
    const x = r.x0 + 4 + i * 7.5
    if (free(c, x, r.z0 + 3, 2)) tree(c, x, r.z0 + 3.5, 0.9)
  }
  wallSide(c, 'n', 2.2, 'plaster', '#d8d2c6')
  wallSide(c, 'w', 1.6, 'grill', '#2f3a34')
  wallSide(c, 'e', 1.6, 'grill', '#2f3a34')
}

function temple(c: L) {
  const r = c.r
  floor(c, r, MAT.stone, '#c9bfae', 0, 2)
  const gx = (r.x0 + r.x1) / 2
  // gopuram over the north gate: stacked, shrinking storeys of sculpted plaster, a barrel top with finials
  const gz = r.z0 + 5
  let w = 13
  let d = 8
  let y = 0
  const kb = k(c, gx, gz)
  kb.box(MAT.stone, '#b5ab9a', w, 5, d, gx, 2.5, gz, { uv: 2 })
  kb.quad(MAT.interior, '#3a2a1e', 3.2, 4.2, gx, 2.1, gz - d / 2 - 0.01, { ry: Math.PI })
  kb.quad(MAT.interior, '#3a2a1e', 3.2, 4.2, gx, 2.1, gz + d / 2 + 0.01)
  y = 5
  const tiers = ['#f0d9a8', '#e9c48f', '#f2dcb4', '#e6bf88', '#f0d6a2', '#e9c896']
  for (let i = 0; i < tiers.length; i++) {
    const h = 2.6
    kb.box(MAT.sculpt, tiers[i], w, h, d, gx, y + h / 2, gz, { uv: 1.5 })
    kb.box(MAT.plaster, '#c8401c', w + 0.4, 0.3, d + 0.4, gx, y + h, gz)
    // little roof-shrines along each storey
    for (let j = 0; j < 5; j++) kb.box(MAT.sculpt, '#f6e2b8', 0.9, 0.9, 0.9, gx - w / 2 + 0.8 + (j * (w - 1.6)) / 4, y + h + 0.6, gz - d / 2 + 0.3, { uv: 1 })
    y += h + 0.3
    w -= 1.4
    d -= 0.8
  }
  kb.cyl(MAT.sculpt, '#f0d6a2', d / 2, d / 2, w, 12, gx, y + 0.6, gz, { rz: Math.PI / 2, uv: 1 })
  for (let j = 0; j < 5; j++) kb.cyl(MAT.chrome, '#d9a54a', 0.12, 0.3, 1.4, 8, gx - w / 2 + 0.5 + (j * (w - 1)) / 4, y + d / 2 + 1.1, gz)
  c.cols.push({ t: 'box', x0: gx - 6.5, x1: gx - 1.8, z0: gz - 4, z1: gz + 4, mask: MASK.both }, { t: 'box', x0: gx + 1.8, x1: gx + 6.5, z0: gz - 4, z1: gz + 4, mask: MASK.both })
  // main shrine with its stepped tower (vimana), a pillared hall in front
  const sz = r.z0 + 28
  const sb = k(c, gx, sz)
  sb.box(MAT.stone, '#bfb39e', 9, 1, 9, gx, 0.5, sz)
  sb.box(MAT.stone, '#c9bca5', 7.5, 5, 7.5, gx, 3.5, sz, { uv: 2 })
  let vw = 7.5
  let vy = 6
  for (let i = 0; i < 4; i++) {
    sb.box(MAT.sculpt, i % 2 ? '#e9cf9e' : '#f2dcb4', vw, 1.6, vw, gx, vy + 0.8, sz, { uv: 1.5 })
    vy += 1.6
    vw -= 1.4
  }
  sb.sphere(MAT.sculpt, '#f0d6a2', 1.6, gx, vy + 0.2, sz, { w: 8, h: 6, sy: 1.1 })
  sb.cyl(MAT.chrome, '#e0b04a', 0.15, 0.4, 1.6, 8, gx, vy + 2.4, sz)
  c.cols.push({ t: 'box', x0: gx - 4.5, x1: gx + 4.5, z0: sz - 4.5, z1: sz + 4.5, mask: MASK.both })
  const mz = sz - 9
  sb.box(MAT.stone, '#bfb39e', 10, 0.6, 8, gx, 0.3, mz)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const px = gx - 4 + i * (8 / 3)
    const pz = mz - 3 + j * 3
    sb.box(MAT.stone, '#b9ad98', 0.5, 3.6, 0.5, px, 2.4, pz)
    c.cols.push({ t: 'circle', x: px, z: pz, r: 0.35, mask: MASK.both })
  }
  sb.box(MAT.stone, '#c9bca5', 10.6, 0.6, 8.6, gx, 4.5, mz)
  sb.box(MAT.plaster, '#c8401c', 10.8, 0.25, 8.8, gx, 4.9, mz)
  // the flag mast and a lamp pillar
  const fz = gz + 7
  sb.box(MAT.stone, '#b5ab9a', 1.6, 0.8, 1.6, gx, 0.4, fz)
  sb.cyl(MAT.chrome, '#d9a54a', 0.18, 0.25, 11, 8, gx, 6.3, fz)
  for (let i = 0; i < 3; i++) sb.box(MAT.chrome, '#d9a54a', 0.9, 0.12, 0.25, gx, 10 + i * 0.4, fz)
  c.cols.push({ t: 'circle', x: gx, z: fz, r: 0.9, mask: MASK.both })
  // peepal tree on a platform and two palms
  k(c, r.x0 + 8, sz).cyl(MAT.stone, '#bfb39e', 2.6, 2.8, 0.7, 12, r.x0 + 8, 0.35, sz)
  tree(c, r.x0 + 8, sz, 1.3)
  for (const [px, pz] of [
    [r.x1 - 5, r.z0 + 6],
    [r.x1 - 6, r.z1 - 8],
  ]) {
    palm(k(c, px, pz), px, pz, 9, c.rand())
    c.cols.push({ t: 'circle', x: px, z: pz, r: 0.3, mask: MASK.both })
  }
  wallSide(c, 'n', 2.4, 'stripes', '', [[gx - 6.5, gx + 6.5]])
  wallSide(c, 's', 2.4, 'stripes', '')
  wallSide(c, 'e', 2.4, 'stripes', '')
  wallSide(c, 'w', 2.4, 'stripes', '')
  k(c, gx + 9, r.z0).quad(MAT.sign, '#ffffff', 4.5, 4.5 / 5.63, gx + 10, 2.0, r.z0 - 0.02, { ry: Math.PI, uv: signUV('b:temple') })
}

function mosque(c: L) {
  const r = c.r
  floor(c, r, MAT.marble, '#e8e4dc', 0, 2)
  const mx = (r.x0 + r.x1) / 2
  const white = '#f2efe8'
  // prayer hall at the back with an arcade facing the courtyard (south)
  const hall: Rect = { x0: r.x0 + 3, x1: r.x1 - 3, z0: r.z0 + 3, z1: r.z0 + 17 }
  block(c, hall, 9, { kind: FK.plain, tint: white, front: 's' })
  const kb = k(c, mx, hall.z1)
  for (let i = 0; i < 5; i++) {
    const x = hall.x0 + 2.6 + i * ((hall.x1 - hall.x0 - 5.2) / 4)
    kb.quad(MAT.interior, '#4a5a52', 2.2, 4.2, x, 2.6, hall.z1 + 0.02)
    kb.sphere(MAT.interior, '#4a5a52', 1.1, x, 4.7, hall.z1 + 0.015, { sz: 0.01, w: 10, h: 6, dome: true })
  }
  kb.box(MAT.paint, '#2f7a5a', hall.x1 - hall.x0 + 0.2, 0.35, 0.2, mx, 8.2, hall.z1 + 0.1)
  // merlons along the parapet
  for (let x = hall.x0 + 0.4; x < hall.x1; x += 1.2) kb.box(MAT.plaster, white, 0.5, 0.6, 0.3, x, 9.3, hall.z1 - 0.15)
  // the domes: a large central one on a drum, two small ones
  const dz = (hall.z0 + hall.z1) / 2
  kb.cyl(MAT.plaster, white, 4.2, 4.2, 2, 16, mx, 10, dz)
  kb.sphere(MAT.plaster, '#e9f2ec', 4.3, mx, 11, dz, { dome: true, sy: 1.15, w: 16, h: 6 })
  kb.cyl(MAT.chrome, '#d9a54a', 0.06, 0.18, 1.8, 6, mx, 16.8, dz)
  kb.sphere(MAT.chrome, '#d9a54a', 0.22, mx, 16.2, dz, { w: 6, h: 4 })
  for (const s of [-1, 1]) {
    kb.cyl(MAT.plaster, white, 1.8, 1.8, 1, 12, mx + s * 7, 9.5, dz)
    kb.sphere(MAT.plaster, '#e9f2ec', 1.9, mx + s * 7, 10, dz, { dome: true, sy: 1.1, w: 12, h: 5 })
  }
  // minarets at the front corners of the hall
  for (const s of [-1, 1]) {
    const x = s < 0 ? hall.x0 + 1.2 : hall.x1 - 1.2
    const z = hall.z1 + 1.2
    const mb = k(c, x, z)
    mb.cyl(MAT.plaster, white, 1.1, 1.3, 2, 8, x, 1, z)
    mb.cyl(MAT.plaster, white, 0.85, 1.0, 20, 8, x, 12, z)
    for (const y of [10, 17]) {
      mb.cyl(MAT.plaster, '#e6e2d8', 1.4, 1.0, 0.5, 8, x, y, z)
      mb.cyl(MAT.paint, '#2f7a5a', 1.42, 1.42, 0.12, 8, x, y + 0.3, z)
    }
    mb.cyl(MAT.plaster, white, 0.75, 0.75, 2.2, 8, x, 23, z)
    mb.sphere(MAT.plaster, '#e9f2ec', 0.85, x, 24, z, { dome: true, sy: 1.4, w: 8, h: 4 })
    mb.cyl(MAT.chrome, '#d9a54a', 0.04, 0.1, 1.2, 6, x, 25.6, z)
    c.cols.push({ t: 'circle', x, z, r: 1.35, mask: MASK.both })
  }
  // ablution pool in the courtyard
  const pz = hall.z1 + 9
  kb.cyl(MAT.marble, '#dcd6cc', 2.6, 2.7, 0.6, 8, mx, 0.3, pz)
  kb.cyl(MAT.water, '#5a9ab0', 2.3, 2.3, 0.05, 8, mx, 0.58, pz)
  kb.cyl(MAT.marble, '#e8e4dc', 0.3, 0.4, 1.2, 8, mx, 1.0, pz)
  c.cols.push({ t: 'circle', x: mx, z: pz, r: 2.7, mask: MASK.both })
  palm(k(c, r.x0 + 3, r.z1 - 4), r.x0 + 3, r.z1 - 4, 8, c.rand())
  palm(k(c, r.x1 - 3, r.z1 - 5), r.x1 - 3, r.z1 - 5, 9, c.rand())
  wallSide(c, 'n', 2.2, 'plaster', '#e8e4dc')
  wallSide(c, 'e', 2.2, 'plaster', '#e8e4dc')
  wallSide(c, 'w', 2.2, 'plaster', '#e8e4dc')
  wallSide(c, 's', 1.6, 'grill', '#2f5a4a', [[mx - 3.5, mx + 3.5]])
  gateArch(c, 's', mx, r.z1 - 0.3, 6, 'b:masjid', 5, '#f2efe8')
}

function church(c: L) {
  const r = c.r
  floor(c, r, MAT.grass, '#93ad62')
  const cx = (r.x0 + r.x1) / 2
  const cream = '#ece3cf'
  // nave with a steep slate roof, side buttresses and pointed windows
  const nave: Rect = { x0: cx - 5.5, x1: cx + 5.5, z0: r.z0 + 12, z1: r.z0 + 28 }
  block(c, nave, 8, { kind: FK.plain, tint: cream, front: 'n', layer: LAYER.plaster })
  const kb = k(c, cx, nave.z0)
  kb.prism(MAT.rooftile, '#4a4f58', 12.4, 6, 16.6, cx, 8, (nave.z0 + nave.z1) / 2, { uv: 2, ends: false })
  kb.prism(MAT.plaster, cream, 11, 5.6, 16, cx, 8, (nave.z0 + nave.z1) / 2, { uv: 2 })
  for (let i = 0; i < 4; i++) {
    const z = nave.z0 + 2.5 + i * 3.8
    for (const s of [-1, 1]) {
      kb.box(MAT.plaster, shade(cream, 0.9), 0.8, 6, 0.8, cx + s * 5.9, 3, z - 1.9)
      kb.quad(MAT.glassLit, i % 2 ? '#7a5ab8' : '#c84a5a', 1.2, 3.2, cx + s * 5.52, 4, z, { ry: s * Math.PI / 2 })
      kb.prism(MAT.glassLit, i % 2 ? '#7a5ab8' : '#c84a5a', 1.2, 0.8, 0.02, cx + s * 5.52, 5.6, z, { ry: s * Math.PI / 2 })
    }
  }
  // front tower with a spire and a cross
  const tz = nave.z0 - 2.5
  kb.box(MAT.plaster, cream, 5.5, 18, 5.5, cx, 9, tz, { uv: 2 })
  c.cols.push({ t: 'box', x0: cx - 2.75, x1: cx + 2.75, z0: tz - 2.75, z1: tz + 2.75, mask: MASK.both })
  kb.box(MAT.plaster, shade(cream, 0.92), 6, 0.5, 6, cx, 18.25, tz)
  kb.cyl(MAT.rooftile, '#4a4f58', 0.05, 4.0, 13, 4, cx, 25, tz, { ry: Math.PI / 4 })
  kb.box(MAT.chrome, '#d9a54a', 0.18, 2.2, 0.18, cx, 32.4, tz)
  kb.box(MAT.chrome, '#d9a54a', 1.2, 0.18, 0.18, cx, 32.8, tz)
  kb.cyl(MAT.paint, '#fff8e8', 0.9, 0.9, 0.1, 16, cx, 14.5, tz - 2.78, { rx: Math.PI / 2 })
  kb.quad(MAT.glassLit, '#c84a5a', 1.6, 2.4, cx, 9.5, tz - 2.77, { ry: Math.PI })
  // the doors
  kb.quad(MAT.wood, '#5a3a24', 2.4, 3.4, cx, 1.7, tz - 2.77, { ry: Math.PI })
  kb.prism(MAT.wood, '#5a3a24', 2.4, 1.0, 0.04, cx, 3.4, tz - 2.77)
  kb.box(MAT.stone, '#bdb5a5', 4, 0.2, 1.6, cx, 0.1, tz - 3.4)
  // path to the gate, palms and trees
  strip(c, cx, r.z0, cx, tz - 3, 3, MAT.pavers, '#cfc6b6')
  for (const [x, z] of [
    [r.x0 + 3, r.z0 + 5],
    [r.x1 - 3, r.z0 + 5],
    [r.x0 + 3, r.z1 - 4],
    [r.x1 - 3, r.z1 - 4],
  ])
    tree(c, x, z, 0.85, false)
  lampAt(c, cx - 2.6, r.z0 + 6)
  lampAt(c, cx + 2.6, r.z0 + 6)
  wallSide(c, 'n', 1.4, 'grill', '#2f3a34', [[cx - 2.5, cx + 2.5]])
  wallSide(c, 'e', 1.8, 'plaster', '#e0d8c6')
  wallSide(c, 'w', 1.8, 'plaster', '#e0d8c6')
  wallSide(c, 's', 1.8, 'plaster', '#e0d8c6')
  gateArch(c, 'n', cx, r.z0 + 0.3, 4.2, 'b:church', 4.2, '#ece3cf')
}

function nanditemple(c: L) {
  const r = c.r
  floor(c, r, MAT.stone, '#bdb3a2', 0, 2)
  const cx = (r.x0 + r.x1) / 2
  // rocky ground with boulders
  for (let i = 0; i < 9; i++) {
    const x = r.x0 + 3 + c.rand() * (r.x1 - r.x0 - 6)
    const z = r.z0 + 16 + c.rand() * (r.z1 - r.z0 - 19)
    if (Math.abs(x - cx) < 11.5) continue
    const s = 1 + c.rand() * 1.6
    k(c, x, z).sphere(MAT.stone, '#8f877c', s, x, 0, z, { sx: 1.4, sy: 0.8, sz: 1.1, dome: true, w: 8, h: 4 })
    c.cols.push({ t: 'circle', x, z, r: s * 1.2, mask: MASK.both })
  }
  // small gopuram at the gate
  const gz = r.z0 + 3.5
  const kb = k(c, cx, gz)
  kb.box(MAT.stone, '#a89e8c', 8, 4.2, 5, cx, 2.1, gz, { uv: 2 })
  kb.quad(MAT.interior, '#3a2a1e', 2.4, 3.4, cx, 1.7, gz - 2.51, { ry: Math.PI })
  let w = 8
  let y = 4.2
  for (let i = 0; i < 3; i++) {
    kb.box(MAT.sculpt, ['#e9cf9e', '#f2dcb4', '#e6c48f'][i], w, 2.2, 4.4 - i * 0.6, cx, y + 1.1, gz, { uv: 1.5 })
    y += 2.4
    w -= 1.6
  }
  kb.cyl(MAT.sculpt, '#f0d6a2', 1.2, 1.2, w, 10, cx, y + 0.6, gz, { rz: Math.PI / 2 })
  c.cols.push({ t: 'box', x0: cx - 4, x1: cx - 1.3, z0: gz - 2.5, z1: gz + 2.5, mask: MASK.both }, { t: 'box', x0: cx + 1.3, x1: cx + 4, z0: gz - 2.5, z1: gz + 2.5, mask: MASK.both })
  // the Nandi mandapa: raised plinth, pillars, a stone roof and the great seated bull inside
  const nz = r.z0 + 17
  const nb = k(c, cx, nz)
  nb.box(MAT.stone, '#b0a692', 14, 1.2, 12, cx, 0.6, nz)
  nb.box(MAT.stone, '#a89e8c', 4, 0.6, 2.4, cx, 0.3, nz - 7.1)
  for (let i = 0; i < 4; i++) for (const sz2 of [-1, 1]) {
    const px = cx - 6 + i * 4
    const pz = nz + sz2 * 5
    nb.box(MAT.stone, '#a39985', 0.7, 4.6, 0.7, px, 3.5, pz)
  }
  for (const sx of [-1, 1]) for (const zz of [-1.7, 1.7]) nb.box(MAT.stone, '#a39985', 0.7, 4.6, 0.7, cx + sx * 6, 3.5, nz + zz)
  nb.box(MAT.stone, '#b8ae9a', 14.6, 0.7, 12.6, cx, 6.15, nz)
  let vw = 9
  let vy = 6.5
  for (let i = 0; i < 3; i++) {
    nb.box(MAT.sculpt, i % 2 ? '#e9cf9e' : '#d8c7a4', vw, 1.4, vw * 0.8, cx, vy + 0.7, nz, { uv: 1.5 })
    vy += 1.4
    vw -= 2.2
  }
  nb.sphere(MAT.sculpt, '#e6d2a8', 1.3, cx, vy + 0.1, nz, { w: 8, h: 5 })
  nb.cyl(MAT.chrome, '#d9a54a', 0.1, 0.3, 1.2, 8, cx, vy + 1.8, nz)
  // the bull: dark oiled granite, folded legs, hump, head toward the gate
  const bz = nz
  const by = 1.2
  const g = '#2b2a2c'
  nb.sphere(MAT.gloss, g, 1.4, cx, by + 1.4, bz + 0.6, { sx: 1.0, sy: 0.95, sz: 1.9, w: 12, h: 8 })
  nb.sphere(MAT.gloss, g, 0.9, cx, by + 2.5, bz - 0.4, { sx: 0.9, sy: 0.8, sz: 0.9, w: 10, h: 6 })
  nb.box(MAT.gloss, g, 0.9, 1.3, 1.3, cx, by + 2.4, bz - 2.0, { rx: 0.5 })
  nb.box(MAT.gloss, g, 0.7, 0.6, 0.8, cx, by + 1.75, bz - 2.7)
  for (const s of [-1, 1]) {
    nb.cyl(MAT.gloss, g, 0.08, 0.16, 0.7, 6, cx + s * 0.4, by + 3.3, bz - 1.9, { rz: -s * 0.5 })
    nb.box(MAT.gloss, g, 0.5, 0.18, 0.3, cx + s * 0.6, by + 2.9, bz - 1.75)
    nb.box(MAT.gloss, g, 0.5, 0.45, 2.4, cx + s * 1.05, by + 0.3, bz + 0.6)
  }
  nb.box(MAT.fabric, '#f2a51a', 1.4, 0.16, 0.5, cx, by + 2.1, bz - 1.55)
  c.cols.push({ t: 'box', x0: cx - 7, x1: cx + 7, z0: nz - 6, z1: nz + 6, mask: MASK.both })
  for (const [x, z] of [
    [r.x0 + 4, r.z0 + 6],
    [r.x1 - 4, r.z0 + 6],
    [r.x0 + 5, r.z1 - 5],
    [r.x1 - 5, r.z1 - 5],
  ])
    tree(c, x, z, 1.1)
  wallSide(c, 'n', 2.2, 'stone', '#a89e8c', [[cx - 1.3, cx + 1.3], [cx - 4, cx + 4]])
  wallSide(c, 'e', 2.2, 'stone', '#a89e8c')
  wallSide(c, 'w', 2.2, 'stone', '#a89e8c')
  wallSide(c, 's', 2.2, 'stone', '#a89e8c')
  k(c, cx + 7, r.z0).quad(MAT.sign, '#ffffff', 4, 4 / 5.63, cx + 7.5, 1.9, r.z0 - 0.02, { ry: Math.PI, uv: signUV('b:nandi') })
}

function garden(c: L) {
  const r = c.r
  const w = WATER[1]
  floorAroundEllipse(c, w, 3, MAT.grass, '#8fb058')
  embankment(c, w, 3, false)
  // flower beds: coloured patches edged with low hedges, laid out in a grid of lawns
  const flowers = ['#e0245e', '#ff8c1a', '#f6d32d', '#d84f9a', '#ffffff', '#7a5ab8', '#ff5d2a']
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      const x = r.x0 + 14 + i * 22
      const z = r.z0 + 32 + j * 22
      if (Math.hypot(x - w.x, z - w.z) < 24 || !free(c, x, z, 6)) continue
      const kb = k(c, x, z)
      const col = flowers[(i * 3 + j) % flowers.length]
      kb.box(MAT.soil, '#6a4a34', 10, 0.12, 4, x, 0.06, z, { uv: 2 })
      for (let f = 0; f < 18; f++) kb.sphere(MAT.paint, f % 4 ? col : shade(col, 0.8), 0.32, x - 4.4 + (f % 9) * 1.1, 0.25, z - 1 + Math.floor(f / 9) * 2, { sy: 0.6, w: 6, h: 3 })
      for (const s of [-1, 1]) kb.box(MAT.hedge, '#4a7a34', 10.6, 0.5, 0.4, x, 0.25, z + s * 2.2, { uv: 1 })
      kb.sphere(MAT.hedge, '#3f6a2e', 0.9, x + 6.2, 0.9, z, { sy: 1.4, w: 8, h: 5 })
      c.cols.push({ t: 'box', x0: x - 5.3, x1: x + 5.3, z0: z - 2.4, z1: z + 2.4, mask: MASK.walk })
    }
  // the rock with its little watch-tower mantapa
  const rx = -292
  const rz = 236
  const kb = k(c, rx, rz)
  kb.sphere(MAT.stone, '#8a8278', 9, rx, -2, rz, { sx: 1.2, sy: 0.55, sz: 1.0, dome: true, w: 12, h: 5 })
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    kb.box(MAT.stone, '#a39985', 0.35, 2.6, 0.35, rx + Math.cos(a) * 1.4, 4.2, rz + Math.sin(a) * 1.4)
  }
  kb.box(MAT.stone, '#b0a692', 3.6, 0.35, 3.6, rx, 5.6, rz)
  kb.cyl(MAT.stone, '#b0a692', 0.2, 1.7, 1.8, 4, rx, 6.7, rz, { ry: Math.PI / 4 })
  c.cols.push({ t: 'ellipse', x: rx, z: rz, rx: 10.5, rz: 8.5, mask: MASK.both })
  // paths
  strip(c, r.x0, (r.z0 + r.z1) / 2, r.x1, (r.z0 + r.z1) / 2, 4, MAT.soil, '#b98a62')
  strip(c, -220, r.z0, -220, r.z1, 4, MAT.soil, '#b98a62')
  // trees all around the edges and in groves
  for (let gx = r.x0 + 4; gx < r.x1 - 3; gx += 9)
    for (let gz = r.z0 + 4; gz < r.z1 - 3; gz += 9) {
      const x = gx + (c.rand() - 0.5) * 5
      const z = gz + (c.rand() - 0.5) * 5
      const edge = Math.min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z)
      if (edge > 14 && c.rand() < 0.75) continue
      if (Math.hypot((x - w.x) / (w.rx + 6), (z - w.z) / (w.rz + 6)) < 1 || Math.hypot(x - rx, z - rz) < 13) continue
      if (Math.abs(z - (r.z0 + r.z1) / 2) < 3.5 || Math.abs(x + 220) < 3.5 || !free(c, x, z, 3)) continue
      tree(c, x, z, 0.9 + c.rand() * 0.8, c.rand() < 0.25)
    }
  for (let i = 0; i < 8; i++) lampAt(c, r.x0 + 8 + i * 13, (r.z0 + r.z1) / 2 + 2.6)
  for (let i = 0; i < 6; i++) benchAt(c, r.x0 + 14 + i * 16, (r.z0 + r.z1) / 2 - 2.8, 0)
  const mid = (r.z0 + r.z1) / 2
  wallSide(c, 'n', 1.6, 'grill', '#2f3a34', [[-223, -217]])
  wallSide(c, 's', 1.6, 'grill', '#2f3a34', [[-223, -217]])
  wallSide(c, 'w', 1.6, 'grill', '#2f3a34', [[mid - 3, mid + 3]])
  wallSide(c, 'e', 1.6, 'grill', '#2f3a34', [[mid - 3, mid + 3]])
  gateArch(c, 'n', -220, r.z0 + 0.3, 5, 'b:lalbagh', 5)
  gateArch(c, 'e', r.x1 - 0.3, mid, 5, 'b:lalbagh', 5)
}

function campus(c: L) {
  const r = c.r
  floor(c, r, MAT.grass, '#8fa860')
  // blocks: a brick academic block, a hostel, the library
  block(c, { x0: 35, x1: 52, z0: 162, z1: 192 }, 13, { kind: FK.oldhouse, tint: '#b8633f', layer: LAYER.brick, floorH: 3.8, front: 'w' })
  block(c, { x0: -30, x1: 2, z0: 196, z1: 210 }, 17, { kind: FK.resi, tint: '#efe6d0', floorH: 3.2, front: 'n' })
  block(c, { x0: 33, x1: 52, z0: 198, z1: 214 }, 10, { kind: FK.office, tint: '#d9cfc0', layer: LAYER.concrete, floorH: 4, front: 'w', gs: GS.lobby, groundH: 4.4 })
  // sports ground: football field inside a running track, a basketball court
  const fr: Rect = { x0: -32, x1: 18, z0: 222, z1: 248 }
  floor(c, fr, MAT.soil, '#b5704a', 0.02, 2)
  floor(c, { x0: fr.x0 + 3, x1: fr.x1 - 3, z0: fr.z0 + 3, z1: fr.z1 - 3 }, MAT.grass, '#6fa04a', 0.03, 3)
  const kb = k(c, (fr.x0 + fr.x1) / 2, (fr.z0 + fr.z1) / 2)
  const fx = (fr.x0 + fr.x1) / 2
  const fz = (fr.z0 + fr.z1) / 2
  kb.box(MAT.paint, '#ffffff', 0.12, 0.02, fr.z1 - fr.z0 - 6, fx, 0.045, fz)
  kb.cable(MAT.paint, '#ffffff', fr.x0 + 3, 0.05, fr.z0 + 3, fr.x1 - 3, 0.05, fr.z0 + 3, 0, 0.06, 1)
  kb.cable(MAT.paint, '#ffffff', fr.x0 + 3, 0.05, fr.z1 - 3, fr.x1 - 3, 0.05, fr.z1 - 3, 0, 0.06, 1)
  for (const s of [-1, 1]) {
    const gx = s < 0 ? fr.x0 + 3.2 : fr.x1 - 3.2
    kb.box(MAT.paint, '#ffffff', 0.12, 2.4, 0.12, gx, 1.2, fz - 3.6)
    kb.box(MAT.paint, '#ffffff', 0.12, 2.4, 0.12, gx, 1.2, fz + 3.6)
    kb.box(MAT.paint, '#ffffff', 0.12, 0.12, 7.3, gx, 2.4, fz)
  }
  const bc: Rect = { x0: 28, x1: 48, z0: 226, z1: 246 }
  floor(c, bc, MAT.concrete, '#9a958c', 0.03, 3)
  for (const s of [-1, 1]) {
    const hz = s < 0 ? bc.z0 + 1.2 : bc.z1 - 1.2
    k(c, 38, hz).box(MAT.steel, '#5a6066', 0.15, 3.0, 0.15, 38, 1.5, hz)
    k(c, 38, hz).box(MAT.paint, '#ffffff', 1.8, 1.1, 0.06, 38, 3.3, hz - s * 0.5)
    c.cols.push({ t: 'circle', x: 38, z: hz, r: 0.2, mask: MASK.both })
  }
  // paths, trees, benches, lamps
  strip(c, 27, r.z0, 27, 218, 5, MAT.pavers, '#cfc6b6')
  strip(c, -30, 218, 52, 218, 4, MAT.pavers, '#cfc6b6')
  for (let z = 160; z < 214; z += 9) {
    tree(c, 22.5, z, 1, c.rand() < 0.3)
    if (z < 192) tree(c, 31.5, z + 4, 0.9)
  }
  for (let x = -28; x < 54; x += 10) if (free(c, x, 252, 1)) tree(c, x, 250.5 - 2, 1)
  for (let i = 0; i < 4; i++) {
    lampAt(c, 29.8, 160 + i * 14)
    benchAt(c, 24.4, 166 + i * 14, Math.PI / 2)
  }
  wallSide(c, 'n', 2.0, 'grill', '#2f3a34', [[24, 30]])
  wallSide(c, 's', 2.2, 'plaster', '#d8cdb8')
  wallSide(c, 'e', 2.2, 'plaster', '#d8cdb8')
  wallSide(c, 'w', 2.2, 'plaster', '#d8cdb8')
  gateArch(c, 'n', 27, r.z0 + 0.3, 5, 'b:vidya', 5.4, '#c9b48e')
}

function metrodepot(c: L) {
  const r = c.r
  floor(c, r, MAT.ballast, '#9a948a', 0, 2.5)
  const tracks = [208, 214, 220, 226, 232, 240]
  for (const tx of tracks) {
    for (let z = r.z0 + 4; z < r.z1 - 4; z += 30) {
      const z1 = Math.min(r.z1 - 4, z + 30)
      const kb = k(c, tx, (z + z1) / 2)
      for (const s of [-0.72, 0.72]) kb.box(MAT.steel, '#8f9499', 0.08, 0.15, z1 - z, tx + s, 0.1, (z + z1) / 2)
      for (let q = z; q < z1; q += 1.2) kb.box(MAT.concrete, '#8a847a', 2.4, 0.08, 0.25, tx, 0.04, q)
    }
  }
  // maintenance shed over three tracks at the back, open at its front
  const shed: Rect = { x0: 203, x1: 235, z0: 196, z1: 246 }
  const kb = k(c, (shed.x0 + shed.x1) / 2, (shed.z0 + shed.z1) / 2)
  for (const s of [-1, 1]) {
    const x = s < 0 ? shed.x0 : shed.x1
    kb.box(MAT.metalV, '#b9c4c9', 0.3, 10, shed.z1 - shed.z0, x, 5, (shed.z0 + shed.z1) / 2, { uv: 2 })
    boxCol(c, x - 0.3, shed.z0, x + 0.3, shed.z1)
  }
  kb.box(MAT.metalV, '#b9c4c9', shed.x1 - shed.x0, 10, 0.3, (shed.x0 + shed.x1) / 2, 5, shed.z1, { uv: 2 })
  boxCol(c, shed.x0, shed.z1 - 0.3, shed.x1, shed.z1 + 0.3)
  kb.prism(MAT.metalV, '#8a9aa3', shed.x1 - shed.x0 + 1, 4, shed.z1 - shed.z0 + 1, (shed.x0 + shed.x1) / 2, 10, (shed.z0 + shed.z1) / 2, { uv: 2, ends: false })
  kb.prism(MAT.metalV, '#b9c4c9', shed.x1 - shed.x0, 3.8, shed.z1 - shed.z0, (shed.x0 + shed.x1) / 2, 10, (shed.z0 + shed.z1) / 2, { uv: 2 })
  kb.box(MAT.paint, '#5b2c8a', shed.x1 - shed.x0, 1.2, 0.2, (shed.x0 + shed.x1) / 2, 9.2, shed.z0)
  for (let i = 0; i < 6; i++) kb.box(MAT.neon, '#f4fbff', 1.6, 0.06, 0.15, (shed.x0 + shed.x1) / 2, 9.4, shed.z0 + 6 + i * 7)
  // parked trains (three cars each), inside and out
  const trainAt = (tx: number, z0: number) => {
    for (let i = 0; i < 3; i++) {
      const z = z0 + i * 15.9 + 7.5
      metroCar(k(c, tx, z), tx, 0.55, z, 15, i === 0 ? 1 : i === 2 ? -1 : 0, Math.PI / 2)
    }
    boxCol(c, tx - 1.5, z0, tx + 1.5, z0 + 3 * 15.9)
  }
  trainAt(214, 197.5)
  trainAt(226, 186)
  trainAt(240, 152)
  // depot office and the gate
  block(c, { x0: 238, x1: 247, z0: 222, z1: 246 }, 7, { kind: FK.office, tint: '#e6e1d6', layer: LAYER.concrete, floorH: 3.4, front: 'w' })
  wallSide(c, 'n', 2.4, 'plaster', '#cfc8bc', [[203, 212]])
  wallSide(c, 's', 2.4, 'plaster', '#cfc8bc')
  wallSide(c, 'e', 2.4, 'plaster', '#cfc8bc')
  wallSide(c, 'w', 2.4, 'plaster', '#cfc8bc')
  k(c, 216, r.z0).quad(MAT.sign, '#ffffff', 4.6, 4.6 / 5.63, 216, 1.7, r.z0 + 0.04, { ry: Math.PI, uv: signUV('b:depot') })
  gateArch(c, 'n', 207.5, r.z0 + 0.3, 8, 'b:depot', 5.6, '#d8d2c6')
}

function busdepot(c: L) {
  const r = c.r
  floor(c, r, MAT.concrete, '#a8a298', 0, 3)
  // open shed on columns
  const shed: Rect = { x0: 268, x1: 306, z0: 168, z1: 196 }
  const kb = k(c, 287, 182)
  kb.box(MAT.metalV, '#9fb3bf', shed.x1 - shed.x0 + 1, 0.3, shed.z1 - shed.z0 + 1, 287, 7.2, 182, { uv: 2 })
  kb.box(MAT.paint, '#1f5c3a', shed.x1 - shed.x0 + 1.2, 0.8, 0.2, 287, 6.9, shed.z0 - 0.5)
  for (let x = shed.x0; x <= shed.x1 + 0.1; x += 9.5)
    for (const z of [shed.z0, shed.z1]) {
      kb.box(MAT.steel, '#6f777d', 0.35, 7, 0.35, x, 3.5, z)
      c.cols.push({ t: 'box', x0: x - 0.25, x1: x + 0.25, z0: z - 0.25, z1: z + 0.25, mask: MASK.both })
    }
  for (let i = 0; i < 5; i++) kb.box(MAT.neon, '#f4fbff', 1.6, 0.06, 0.15, 270 + i * 8.5, 6.9, 182)
  // rows of parked buses
  const cols = ['#2f7a4a', '#c8102e', '#1f5fa8', '#2f7a4a', '#d9a21b', '#2f7a4a']
  let n = 0
  for (const z of [176, 190]) for (let x = 271; x < 305; x += 3.6) {
    if ((n * 7) % 5 === 3) {
      n++
      continue
    }
    cityBus(k(c, x, z), x, z, 0, cols[n % cols.length])
    boxCol(c, x - 1.3, z - 5.6, x + 1.3, z + 5.6)
    n++
  }
  // workshop office near the gate
  block(c, { x0: 296, x1: 308, z0: 148, z1: 158 }, 7, { kind: FK.office, tint: '#e3dccb', floorH: 3.4, front: 'w' })
  wallSide(c, 'n', 2.2, 'plaster', '#cfc8bc', [[274, 284]])
  wallSide(c, 's', 2.2, 'plaster', '#cfc8bc')
  wallSide(c, 'e', 2.2, 'plaster', '#cfc8bc')
  wallSide(c, 'w', 2.2, 'plaster', '#cfc8bc')
  gateArch(c, 'n', 279, r.z0 + 0.3, 10, 'b:busdepot', 5.6, '#d8d2c6')
}

const BUILDERS: Record<Landmark['kind'], (c: L) => void> = {
  lake,
  techpark,
  park,
  stadium,
  temple,
  mosque,
  church,
  nanditemple,
  garden,
  campus,
  metrodepot,
  busdepot,
}

/** Every landmark into the sink; colliders per landmark; trees and lights into the exported lists. */
export function addLandmarks(sink: ChunkSink) {
  LANDMARK_TREES.length = 0
  LANDMARK_LIGHTS.length = 0
  for (const lm of LANDMARKS) {
    const taken = [
      ...PLACE_GEO.filter((p) => p.lot && overlaps(p.lot, lm.rect)).map((p) => p.lot!),
      ...RENTALS.filter((q) => overlaps(q.yard, lm.rect)).map((q) => q.yard),
    ]
    const c: L = { lm, r: lm.rect, sink, cols: [], rand: mulberry32(hashStr('landmark:' + lm.id)), taken }
    BUILDERS[lm.kind](c)
    setGroup(`city:${lm.id}`, c.cols)
  }
}

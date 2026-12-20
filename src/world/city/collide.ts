/**
 * Collision for walking and driving: a uniform spatial hash of axis-aligned boxes, circles and ellipses.
 *
 *   resolveCircle(p, r, MASK.walk)   // pushes p ({x, z}) out of anything it overlaps, returns the push normal or null
 *   setGroup('lots', shapes)         // (re)register a named group; calling again replaces it (remount-safe)
 *
 * Masks: WALK shapes stop people, DRIVE shapes stop vehicles (BOTH stops both).
 * The plan's own solids (building lots, place buildings, the original street block, metro pillars, lake water)
 * are registered here at import time. Renderers add their own detail colliders with setGroup().
 * No allocation per query; safe to call many times per frame.
 */
import {
  JUNCTIONS,
  LOTS,
  METRO,
  PLACE_GEO,
  STREET_BLOCK,
  WATER,
  signalPoles,
  WORLD_BOUNDS,
  type Rect,
} from './plan'

export const MASK = { walk: 1, drive: 2, both: 3 } as const

export type Shape =
  | { t: 'box'; x0: number; z0: number; x1: number; z1: number; mask: number }
  | { t: 'circle'; x: number; z: number; r: number; mask: number }
  | { t: 'ellipse'; x: number; z: number; rx: number; rz: number; mask: number }

interface Entry {
  s: Shape
  group: string
  /** query stamp, so a shape spanning several cells is tested once per query */
  stamp: number
}

const CELL = 16
const cells = new Map<number, Entry[]>()
const groups = new Map<string, Entry[]>()
let stamp = 0

const key = (i: number, j: number) => (i + 1024) * 4096 + (j + 1024)

function bounds(s: Shape): Rect {
  if (s.t === 'box') return s
  if (s.t === 'circle') return { x0: s.x - s.r, x1: s.x + s.r, z0: s.z - s.r, z1: s.z + s.r }
  return { x0: s.x - s.rx, x1: s.x + s.rx, z0: s.z - s.rz, z1: s.z + s.rz }
}

function insert(e: Entry) {
  const b = bounds(e.s)
  for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++)
    for (let j = Math.floor(b.z0 / CELL); j <= Math.floor(b.z1 / CELL); j++) {
      const k = key(i, j)
      let list = cells.get(k)
      if (!list) cells.set(k, (list = []))
      list.push(e)
    }
}

function remove(e: Entry) {
  const b = bounds(e.s)
  for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++)
    for (let j = Math.floor(b.z0 / CELL); j <= Math.floor(b.z1 / CELL); j++) {
      const list = cells.get(key(i, j))
      if (!list) continue
      const at = list.indexOf(e)
      if (at >= 0) list.splice(at, 1)
    }
}

/** Register (or replace) a named group of solids. */
export function setGroup(group: string, shapes: Shape[]) {
  const old = groups.get(group)
  if (old) old.forEach(remove)
  const list = shapes.map((s) => ({ s, group, stamp: -1 }))
  groups.set(group, list)
  list.forEach(insert)
}

export function clearGroup(group: string) {
  setGroup(group, [])
}

const out = { nx: 0, nz: 0 }

/**
 * Push a circle at p out of every solid matching `mask`. Returns the last push normal (unit, pointing away from
 * the solid) or null if nothing was hit. Also clamps to WORLD_BOUNDS.
 */
export function resolveCircle(p: { x: number; z: number }, r: number, mask: number): { nx: number; nz: number } | null {
  let hit = false
  for (let pass = 0; pass < 2; pass++) {
    stamp++
    const i0 = Math.floor((p.x - r) / CELL)
    const i1 = Math.floor((p.x + r) / CELL)
    const j0 = Math.floor((p.z - r) / CELL)
    const j1 = Math.floor((p.z + r) / CELL)
    let moved = false
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const list = cells.get(key(i, j))
        if (!list) continue
        for (const e of list) {
          if (e.stamp === stamp) continue
          e.stamp = stamp
          if (!(e.s.mask & mask)) continue
          if (pushOut(e.s, p, r)) {
            hit = moved = true
          }
        }
      }
    if (!moved) break
  }
  const B = WORLD_BOUNDS
  if (p.x < B.x0 + r) ((p.x = B.x0 + r), (out.nx = 1), (out.nz = 0), (hit = true))
  if (p.x > B.x1 - r) ((p.x = B.x1 - r), (out.nx = -1), (out.nz = 0), (hit = true))
  if (p.z < B.z0 + r) ((p.z = B.z0 + r), (out.nx = 0), (out.nz = 1), (hit = true))
  if (p.z > B.z1 - r) ((p.z = B.z1 - r), (out.nx = 0), (out.nz = -1), (hit = true))
  return hit ? out : null
}

/** True if a circle at (x, z) overlaps any solid matching `mask` (does not move anything). */
export function blocked(x: number, z: number, r: number, mask: number): boolean {
  const q = { x, z }
  const save = { nx: out.nx, nz: out.nz }
  const hit = resolveCircle(q, r, mask) !== null
  out.nx = save.nx
  out.nz = save.nz
  return hit
}

function pushOut(s: Shape, p: { x: number; z: number }, r: number): boolean {
  if (s.t === 'circle') {
    const dx = p.x - s.x
    const dz = p.z - s.z
    const min = s.r + r
    const d2 = dx * dx + dz * dz
    if (d2 >= min * min) return false
    const d = Math.sqrt(d2) || 1e-4
    out.nx = d2 > 0 ? dx / d : 1
    out.nz = d2 > 0 ? dz / d : 0
    p.x = s.x + out.nx * min
    p.z = s.z + out.nz * min
    return true
  }
  if (s.t === 'box') {
    const cx = Math.max(s.x0, Math.min(p.x, s.x1))
    const cz = Math.max(s.z0, Math.min(p.z, s.z1))
    const dx = p.x - cx
    const dz = p.z - cz
    const d2 = dx * dx + dz * dz
    if (d2 > 0) {
      if (d2 >= r * r) return false
      const d = Math.sqrt(d2)
      out.nx = dx / d
      out.nz = dz / d
      p.x = cx + out.nx * r
      p.z = cz + out.nz * r
      return true
    }
    // centre inside the box: leave through the nearest face
    const l = p.x - s.x0
    const rr = s.x1 - p.x
    const t = p.z - s.z0
    const b = s.z1 - p.z
    const m = Math.min(l, rr, t, b)
    if (m === l) ((p.x = s.x0 - r), (out.nx = -1), (out.nz = 0))
    else if (m === rr) ((p.x = s.x1 + r), (out.nx = 1), (out.nz = 0))
    else if (m === t) ((p.z = s.z0 - r), (out.nx = 0), (out.nz = -1))
    else ((p.z = s.z1 + r), (out.nx = 0), (out.nz = 1))
    return true
  }
  // ellipse: scale space so the ellipse (grown by r) is a unit circle
  const ax = s.rx + r
  const az = s.rz + r
  const ux = (p.x - s.x) / ax
  const uz = (p.z - s.z) / az
  const d2 = ux * ux + uz * uz
  if (d2 >= 1) return false
  const d = Math.sqrt(d2) || 1e-4
  p.x = s.x + (ux / d) * ax
  p.z = s.z + (uz / d) * az
  // normal of the ellipse at that point
  const nx = (p.x - s.x) / (ax * ax)
  const nz = (p.z - s.z) / (az * az)
  const n = Math.hypot(nx, nz) || 1
  out.nx = nx / n
  out.nz = nz / n
  return true
}

// ------------------------------------------------------------------ the plan's own solids

setGroup('plan:lots', LOTS.map((l) => ({ t: 'box', x0: l.x0, z0: l.z0, x1: l.x1, z1: l.z1, mask: MASK.both })))
setGroup(
  'plan:places',
  PLACE_GEO.filter((p) => p.lot && p.solid).map((p) => ({ t: 'box', ...p.lot!, mask: MASK.both })),
)
setGroup('plan:street', [{ t: 'box', ...STREET_BLOCK, mask: MASK.both }])
setGroup('plan:metro', METRO.pillars.map((q) => ({ t: 'circle', x: q.x, z: q.z, r: 0.9, mask: MASK.both })))
setGroup('plan:water', WATER.map((w) => ({ t: 'ellipse', x: w.x, z: w.z, rx: w.rx, rz: w.rz, mask: MASK.both })))
// signal poles at the corners of signalled junctions
setGroup(
  'plan:signals',
  JUNCTIONS.filter((j) => j.signal).flatMap((j) => signalPoles(j).map((q) => ({ t: 'circle' as const, x: q.x, z: q.z, r: 0.2, mask: MASK.both }))),
)

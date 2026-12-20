/** Small rectangle helpers for laying out the city (pure, allocation-light, load time only). */
import type { Rect } from './plan'

export function area(r: Rect) {
  return Math.max(0, r.x1 - r.x0) * Math.max(0, r.z1 - r.z0)
}

export function intersect(a: Rect, b: Rect): Rect | null {
  const x0 = Math.max(a.x0, b.x0)
  const x1 = Math.min(a.x1, b.x1)
  const z0 = Math.max(a.z0, b.z0)
  const z1 = Math.min(a.z1, b.z1)
  return x1 > x0 + 1e-6 && z1 > z0 + 1e-6 ? { x0, x1, z0, z1 } : null
}

/** a − b as up to four rectangles. */
export function subtract(a: Rect, b: Rect): Rect[] {
  const i = intersect(a, b)
  if (!i) return [a]
  const out: Rect[] = []
  if (i.z0 > a.z0) out.push({ x0: a.x0, x1: a.x1, z0: a.z0, z1: i.z0 })
  if (i.z1 < a.z1) out.push({ x0: a.x0, x1: a.x1, z0: i.z1, z1: a.z1 })
  if (i.x0 > a.x0) out.push({ x0: a.x0, x1: i.x0, z0: i.z0, z1: i.z1 })
  if (i.x1 < a.x1) out.push({ x0: i.x1, x1: a.x1, z0: i.z0, z1: i.z1 })
  return out.filter((r) => area(r) > 1e-4)
}

/** Every rect in `list` minus every rect in `cut`. */
export function subtractAll(list: Rect[], cut: Rect[]): Rect[] {
  let cur = list
  for (const c of cut) {
    const next: Rect[] = []
    for (const r of cur) {
      if (!intersect(r, c)) next.push(r)
      else next.push(...subtract(r, c))
    }
    cur = next
  }
  return cur
}

/** Split a rect along a grid of cell size `cell` (origin 0). */
export function splitGrid(r: Rect, cell: number): Rect[] {
  const out: Rect[] = []
  const i0 = Math.floor(r.x0 / cell)
  const i1 = Math.floor((r.x1 - 1e-6) / cell)
  const j0 = Math.floor(r.z0 / cell)
  const j1 = Math.floor((r.z1 - 1e-6) / cell)
  for (let i = i0; i <= i1; i++)
    for (let j = j0; j <= j1; j++) {
      const c = intersect(r, { x0: i * cell, x1: (i + 1) * cell, z0: j * cell, z1: (j + 1) * cell })
      if (c) out.push(c)
    }
  return out
}

export function expand(r: Rect, d: number): Rect {
  return { x0: r.x0 - d, x1: r.x1 + d, z0: r.z0 - d, z1: r.z1 + d }
}

export const cx = (r: Rect) => (r.x0 + r.x1) / 2
export const cz = (r: Rect) => (r.z0 + r.z1) / 2

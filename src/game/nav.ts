/**
 * Navigation: the waypoint (set from the map or by a quest) and a GPS route to it along the road network.
 *
 *   useNav.getState().setWaypoint({ x, z, label })
 *   routeTo(fromX, fromZ, toX, toZ)   // polyline along roads (junction to junction), cheap enough to call ~1/s
 */
import { create } from 'zustand'
import { JUNCTION_BY_ID, ROAD_BY_ID, SEGMENTS, type Segment } from '../world/city/plan'

export interface Waypoint {
  x: number
  z: number
  label: string
  /** a PLACES id, when the waypoint is a place */
  place?: string
}

interface NavState {
  waypoint: Waypoint | null
  route: { x: number; z: number }[]
  /** metres along the route to the waypoint */
  distance: number
  setWaypoint: (w: Waypoint | null) => void
  setRoute: (route: { x: number; z: number }[], distance: number) => void
  /** full-screen map open */
  mapOpen: boolean
  setMapOpen: (v: boolean) => void
}

export const useNav = create<NavState>((set) => ({
  waypoint: null,
  route: [],
  distance: 0,
  setWaypoint: (waypoint) => set({ waypoint, route: [], distance: 0 }),
  setRoute: (route, distance) => set({ route, distance }),
  mapOpen: false,
  setMapOpen: (mapOpen) => set({ mapOpen }),
}))

// ------------------------------------------------------------------ road graph

interface Edge {
  to: string
  len: number
}
const graph = new Map<string, Edge[]>()
for (const s of SEGMENTS) {
  const len = Math.abs(s.to - s.from)
  if (!graph.has(s.a)) graph.set(s.a, [])
  if (!graph.has(s.b)) graph.set(s.b, [])
  graph.get(s.a)!.push({ to: s.b, len })
  graph.get(s.b)!.push({ to: s.a, len })
}

/** Closest point on a segment's centreline to (x, z), with the distance and position along the road. */
function project(s: Segment, x: number, z: number) {
  const r = ROAD_BY_ID[s.road]
  const along = Math.max(s.from, Math.min(s.to, r.axis === 'x' ? x : z))
  const px = r.axis === 'x' ? along : r.c
  const pz = r.axis === 'x' ? r.c : along
  return { px, pz, along, d: Math.hypot(x - px, z - pz) }
}

function nearestSegment(x: number, z: number) {
  let best = SEGMENTS[0]
  let bp = project(best, x, z)
  for (const s of SEGMENTS) {
    const p = project(s, x, z)
    if (p.d < bp.d) {
      best = s
      bp = p
    }
  }
  return { seg: best, ...bp }
}

const pos = (id: string) => {
  const j = JUNCTION_BY_ID[id]
  return { x: j.x, z: j.z }
}

/** Shortest road route between two points (Dijkstra over ~70 junctions). */
export function routeTo(fx: number, fz: number, tx: number, tz: number): { points: { x: number; z: number }[]; distance: number } {
  const A = nearestSegment(fx, fz)
  const B = nearestSegment(tx, tz)
  const direct = Math.hypot(tx - fx, tz - fz)
  // same segment, or very close: straight line along the road
  if (A.seg.id === B.seg.id || direct < 25) {
    return { points: [{ x: fx, z: fz }, { x: A.px, z: A.pz }, { x: B.px, z: B.pz }, { x: tx, z: tz }], distance: direct }
  }
  const dist = new Map<string, number>()
  const prev = new Map<string, string | null>()
  const open = new Set<string>()
  const startCost = (j: string) => Math.abs((A.seg.a === j ? A.seg.from : A.seg.to) - A.along)
  for (const j of [A.seg.a, A.seg.b]) {
    dist.set(j, startCost(j))
    prev.set(j, null)
    open.add(j)
  }
  const endCost = (j: string) => Math.abs((B.seg.a === j ? B.seg.from : B.seg.to) - B.along)
  let best: string | null = null
  let bestTotal = Infinity
  while (open.size) {
    let u: string | null = null
    let ud = Infinity
    for (const j of open) {
      const d = dist.get(j)!
      if (d < ud) {
        ud = d
        u = j
      }
    }
    if (!u || ud >= bestTotal) break
    open.delete(u)
    if (u === B.seg.a || u === B.seg.b) {
      const total = ud + endCost(u)
      if (total < bestTotal) {
        bestTotal = total
        best = u
      }
    }
    for (const e of graph.get(u) ?? []) {
      const nd = ud + e.len
      if (nd < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, nd)
        prev.set(e.to, u)
        open.add(e.to)
      }
    }
  }
  if (!best) return { points: [{ x: fx, z: fz }, { x: tx, z: tz }], distance: direct }
  const chain: string[] = []
  for (let j: string | null = best; j; j = prev.get(j) ?? null) chain.unshift(j)
  const points = [{ x: fx, z: fz }, { x: A.px, z: A.pz }, ...chain.map(pos), { x: B.px, z: B.pz }, { x: tx, z: tz }]
  return { points, distance: bestTotal + A.d + B.d }
}

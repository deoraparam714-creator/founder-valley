/**
 * Street life, laid out once for the whole city (deterministic): lamps, trees, bus shelters, hoardings, vendor
 * carts, parked two-wheelers and autos, stray cows, transformers and the overhead cable tangle.
 * The layout is data; colliders are registered for all of it at load (`city:life`), geometry is built per near
 * chunk (addLifeChunk) and tree canopies are instanced (trees.tsx).
 */
import { hashStr, mulberry32 } from '../../game/rng'
import { Batch } from './batch'
import { MAT } from './cityMats'
import { MASK, setGroup, type Shape } from './collide'
import { CROSSINGS, MEDIANS } from './ground'
import { autoRickshaw, bench, busShelter, cart, cow, hoarding, lamp, transformer, treeTrunk, twoWheeler, type CartKind } from './models'
import {
  JUNCTION_BY_ID,
  JUNCTIONS,
  METRO,
  PLACE_GEO,
  RENTALS,
  ROADS,
  SEGMENTS,
  districtAt,
  signalPoles,
  type Rect,
  type Road,
  type Style,
} from './plan'
import { HOARDINGS } from './signs'
import type { Shell } from './buildings'

export interface Item {
  kind: 'lamp' | 'tree' | 'shelter' | 'hoarding' | 'cart' | 'bike' | 'auto' | 'cow' | 'bench' | 'transformer'
  x: number
  z: number
  ry: number
  /** kind-specific: lamp reach / tree scale / hoarding width … */
  a: number
  /** kind-specific: lamp twin / tree gulmohar / hoarding key / cart kind … */
  b: string
  seed: number
}

export interface Cable {
  ax: number
  ay: number
  az: number
  bx: number
  by: number
  bz: number
  sag: number
}

export interface LampLight {
  x: number
  y: number
  z: number
}

const GREEN: Partial<Record<Style, number>> = { residential: 0.9, apartments: 0.8, oldres: 0.8, campus: 1, park: 1, garden: 1, lake: 1, techpark: 0.9, stadium: 0.8, hospital: 0.8, startup: 0.6, cbd: 0.5, shopping: 0.4, food: 0.4, market: 0.25, bazaar: 0.2, industrial: 0.3, depot: 0.3, outskirts: 0.8 }

/** The original street draws its own furniture on the north side of 80 Feet Road near the origin. */
function originalStreet(r: Road, lo: boolean, along: number) {
  return r.id === 'eighty' && lo && along > -62 && along < 62
}

function walkPt(r: Road, along: number, lo: boolean, d: number) {
  const across = lo ? r.c - r.w / 2 - d : r.c + r.w / 2 + d
  return r.axis === 'x' ? { x: along, z: across } : { x: across, z: along }
}
/** Heading that faces the road from a sidewalk (model +z toward the road). */
function faceRoad(r: Road, lo: boolean) {
  return r.axis === 'x' ? (lo ? 0 : Math.PI) : lo ? Math.PI / 2 : -Math.PI / 2
}

interface Layout {
  items: Item[]
  cables: Cable[]
  lights: LampLight[]
  colliders: Shape[]
}

let CACHE: Layout | null = null

export function lifeLayout(shells: Shell[]): Layout {
  if (CACHE) return CACHE
  const items: Item[] = []
  const cables: Cable[] = []
  const lights: LampLight[] = []
  const col: Shape[] = []
  const rand = mulberry32(hashStr('city-life-v1'))
  // occupancy (circles) so things don't pile onto each other
  const occ: { x: number; z: number; r: number }[] = []
  const doors = PLACE_GEO.map((p) => ({ x: p.x, z: p.z }))
  const poles = JUNCTIONS.filter((j) => j.signal).flatMap((j) => signalPoles(j))
  const free = (x: number, z: number, r: number) => {
    for (const o of occ) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r) ** 2) return false
    for (const d of doors) if ((d.x - x) ** 2 + (d.z - z) ** 2 < (r + 2.6) ** 2) return false
    for (const p of poles) if ((p.x - x) ** 2 + (p.z - z) ** 2 < (r + 1.2) ** 2) return false
    return true
  }
  const crossAt = (r: Road, along: number, pad: number) => CROSSINGS.some((c) => c.road === r.id && Math.abs(c.at - along) < 1.5 + pad)
  const placeLots = PLACE_GEO.filter((p) => p.lot).map((p) => p.lot!)

  for (const s of SEGMENTS) {
    const r = ROADS.find((q) => q.id === s.road)!
    const ja = JUNCTION_BY_ID[s.a]
    const jb = JUNCTION_BY_ID[s.b]
    const start = s.from + (r.axis === 'x' ? ja.hx : ja.hz) + 5
    const end = s.to - (r.axis === 'x' ? jb.hx : jb.hz) - 5
    if (end - start < 4) continue
    for (const lo of [true, false]) {
      const walk = lo ? r.walk[0] : r.walk[1]
      const ry = faceRoad(r, lo)
      // ---- lamps: both sides on majors (staggered), one side on minors
      const spacing = r.major ? 27 : 33
      const lampSide = r.major || (hashStr(s.id) % 2 === 0) === lo
      const lampsHere: { along: number; x: number; z: number }[] = []
      if (lampSide) {
        for (let a = start + (lo ? 2 : spacing / 2); a <= end; a += spacing) {
          if (originalStreet(r, lo, a) || crossAt(r, a, 2)) continue
          const p = walkPt(r, a, lo, 0.45)
          if (!free(p.x, p.z, 0.5)) continue
          occ.push({ x: p.x, z: p.z, r: 0.6 })
          const reach = r.major ? 2.0 : 1.4
          items.push({ kind: 'lamp', x: p.x, z: p.z, ry, a: reach, b: '', seed: rand() })
          const h = walkPt(r, a, lo, 0.45 - reach)
          lights.push({ x: h.x, y: 6.4, z: h.z })
          lampsHere.push({ along: a, x: p.x, z: p.z })
        }
      }
      // ---- overhead cables between the lamp poles (and drops to the buildings) on older streets
      const st = districtAt(walkPt(r, (start + end) / 2, lo, walk + 4).x, walkPt(r, (start + end) / 2, lo, walk + 4).z).style
      const tangled = !['cbd', 'techpark', 'park', 'lake', 'garden', 'stadium', 'campus'].includes(st)
      if (tangled)
        for (let i = 0; i + 1 < lampsHere.length; i++) {
          const A = lampsHere[i]
          const B = lampsHere[i + 1]
          const n = 2 + Math.floor(rand() * 4)
          for (let c = 0; c < n; c++) {
            const span = Math.hypot(B.x - A.x, B.z - A.z)
            cables.push({ ax: A.x, ay: 5.2 + rand() * 1.0, az: A.z, bx: B.x, by: 5.2 + rand() * 1.0, bz: B.z, sag: 0.3 + span * (0.025 + rand() * 0.03) })
          }
          if (rand() < 0.7) {
            const t = 0.3 + rand() * 0.4
            const fa = A.along + (B.along - A.along) * t
            const f = walkPt(r, fa, lo, walk + 0.05)
            cables.push({ ax: A.x, ay: 5.6, az: A.z, bx: f.x, by: 5.5 + rand() * 3, bz: f.z, sag: 0.4 })
          }
        }
      // ---- trees in pits near the kerb
      const g = GREEN[st] ?? 0.5
      if (walk >= 3 && g > 0.15) {
        const tsp = 13 + (1 - g) * 22
        for (let a = start + rand() * tsp; a <= end; a += tsp * (0.8 + rand() * 0.5)) {
          if (originalStreet(r, lo, a) || crossAt(r, a, 3)) continue
          const p = walkPt(r, a, lo, 1.15)
          if (!free(p.x, p.z, 1.4)) continue
          occ.push({ x: p.x, z: p.z, r: 1.3 })
          const sc = 0.8 + rand() * 0.45
          items.push({ kind: 'tree', x: p.x, z: p.z, ry: 0, a: sc, b: rand() < 0.22 ? 'g' : walk >= 4 ? 'guard' : '', seed: rand() })
          col.push({ t: 'circle', x: p.x, z: p.z, r: walk >= 4 ? 0.8 : 0.4, mask: MASK.walk })
        }
      }
      // ---- bus shelters on the majors
      if (r.major && end - start > 50 && !originalStreet(r, lo, start + (end - start) * 0.35) && rand() < 0.75) {
        const a = start + (end - start) * (lo ? 0.35 : 0.65)
        const p = walkPt(r, a, lo, walk - 1.0)
        if (!crossAt(r, a, 4) && free(p.x, p.z, 2.8)) {
          occ.push({ x: p.x, z: p.z, r: 3 })
          items.push({ kind: 'shelter', x: p.x, z: p.z, ry, a: 0, b: '', seed: rand() })
          const q0 = walkPt(r, a - 2.4, lo, walk - 0.3)
          const q1 = walkPt(r, a + 3.3, lo, walk - 1.75)
          col.push({ t: 'box', x0: Math.min(q0.x, q1.x), x1: Math.max(q0.x, q1.x), z0: Math.min(q0.z, q1.z), z1: Math.max(q0.z, q1.z), mask: MASK.both })
        }
      }
      // ---- parked two-wheelers on the pavement edge in front of shops, vendor carts, benches
      const busy = ['market', 'bazaar', 'food', 'shopping', 'startup', 'oldres', 'residential', 'hospital', 'cbd'].includes(st)
      if (busy && walk >= 3)
        for (let a = start + 4 + rand() * 20; a <= end - 4; a += 16 + rand() * 30) {
          if (originalStreet(r, lo, a) || crossAt(r, a, 3)) continue
          const roll = rand()
          if (roll < 0.62) {
            const n = 2 + Math.floor(rand() * 5)
            const len = n * 0.85
            const p = walkPt(r, a + len / 2, lo, 0.85)
            if (!free(p.x, p.z, len / 2 + 0.3)) continue
            occ.push({ x: p.x, z: p.z, r: len / 2 + 0.4 })
            for (let i = 0; i < n; i++) {
              const q = walkPt(r, a + i * 0.85, lo, 0.85)
              items.push({ kind: 'bike', x: q.x, z: q.z, ry: ry + Math.PI + (r.axis === 'x' ? 1 : -1) * 0.5 + (rand() - 0.5) * 0.25, a: 0, b: '', seed: rand() })
            }
            const q0 = walkPt(r, a - 0.5, lo, 0.2)
            const q1 = walkPt(r, a + len, lo, 1.5)
            col.push({ t: 'box', x0: Math.min(q0.x, q1.x), x1: Math.max(q0.x, q1.x), z0: Math.min(q0.z, q1.z), z1: Math.max(q0.z, q1.z), mask: MASK.walk })
          } else if (roll < 0.8 && (st === 'market' || st === 'bazaar' || st === 'food' || st === 'shopping' || st === 'residential')) {
            const p = walkPt(r, a, lo, 1.1)
            if (!free(p.x, p.z, 1.6)) continue
            occ.push({ x: p.x, z: p.z, r: 1.7 })
            const kinds: CartKind[] = st === 'food' ? ['chai', 'corn', 'chai'] : st === 'residential' ? ['fruit', 'chai'] : ['fruit', 'flower', 'chai', 'fruit']
            const k = kinds[Math.floor(rand() * kinds.length)]
            const cry = ry + Math.PI
            items.push({ kind: 'cart', x: p.x, z: p.z, ry: cry, a: 0, b: k, seed: rand() })
            const q0 = walkPt(r, a - 1.05, lo, 0.55)
            const q1 = walkPt(r, a + 1.05, lo, 1.65)
            col.push({ t: 'box', x0: Math.min(q0.x, q1.x), x1: Math.max(q0.x, q1.x), z0: Math.min(q0.z, q1.z), z1: Math.max(q0.z, q1.z), mask: MASK.walk })
          } else if (roll < 0.9) {
            const p = walkPt(r, a, lo, walk - 0.5)
            if (!free(p.x, p.z, 1.2)) continue
            occ.push({ x: p.x, z: p.z, r: 1.2 })
            items.push({ kind: 'bench', x: p.x, z: p.z, ry, a: 0, b: '', seed: rand() })
            col.push({ t: 'circle', x: p.x, z: p.z, r: 0.85, mask: MASK.walk })
          } else if (tangled) {
            const p = walkPt(r, a, lo, 0.55)
            if (!free(p.x, p.z, 1.3)) continue
            occ.push({ x: p.x, z: p.z, r: 1.3 })
            const tr = r.axis === 'x' ? 0 : Math.PI / 2
            items.push({ kind: 'transformer', x: p.x, z: p.z, ry: tr, a: 0, b: '', seed: rand() })
            const q0 = walkPt(r, a - 1.1, lo, 0.25)
            const q1 = walkPt(r, a + 1.1, lo, 0.95)
            col.push({ t: 'box', x0: Math.min(q0.x, q1.x), x1: Math.max(q0.x, q1.x), z0: Math.min(q0.z, q1.z), z1: Math.max(q0.z, q1.z), mask: MASK.walk })
          }
        }
    }
  }

  // ---- twin lamps and shrubs down the medians (MG Road's median carries the metro instead)
  for (const m of MEDIANS) {
    if (m.road === 'mg') continue
    for (let a = m.from + 6; a < m.to - 3; a += 30) {
      const x = m.axis === 'x' ? a : m.c
      const z = m.axis === 'x' ? m.c : a
      items.push({ kind: 'lamp', x, z, ry: m.axis === 'x' ? 0 : Math.PI / 2, a: m.w / 2 + 2.2, b: 'twin', seed: rand() })
      const d = m.w / 2 + 2.2
      lights.push(m.axis === 'x' ? { x, y: 6.4, z: z - d } : { x: x - d, y: 6.4, z }, m.axis === 'x' ? { x, y: 6.4, z: z + d } : { x: x + d, y: 6.4, z })
    }
  }

  // ---- auto stands in the 80 Feet Road parking strip, away from the original street
  for (const ax of [-250, -205, -112, 95, 150, 236]) {
    const n = 3 + Math.floor(rand() * 2)
    for (let i = 0; i < n; i++) items.push({ kind: 'auto', x: ax + i * 2.6, z: 2.5, ry: Math.PI / 2, a: 0, b: '', seed: rand() })
    col.push({ t: 'box', x0: ax - 1.3, x1: ax + (n - 1) * 2.6 + 1.3, z0: 1.6, z1: 3.4, mask: MASK.both })
  }
  // two-wheelers in the parking strip
  for (let x = -315; x < 315; x += 9 + rand() * 16) {
    if (x > -64 && x < 64) continue
    if ([-250, -205, -112, 95, 150, 236].some((a) => x > a - 3 && x < a + 13)) continue
    if (JUNCTIONS.some((j) => j.ew === 'eighty' && Math.abs(j.x - x) < j.hx + 9)) continue
    if (CROSSINGS.some((c) => c.road === 'eighty' && Math.abs(c.at - x) < 5)) continue
    const n = 2 + Math.floor(rand() * 4)
    for (let i = 0; i < n; i++) items.push({ kind: 'bike', x: x + i * 0.85, z: 2.2, ry: Math.PI * 0.62, a: 0, b: '', seed: rand() })
    col.push({ t: 'box', x0: x - 0.6, x1: x + n * 0.85, z0: 1.6, z1: 3.1, mask: MASK.both })
    x += n * 0.85
  }

  // ---- stray cows near the markets
  for (const [x, z, lying] of [
    [-279, -61.5, 1],
    [-244, -54.5, 0],
    [-146, 16.6, 1],
    [-118, 11.2, 0],
    [-170, 16.2, 1],
  ] as [number, number, number][]) {
    items.push({ kind: 'cow', x, z, ry: rand() * 6.28, a: 0, b: lying ? 'lie' : '', seed: rand() })
    col.push({ t: 'circle', x, z, r: 1.0, mask: MASK.both })
  }

  // ---- hoardings on poles at the corners of the big junctions (inside the blocks, where there is room)
  const blocked = (rr: Rect) =>
    shells.some((s) => s.x0 < rr.x1 && s.x1 > rr.x0 && s.z0 < rr.z1 && s.z1 > rr.z0) || placeLots.some((p) => p.x0 < rr.x1 && p.x1 > rr.x0 && p.z0 < rr.z1 && p.z1 > rr.z0)
  let hk = 0
  for (const j of JUNCTIONS) {
    if (!j.signal) continue
    const ew = ROADS.find((r) => r.id === j.ew)!
    const ns = ROADS.find((r) => r.id === j.ns)!
    for (const [sx, sz] of [
      [-1, -1],
      [1, 1],
    ] as const) {
      const ox = j.x + sx * (ns.w / 2 + (sx < 0 ? ns.walk[0] : ns.walk[1]) + 6)
      const oz = j.z + sz * (ew.w / 2 + (sz < 0 ? ew.walk[0] : ew.walk[1]) + 2.5)
      const rr = { x0: ox - 6, x1: ox + 6, z0: oz - 1.5, z1: oz + 1.5 }
      if (blocked(rr) || hashStr(j.id + sx) % 3 === 0) continue
      const key = HOARDINGS[hk++ % HOARDINGS.length].key
      items.push({ kind: 'hoarding', x: ox, z: oz, ry: sz < 0 ? 0 : Math.PI, a: 10, b: key, seed: rand() })
      col.push({ t: 'circle', x: ox - 3, z: oz, r: 0.3, mask: MASK.both }, { t: 'circle', x: ox + 3, z: oz, r: 0.3, mask: MASK.both })
    }
  }

  // ---- trees in yards and empty plots
  const tryTree = (x: number, z: number, sc: number) => {
    const rr = { x0: x - 2, x1: x + 2, z0: z - 2, z1: z + 2 }
    if (blocked(rr)) return
    for (const r of ROADS) {
      const c = r.axis === 'x' ? { x0: r.from, x1: r.to, z0: r.c - r.w / 2 - r.walk[0], z1: r.c + r.w / 2 + r.walk[1] } : { z0: r.from, z1: r.to, x0: r.c - r.w / 2 - r.walk[0], x1: r.c + r.w / 2 + r.walk[1] }
      if (c.x0 < rr.x1 && c.x1 > rr.x0 && c.z0 < rr.z1 && c.z1 > rr.z0) return
    }
    if (RENTALS.some((y) => y.yard.x0 < rr.x1 && y.yard.x1 > rr.x0 && y.yard.z0 < rr.z1 && y.yard.z1 > rr.z0)) return
    if (Math.abs(z - METRO.z) < 10) return
    items.push({ kind: 'tree', x, z, ry: 0, a: sc, b: rand() < 0.2 ? 'g' : '', seed: rand() })
    col.push({ t: 'circle', x, z, r: 0.45, mask: MASK.both })
  }
  for (let x = -340; x < 340; x += 17)
    for (let z = -270; z < 286; z += 17) {
      const d = districtAt(x, z)
      const g = GREEN[d.style] ?? 0.4
      if (['lake', 'park', 'garden', 'campus', 'techpark', 'stadium'].includes(d.style)) continue
      if (rand() < g * 0.5) tryTree(x + rand() * 12, z + rand() * 12, 0.85 + rand() * 0.5)
    }

  setGroup('city:life', col)
  CACHE = { items, cables, lights, colliders: col }
  return CACHE
}

/** Geometry of the street-life items in one chunk. */
export function addLife(b: Batch, items: Item[], cables: Cable[]) {
  for (const it of items) {
    switch (it.kind) {
      case 'lamp':
        lamp(b, it.x, it.z, it.ry, it.a, it.b === 'twin')
        break
      case 'tree':
        treeTrunk(b, it.x, it.z, it.a, it.b === 'guard', it.seed)
        break
      case 'shelter':
        busShelter(b, it.x, it.z, it.ry)
        break
      case 'hoarding':
        hoarding(b, it.x, it.z, it.ry, it.b, it.a, 9)
        break
      case 'cart':
        cart(b, it.x, it.z, it.ry, it.b as CartKind, it.seed)
        break
      case 'bike':
        twoWheeler(b, it.x, it.z, it.ry, it.seed)
        break
      case 'auto':
        autoRickshaw(b, it.x, it.z, it.ry)
        break
      case 'cow':
        cow(b, it.x, it.z, it.ry, it.seed, it.b === 'lie')
        break
      case 'bench':
        bench(b, it.x, it.z, it.ry)
        break
      case 'transformer':
        transformer(b, it.x, it.z, it.ry)
        break
    }
  }
  for (const c of cables) b.cable(MAT.rubber, '#141414', c.ax, c.ay, c.az, c.bx, c.by, c.bz, c.sag, 0.016, 8)
}

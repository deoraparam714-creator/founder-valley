/**
 * THE CITY PLAN — one deterministic description of the whole map that every system reads:
 * renderer (roads, buildings, landmarks), traffic (lanes, junctions, signals), driving and walking
 * (colliders), the minimap, places and quests.
 *
 * Pure TypeScript: no three.js, no React, no DOM. Same output on every machine and every load.
 *
 * Coordinates (metres): x east (+), z SOUTH (+), y up. heading 0 faces +z, heading π/2 faces +x
 * (forward = (sin h, 0, cos h)), the same convention as playerState.player.heading.
 * India drives on the LEFT: eastbound traffic keeps to the north (-z) side of an east-west road,
 * southbound traffic keeps to the east (+x) side of a north-south road.
 *
 * The original street (80 Feet Road, Koramangala: home, Kaapi Katte, Jugaad Labs, Kaveri Ridge) sits at
 * the origin exactly as before: building fronts at z = -5, kerb at z ≈ 1.4, carriageway z 1.5..10.5.
 */
import { hashStr, mulberry32 } from '../../game/rng'
import { PLACE_BY_ID } from '../../game/places'

// ------------------------------------------------------------------ types

export type Axis = 'x' | 'z'
/** compass side: n = -z, s = +z, w = -x, e = +x */
export type Side = 'n' | 's' | 'e' | 'w'

export interface Rect {
  x0: number
  z0: number
  x1: number
  z1: number
}

export interface Lane {
  /** offset of the lane centre from the road centreline, perpendicular (+z for 'x' roads, +x for 'z' roads) */
  off: number
  /** travel direction along the road's axis */
  dir: 1 | -1
}

export interface Road {
  id: string
  name: string
  /** 'x': runs east-west at z = c.  'z': runs north-south at x = c. */
  axis: Axis
  c: number
  /** extent along its axis (from < to); both ends sit on junction centres */
  from: number
  to: number
  /** carriageway width, kerb to kerb */
  w: number
  /** central median width (0 = painted centre line) */
  median: number
  /** sidewalk widths: [north | west side, south | east side] */
  walk: [number, number]
  lanes: Lane[]
  major: boolean
  /** a parking strip along one kerb: offsets (from c) of its inner and outer edge */
  parking?: [number, number]
}

export interface Junction {
  id: string
  x: number
  z: number
  /** the east-west and north-south roads that meet here */
  ew: string
  ns: string
  /** half sizes of the carriageway crossing box */
  hx: number
  hz: number
  arms: { n: boolean; s: boolean; e: boolean; w: boolean }
  signal: boolean
}

export interface Segment {
  id: string
  road: string
  /** junction ids at the `from` and `to` ends */
  a: string
  b: string
  /** extent along the road axis between the two junction centres */
  from: number
  to: number
}

export type Style =
  | 'lake'
  | 'residential'
  | 'techpark'
  | 'park'
  | 'stadium'
  | 'market'
  | 'oldres'
  | 'startup'
  | 'cbd'
  | 'hospital'
  | 'industrial'
  | 'bazaar'
  | 'food'
  | 'shopping'
  | 'apartments'
  | 'garden'
  | 'campus'
  | 'depot'
  | 'outskirts'

export interface District {
  id: string
  name: string
  style: Style
  rect: Rect
  /** map tint */
  color: string
}

export type LotUse = 'house' | 'shophouse' | 'apartment' | 'office' | 'tower' | 'warehouse'

export interface Lot extends Rect {
  id: number
  /** the side of the lot facing its road (where the shopfront / door is) */
  face: Side
  use: LotUse
  floors: number
  /** total height in metres */
  h: number
  district: string
  style: Style
  /** 0..1, stable per lot: use it to pick colours, signs, details */
  seed: number
  road: string
}

export interface PlaceGeo {
  id: string
  /** door trigger point, on the sidewalk in front of the entrance */
  x: number
  z: number
  /** the side the entrance faces (toward the road) */
  face: Side
  /** heading a person has when walking IN (facing the building) */
  inHeading: number
  /** building footprint (null: drawn by existing street code) */
  lot: Rect | null
  /** false: open forecourt / yard (petrol pump, bus stand); the renderer adds small colliders itself */
  solid: boolean
}

export type DriveKind = 'scooter' | 'bike' | 'auto' | 'hatch' | 'suv' | 'luxury' | 'truck' | 'bus'

export interface ParkingSpot {
  id: string
  kind: DriveKind
  x: number
  z: number
  heading: number
}

export interface RentalStand {
  id: string
  name: string
  yard: Rect
  /** where the kiosk stands (at the back of the yard) */
  kiosk: { x: number; z: number; face: Side }
  spots: ParkingSpot[]
}

export interface Landmark {
  id: string
  kind:
    | 'lake'
    | 'techpark'
    | 'park'
    | 'stadium'
    | 'temple'
    | 'mosque'
    | 'church'
    | 'garden'
    | 'campus'
    | 'metrodepot'
    | 'busdepot'
    | 'nanditemple'
  name: string
  rect: Rect
}

// ------------------------------------------------------------------ the grid

/** Major north-south roads (x) and east-west roads (z). */
export const X_MAJOR = [-320, -192, -64, 64, 192, 320]
export const Z_MAJOR = [-250, -122, 6, 134, 262]

/** Everything playable lies inside this rectangle (roads, sidewalks and the first row of buildings beyond). */
export const CITY: Rect = { x0: -345, z0: -275, x1: 345, z1: 290 }
/** Hard limit for people and vehicles (a little inside CITY). */
export const WORLD_BOUNDS: Rect = { x0: -336, z0: -266, x1: 336, z1: 281 }

function stdLanes(axis: Axis, w: number, median: number, perDir: number): Lane[] {
  const lw = (w - median) / (2 * perDir)
  // dir +1 keeps left: north (-z) on 'x' roads, east (+x) on 'z' roads
  const s = axis === 'x' ? -1 : 1
  const out: Lane[] = []
  for (let k = 0; k < perDir; k++) {
    const o = median / 2 + lw * (k + 0.5)
    out.push({ off: s * o, dir: 1 }, { off: -s * o, dir: -1 })
  }
  return out
}

function R(
  id: string,
  name: string,
  axis: Axis,
  c: number,
  from: number,
  to: number,
  w: number,
  walk: [number, number],
  perDir: number,
  median = 0,
  major = true,
): Road {
  return { id, name, axis, c, from, to, w, median, walk, lanes: stdLanes(axis, w, median, perDir), major }
}

const ZN = Z_MAJOR[0]
const ZS = Z_MAJOR[Z_MAJOR.length - 1]
const XW = X_MAJOR[0]
const XE = X_MAJOR[X_MAJOR.length - 1]

export const ROADS: Road[] = [
  // east-west majors
  R('orr', 'Outer Ring Road', 'x', -250, XW, XE, 14, [5, 4], 2, 2),
  R('mg', 'MG Road', 'x', -122, XW, XE, 16, [4, 4], 2, 4),
  {
    // the original street: near-side parking strip (z 1.5..3.4), eastbound z 5.1, westbound z 8.4
    id: 'eighty',
    name: '80 Feet Road',
    axis: 'x',
    c: 6,
    from: XW,
    to: XE,
    w: 9,
    median: 0,
    walk: [6.5, 4.5],
    lanes: [
      { off: -0.9, dir: 1 },
      { off: 2.4, dir: -1 },
    ],
    major: true,
    parking: [-4.5, -2.6],
  },
  R('hosur', 'Hosur Road', 'x', 134, XW, XE, 14, [4, 4], 2, 2),
  R('bannerghatta', 'Bannerghatta Road', 'x', 262, XW, XE, 12, [4, 5], 2),
  // north-south majors
  R('tannery', 'Tannery Road', 'z', -320, ZN, ZS, 12, [5, 4], 2),
  R('infantry', 'Infantry Road', 'z', -192, ZN, ZS, 12, [4, 4], 2),
  R('residency', 'Residency Road', 'z', -64, ZN, ZS, 12, [4, 4], 2),
  R('brigade', 'Brigade Road', 'z', 64, ZN, ZS, 12, [4, 4], 2),
  R('richmond', 'Richmond Road', 'z', 192, ZN, ZS, 12, [4, 4], 2),
  R('omr', 'Old Madras Road', 'z', 320, ZN, ZS, 12, [4, 5], 2),
  // minor streets
  R('twelfth', '12th Main Road', 'x', -186, -192, -64, 7, [3, 3], 1, 0, false),
  R('commercial', 'Commercial Street', 'x', -58, XW, -64, 7, [3, 3], 1, 0, false),
  R('cunningham', 'Cunningham Road', 'x', -58, 64, XE, 7, [3, 3], 1, 0, false),
  R('church', 'Church Street', 'x', 70, XW, XE, 7, [3, 3], 1, 0, false),
  R('thirtieth', '30th Cross Road', 'x', 198, -192, -64, 7, [3, 3], 1, 0, false),
  R('bulltemple', 'Bull Temple Road', 'x', 198, 64, 192, 7, [3, 3], 1, 0, false),
  R('food', 'Food Street', 'z', 0, 6, 134, 7, [3, 3], 1, 0, false),
  R('cmh', 'CMH Road', 'z', -128, -122, 134, 7, [3, 3], 1, 0, false),
  R('stmarks', 'St Marks Road', 'z', 128, -122, 134, 7, [3, 3], 1, 0, false),
  R('whitefield', 'Whitefield Main Road', 'z', 256, 6, ZS, 7, [3, 3], 1, 0, false),
  R('ninth', '9th Main Road', 'z', -128, 134, ZS, 7, [3, 3], 1, 0, false),
]

export const ROAD_BY_ID: Record<string, Road> = Object.fromEntries(ROADS.map((r) => [r.id, r]))

/** Carriageway rectangle (kerb to kerb). */
export function roadRect(r: Road): Rect {
  return r.axis === 'x'
    ? { x0: r.from, x1: r.to, z0: r.c - r.w / 2, z1: r.c + r.w / 2 }
    : { z0: r.from, z1: r.to, x0: r.c - r.w / 2, x1: r.c + r.w / 2 }
}

/** Carriageway + both sidewalks. */
export function corridorRect(r: Road): Rect {
  return r.axis === 'x'
    ? { x0: r.from, x1: r.to, z0: r.c - r.w / 2 - r.walk[0], z1: r.c + r.w / 2 + r.walk[1] }
    : { z0: r.from, z1: r.to, x0: r.c - r.w / 2 - r.walk[0], x1: r.c + r.w / 2 + r.walk[1] }
}

/** The building line on one side of a road (where facades stand). */
export function facade(r: Road, side: Side): number {
  const lo = side === 'n' || side === 'w'
  return lo ? r.c - r.w / 2 - r.walk[0] : r.c + r.w / 2 + r.walk[1]
}

// ------------------------------------------------------------------ junctions & segments

const EPS = 0.01

function buildJunctions(): Junction[] {
  const out: Junction[] = []
  const ews = ROADS.filter((r) => r.axis === 'x')
  const nss = ROADS.filter((r) => r.axis === 'z')
  for (const ew of ews)
    for (const ns of nss) {
      if (ns.c < ew.from - EPS || ns.c > ew.to + EPS) continue
      if (ew.c < ns.from - EPS || ew.c > ns.to + EPS) continue
      const arms = {
        e: ew.to > ns.c + EPS,
        w: ew.from < ns.c - EPS,
        s: ns.to > ew.c + EPS,
        n: ns.from < ew.c - EPS,
      }
      const four = arms.e && arms.w && arms.s && arms.n
      out.push({
        id: `${ew.id}*${ns.id}`,
        x: ns.c,
        z: ew.c,
        ew: ew.id,
        ns: ns.id,
        hx: ns.w / 2,
        hz: ew.w / 2,
        arms,
        signal: four && ew.major && ns.major,
      })
    }
  return out
}

export const JUNCTIONS: Junction[] = buildJunctions()
export const JUNCTION_BY_ID: Record<string, Junction> = Object.fromEntries(JUNCTIONS.map((j) => [j.id, j]))

/** Junctions along a road, ordered by position along its axis. */
export function junctionsOn(roadId: string): Junction[] {
  const r = ROAD_BY_ID[roadId]
  return JUNCTIONS.filter((j) => j.ew === roadId || j.ns === roadId).sort((a, b) =>
    r.axis === 'x' ? a.x - b.x : a.z - b.z,
  )
}

function buildSegments(): Segment[] {
  const out: Segment[] = []
  for (const r of ROADS) {
    const js = junctionsOn(r.id)
    for (let i = 0; i + 1 < js.length; i++) {
      const a = js[i]
      const b = js[i + 1]
      out.push({
        id: `${r.id}#${i}`,
        road: r.id,
        a: a.id,
        b: b.id,
        from: r.axis === 'x' ? a.x : a.z,
        to: r.axis === 'x' ? b.x : b.z,
      })
    }
  }
  return out
}

export const SEGMENTS: Segment[] = buildSegments()

// ------------------------------------------------------------------ traffic signals

/** One cycle: east-west green 14 s, amber 3 s, north-south green 14 s, amber 3 s. */
export const SIGNAL_CYCLE = 34
export type SignalLight = 'green' | 'amber' | 'red'

/** Light shown to traffic travelling along `axis` at junction `j` at time t (seconds). Pure. */
export function signalFor(j: Junction, axis: Axis, t: number): SignalLight {
  if (!j.signal) return 'green'
  const ph = (((t + (hashStr(j.id) % SIGNAL_CYCLE)) % SIGNAL_CYCLE) + SIGNAL_CYCLE) % SIGNAL_CYCLE
  const ew = ph < 14 ? 'green' : ph < 17 ? 'amber' : 'red'
  const ns = ph < 17 ? 'red' : ph < 31 ? 'green' : 'amber'
  return axis === 'x' ? ew : ns
}

// ------------------------------------------------------------------ districts

const DISTRICT_GRID: [string, Style, string][][] = [
  [
    ['Ulsoor', 'lake', '#7fb8c9'],
    ['Indiranagar', 'residential', '#c9b38f'],
    ['Tech Park', 'techpark', '#8fa9c9'],
    ['Cubbon Park', 'park', '#8fc98f'],
    ['Stadium', 'stadium', '#a9c98f'],
  ],
  [
    ['Shivajinagar', 'market', '#d8a96f'],
    ['Domlur', 'oldres', '#d1b48c'],
    ['Koramangala', 'startup', '#e9a07b'],
    ['MG Road', 'cbd', '#9fb0c4'],
    ['Richmond Town', 'hospital', '#c4b0b8'],
  ],
  [
    ['Peenya', 'industrial', '#a8a29a'],
    ['KR Market', 'bazaar', '#e0b86a'],
    ['Food Street', 'food', '#eaa36a'],
    ['Brigade Road', 'shopping', '#c99fc9'],
    ['Whitefield', 'apartments', '#b8b8d0'],
  ],
  [
    ['Lalbagh', 'garden', '#86c486'],
    ['Jayanagar', 'residential', '#ccb894'],
    ['Basavanagudi', 'campus', '#d6c48a'],
    ['Basavanagudi South', 'residential', '#ccb494'],
    ['Depot', 'depot', '#a3a3a3'],
  ],
]

export const DISTRICTS: District[] = []
for (let row = 0; row < 4; row++)
  for (let col = 0; col < 5; col++) {
    const [name, style, color] = DISTRICT_GRID[row][col]
    DISTRICTS.push({
      id: `${row}-${col}`,
      name,
      style,
      color,
      rect: { x0: X_MAJOR[col], x1: X_MAJOR[col + 1], z0: Z_MAJOR[row], z1: Z_MAJOR[row + 1] },
    })
  }

const OUTSKIRTS: District = { id: 'out', name: 'Outskirts', style: 'outskirts', color: '#b5a98f', rect: CITY }

export function districtAt(x: number, z: number): District {
  for (const d of DISTRICTS) if (x >= d.rect.x0 && x < d.rect.x1 && z >= d.rect.z0 && z < d.rect.z1) return d
  return OUTSKIRTS
}

// ------------------------------------------------------------------ geometry helpers

export function overlaps(a: Rect, b: Rect, pad = 0) {
  return a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.z0 < b.z1 + pad && a.z1 > b.z0 - pad
}
export function inside(x: number, z: number, r: Rect, pad = 0) {
  return x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad
}

/** Heading that faces outward through a side (n → -z …). */
export function sideHeading(s: Side) {
  return s === 's' ? 0 : s === 'e' ? Math.PI / 2 : s === 'n' ? Math.PI : -Math.PI / 2
}
function opposite(s: Side): Side {
  return s === 'n' ? 's' : s === 's' ? 'n' : s === 'e' ? 'w' : 'e'
}

/**
 * A building on one side of a road: `along` is the centre of its frontage along the road axis.
 * Returns its footprint and the door trigger point on the sidewalk, `doorOut` metres in front of the facade
 * (negative = inside the lot, for open forecourts).
 */
export function frontLot(roadId: string, along: number, side: Side, frontage: number, depth: number, doorOut = 1.2) {
  const r = ROAD_BY_ID[roadId]
  const f = facade(r, side)
  const lo = side === 'n' || side === 'w'
  const a0 = along - frontage / 2
  const a1 = along + frontage / 2
  const b0 = lo ? f - depth : f
  const b1 = lo ? f : f + depth
  const lot: Rect = r.axis === 'x' ? { x0: a0, x1: a1, z0: b0, z1: b1 } : { z0: a0, z1: a1, x0: b0, x1: b1 }
  const out = lo ? f + doorOut : f - doorOut
  const door = r.axis === 'x' ? { x: along, z: out } : { x: out, z: along }
  // the building on the north side of an E-W road faces south, etc.
  const face = opposite(side)
  return { lot, door, face }
}

// ------------------------------------------------------------------ the original street (unchanged)

/** Existing venue doors on 80 Feet Road (must match world/layout.ts DOORS / HOME_DOOR). */
const STREET_DOORS: Record<string, { x: number; z: number }> = {
  coffee: { x: -14.5, z: -4.25 },
  cowork: { x: 0, z: -4.25 },
  vc: { x: 17.5, z: -4.25 },
  home: { x: -31, z: -4.25 },
}
/** Behind the original building line: drawn by Street.tsx / Buildings.tsx / HomePlot.tsx. */
export const STREET_BLOCK: Rect = { x0: -56, x1: 56, z0: -28, z1: -5 }

// ------------------------------------------------------------------ places (positions)

interface PlaceSpec {
  id: string
  road: string
  along: number
  side: Side
  frontage: number
  depth: number
  doorOut?: number
  solid?: boolean
}

const PLACE_SPECS: PlaceSpec[] = [
  // Food Street (x = 0, z 6..134)
  { id: 'chai', road: 'food', along: 26, side: 'e', frontage: 6, depth: 6 },
  { id: 'darshini', road: 'food', along: 30, side: 'w', frontage: 12, depth: 14 },
  { id: 'thirdplace', road: 'food', along: 50, side: 'e', frontage: 12, depth: 12 },
  { id: 'biryani', road: 'food', along: 56, side: 'w', frontage: 10, depth: 14 },
  { id: 'juice', road: 'food', along: 92, side: 'e', frontage: 6, depth: 8 },
  { id: 'bakery', road: 'food', along: 100, side: 'w', frontage: 8, depth: 12 },
  // MG Road
  { id: 'mall', road: 'mg', along: 160, side: 's', frontage: 44, depth: 40 },
  { id: 'bank', road: 'mg', along: 83, side: 's', frontage: 14, depth: 16 },
  { id: 'metro-mg', road: 'mg', along: 100, side: 's', frontage: 10, depth: 8 },
  { id: 'techpark', road: 'mg', along: -24, side: 'n', frontage: 30, depth: 24 },
  { id: 'metro-tech', road: 'mg', along: 20, side: 'n', frontage: 10, depth: 8 },
  { id: 'library', road: 'mg', along: 150, side: 'n', frontage: 24, depth: 18 },
  { id: 'boatclub', road: 'mg', along: -236, side: 'n', frontage: 14, depth: 10 },
  { id: 'metro-lake', road: 'mg', along: -280, side: 'n', frontage: 10, depth: 8 },
  { id: 'stadium', road: 'mg', along: 236, side: 'n', frontage: 12, depth: 8 },
  { id: 'metro-stadium', road: 'mg', along: 280, side: 'n', frontage: 10, depth: 8 },
  // west and centre
  { id: 'market', road: 'commercial', along: -262, side: 'n', frontage: 40, depth: 36 },
  { id: 'police', road: 'infantry', along: -30, side: 'e', frontage: 16, depth: 16 },
  { id: 'hospital', road: 'richmond', along: -25, side: 'e', frontage: 36, depth: 44 },
  { id: 'trucks', road: 'church', along: -280, side: 'n', frontage: 30, depth: 26 },
  { id: 'petrol', road: 'eighty', along: -250, side: 's', frontage: 30, depth: 22, doorOut: -15, solid: false },
  { id: 'garage', road: 'tannery', along: 100, side: 'e', frontage: 14, depth: 16 },
  { id: 'flowers', road: 'eighty', along: -160, side: 's', frontage: 40, depth: 30 },
  { id: 'busstand', road: 'hosur', along: -98, side: 'n', frontage: 44, depth: 36, doorOut: -6, solid: false },
  { id: 'cinema', road: 'brigade', along: 40, side: 'e', frontage: 30, depth: 30 },
  { id: 'books', road: 'church', along: 100, side: 's', frontage: 12, depth: 14 },
  { id: 'gym', road: 'richmond', along: 40, side: 'e', frontage: 14, depth: 14 },
  { id: 'supermarket', road: 'church', along: 285, side: 'n', frontage: 30, depth: 26 },
  // south
  { id: 'garden', road: 'hosur', along: -256, side: 's', frontage: 30, depth: 20 },
  { id: 'school', road: 'hosur', along: -160, side: 's', frontage: 36, depth: 30 },
  { id: 'college', road: 'hosur', along: -10, side: 's', frontage: 56, depth: 44 },
  { id: 'canteen', road: 'hosur', along: 40, side: 's', frontage: 12, depth: 10 },
  { id: 'salon', road: 'bulltemple', along: 100, side: 'n', frontage: 8, depth: 12 },
]

function buildPlaceGeo(): PlaceGeo[] {
  const out: PlaceGeo[] = []
  for (const id of Object.keys(STREET_DOORS)) {
    const d = STREET_DOORS[id]
    out.push({ id, x: d.x, z: d.z, face: 's', inHeading: Math.PI, lot: null, solid: true })
  }
  for (const s of PLACE_SPECS) {
    if (!PLACE_BY_ID[s.id]) throw new Error(`plan: unknown place ${s.id}`)
    const { lot, door, face } = frontLot(s.road, s.along, s.side, s.frontage, s.depth, s.doorOut ?? 1.2)
    out.push({ id: s.id, x: door.x, z: door.z, face, inHeading: sideHeading(opposite(face)), lot, solid: s.solid ?? true })
  }
  return out
}

export const PLACE_GEO: PlaceGeo[] = buildPlaceGeo()
export const PLACE_GEO_BY_ID: Record<string, PlaceGeo> = Object.fromEntries(PLACE_GEO.map((p) => [p.id, p]))

// ------------------------------------------------------------------ metro (purple line, above MG Road)

export const METRO = {
  road: 'mg',
  z: -122,
  /** underside of the deck */
  deckY: 9,
  x0: XW - 10,
  x1: XE + 10,
  /** station boxes straddle the road above the entrance building */
  stations: [
    { id: 'metro-lake', x: -280 },
    { id: 'metro-tech', x: 20 },
    { id: 'metro-mg', x: 100 },
    { id: 'metro-stadium', x: 280 },
  ],
  /** pillar positions in the median (skipping junction boxes) */
  pillars: [] as { x: number; z: number }[],
}
for (let x = XW + 12; x <= XE - 12; x += 24) {
  if (JUNCTIONS.some((j) => j.ew === 'mg' && Math.abs(j.x - x) < j.hx + 6)) continue
  METRO.pillars.push({ x, z: METRO.z })
}

// ------------------------------------------------------------------ rental stands ("GoKey Rentals")

function stand(id: string, name: string, yard: Rect, faceRoad: Side, kinds: DriveKind[]): RentalStand {
  // vehicles stand side by side, noses toward the road
  const heading = sideHeading(faceRoad)
  const alongX = faceRoad === 'n' || faceRoad === 's'
  const n = kinds.length
  const spots: ParkingSpot[] = kinds.map((kind, i) => {
    const t = (i + 0.5) / n
    const x = alongX ? yard.x0 + (yard.x1 - yard.x0) * t : (yard.x0 + yard.x1) / 2
    const z = alongX ? (yard.z0 + yard.z1) / 2 : yard.z0 + (yard.z1 - yard.z0) * t
    return { id: `${id}:${i}`, kind, x, z, heading }
  })
  const back: Side = faceRoad === 'n' ? 's' : faceRoad === 's' ? 'n' : faceRoad === 'e' ? 'w' : 'e'
  const kx = back === 'w' ? yard.x0 + 1.2 : back === 'e' ? yard.x1 - 1.2 : yard.x1 - 2
  const kz = back === 'n' ? yard.z0 + 1.2 : back === 's' ? yard.z1 - 1.2 : yard.z1 - 2
  return { id, name, yard, kiosk: { x: kx, z: kz, face: faceRoad }, spots }
}

export const RENTALS: RentalStand[] = [
  stand('rent-80ft-w', 'GoKey Rentals · 80 Feet Road', { x0: -50, x1: -26, z0: 16, z1: 26 }, 'n', ['scooter', 'bike', 'hatch', 'auto']),
  stand('rent-80ft-e', 'GoKey Rentals · Koramangala', { x0: 24, x1: 50, z0: 16, z1: 26 }, 'n', ['auto', 'suv', 'luxury', 'scooter']),
  stand('rent-mg', 'GoKey Rentals · MG Road', { x0: 20, x1: 48, z0: -109, z1: -99 }, 'n', ['bike', 'hatch', 'suv', 'scooter']),
  stand('rent-trucks', 'Highway Truck Rentals · yard', { x0: -262, x1: -226, z0: 38, z1: 63 }, 's', ['truck', 'truck', 'truck', 'bus']),
  stand('rent-college', 'GoKey Rentals · Campus', { x0: -53, x1: -40, z0: 146, z1: 155 }, 'n', ['scooter', 'bike', 'scooter']),
  stand('rent-lake', 'GoKey Rentals · Ulsoor', { x0: -272, x1: -248, z0: -144, z1: -135 }, 's', ['bike', 'scooter', 'hatch']),
]

// ------------------------------------------------------------------ landmarks (renderer fills these)

export const LANDMARKS: Landmark[] = [
  { id: 'lake', kind: 'lake', name: 'Ulsoor Lake', rect: { x0: -310, x1: -202, z0: -239, z1: -134 } },
  { id: 'techpark', kind: 'techpark', name: 'Orbit Tech Park', rect: { x0: -54, x1: 54, z0: -239, z1: -134 } },
  { id: 'park', kind: 'park', name: 'Cubbon Park', rect: { x0: 74, x1: 182, z0: -239, z1: -134 } },
  { id: 'stadium', kind: 'stadium', name: 'City Cricket Stadium', rect: { x0: 202, x1: 310, z0: -239, z1: -134 } },
  { id: 'temple', kind: 'temple', name: 'Sri Ganapathi Temple', rect: { x0: -178, x1: -138, z0: -110, z1: -70 } },
  { id: 'mosque', kind: 'mosque', name: 'Noor Masjid', rect: { x0: -252, x1: -220, z0: -41, z1: -5 } },
  { id: 'church', kind: 'church', name: 'Church of Good Hope', rect: { x0: -118, x1: -92, z0: 145, z1: 175 } },
  { id: 'nanditemple', kind: 'nanditemple', name: 'Nandi Temple', rect: { x0: 130, x1: 170, z0: 205, z1: 236 } },
  { id: 'garden', kind: 'garden', name: 'Lalbagh Botanical Garden', rect: { x0: -310, x1: -202, z0: 145, z1: 251 } },
  { id: 'campus', kind: 'campus', name: 'Vidya Institute campus', rect: { x0: -36, x1: 54, z0: 145, z1: 251 } },
  { id: 'metrodepot', kind: 'metrodepot', name: 'Metro Depot', rect: { x0: 202, x1: 249, z0: 145, z1: 251 } },
  { id: 'busdepot', kind: 'busdepot', name: 'City Bus Depot', rect: { x0: 263, x1: 310, z0: 145, z1: 200 } },
]

/** Lake water (solid for everyone). */
export const WATER: { x: number; z: number; rx: number; rz: number }[] = [
  { x: -256, z: -188, rx: 40, rz: 32 },
  { x: -262, z: 214, rx: 16, rz: 10 },
]

// ------------------------------------------------------------------ building lots

interface StyleParams {
  lots: boolean
  front: [number, number]
  depth: [number, number]
  floors: [number, number]
  floorH: number
  gap: [number, number]
  uses: LotUse[]
}

const STYLES: Record<Style, StyleParams> = {
  residential: { lots: true, front: [9, 15], depth: [12, 18], floors: [2, 4], floorH: 3.1, gap: [0.5, 2.5], uses: ['house', 'house', 'house', 'apartment', 'shophouse'] },
  oldres: { lots: true, front: [6, 11], depth: [10, 16], floors: [1, 3], floorH: 3.0, gap: [0, 1.2], uses: ['house', 'house', 'shophouse'] },
  market: { lots: true, front: [5, 9], depth: [10, 16], floors: [2, 4], floorH: 3.0, gap: [0, 0.6], uses: ['shophouse'] },
  bazaar: { lots: true, front: [5, 9], depth: [10, 15], floors: [2, 4], floorH: 3.0, gap: [0, 0.6], uses: ['shophouse'] },
  food: { lots: true, front: [7, 12], depth: [10, 16], floors: [2, 4], floorH: 3.2, gap: [0, 1], uses: ['shophouse'] },
  shopping: { lots: true, front: [10, 20], depth: [14, 22], floors: [3, 7], floorH: 3.6, gap: [0, 1], uses: ['shophouse', 'office'] },
  startup: { lots: true, front: [10, 18], depth: [16, 30], floors: [3, 8], floorH: 3.4, gap: [0.5, 2], uses: ['office', 'shophouse', 'apartment'] },
  cbd: { lots: true, front: [14, 26], depth: [18, 28], floors: [8, 28], floorH: 3.6, gap: [1, 3], uses: ['tower', 'tower', 'office'] },
  hospital: { lots: true, front: [12, 22], depth: [14, 22], floors: [3, 7], floorH: 3.4, gap: [1, 3], uses: ['office', 'apartment', 'shophouse'] },
  apartments: { lots: true, front: [16, 26], depth: [16, 24], floors: [6, 15], floorH: 3.1, gap: [2, 4], uses: ['apartment'] },
  industrial: { lots: true, front: [14, 26], depth: [18, 30], floors: [1, 2], floorH: 5, gap: [1, 3], uses: ['warehouse'] },
  depot: { lots: true, front: [20, 30], depth: [18, 26], floors: [1, 2], floorH: 5, gap: [3, 6], uses: ['warehouse'] },
  outskirts: { lots: true, front: [8, 14], depth: [8, 12], floors: [1, 2], floorH: 3, gap: [6, 16], uses: ['house', 'shophouse', 'warehouse'] },
  // landmark districts: no generic lots inside, only along their outer edges where another district faces
  lake: { lots: false, front: [0, 0], depth: [0, 0], floors: [0, 0], floorH: 0, gap: [0, 0], uses: [] },
  techpark: { lots: false, front: [0, 0], depth: [0, 0], floors: [0, 0], floorH: 0, gap: [0, 0], uses: [] },
  park: { lots: false, front: [0, 0], depth: [0, 0], floors: [0, 0], floorH: 0, gap: [0, 0], uses: [] },
  stadium: { lots: false, front: [0, 0], depth: [0, 0], floors: [0, 0], floorH: 0, gap: [0, 0], uses: [] },
  garden: { lots: false, front: [0, 0], depth: [0, 0], floors: [0, 0], floorH: 0, gap: [0, 0], uses: [] },
  campus: { lots: false, front: [0, 0], depth: [0, 0], floors: [0, 0], floorH: 0, gap: [0, 0], uses: [] },
}

/** Rectangles nothing generic may be built on (places, landmarks, yards, the original street). */
export const RESERVED: Rect[] = [
  STREET_BLOCK,
  { x0: -39, x1: -23, z0: -22, z1: -5 }, // home plot (inside STREET_BLOCK, listed for clarity)
  ...PLACE_GEO.filter((p) => p.lot).map((p) => p.lot!),
  ...LANDMARKS.map((l) => l.rect),
  ...RENTALS.map((r) => r.yard),
  ...METRO.stations.map((s) => ({ x0: s.x - 14, x1: s.x + 14, z0: METRO.z - 8, z1: METRO.z + 8 })),
]

const CORRIDORS: Rect[] = ROADS.map(corridorRect)

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function buildLots(): Lot[] {
  const lots: Lot[] = []
  const rand = mulberry32(hashStr('city-lots-v1'))
  let id = 0
  const order = [...ROADS].sort((a, b) => Number(b.major) - Number(a.major))
  for (const r of order) {
    for (const side of (r.axis === 'x' ? ['n', 's'] : ['w', 'e']) as Side[]) {
      const f = facade(r, side)
      const lo = side === 'n' || side === 'w'
      let a = r.from
      while (a < r.to) {
        // probe the district a little behind the facade
        const probe = lo ? f - 6 : f + 6
        const px = r.axis === 'x' ? a + 4 : probe
        const pz = r.axis === 'x' ? probe : a + 4
        const dist = districtAt(px, pz)
        const st = STYLES[dist.style]
        if (!st.lots) {
          a += 6
          continue
        }
        const front = lerp(st.front[0], st.front[1], rand())
        const depth = lerp(st.depth[0], st.depth[1], rand())
        const gap = lerp(st.gap[0], st.gap[1], rand())
        const a0 = a
        const a1 = a + front
        const b0 = lo ? f - depth : f
        const b1 = lo ? f : f + depth
        const rect: Rect = r.axis === 'x' ? { x0: a0, x1: a1, z0: b0, z1: b1 } : { z0: a0, z1: a1, x0: b0, x1: b1 }
        const blocked =
          a1 > r.to ||
          !(rect.x0 >= CITY.x0 && rect.x1 <= CITY.x1 && rect.z0 >= CITY.z0 && rect.z1 <= CITY.z1) ||
          CORRIDORS.some((c) => overlaps(rect, c, -0.05)) ||
          RESERVED.some((c) => overlaps(rect, c, 1)) ||
          WATER.some((w) => inside(w.x, w.z, rect, Math.max(w.rx, w.rz))) ||
          lots.some((l) => overlaps(rect, l, 0.4))
        if (blocked) {
          a += 2
          continue
        }
        const floors = Math.round(lerp(st.floors[0], st.floors[1], Math.pow(rand(), 1.6)))
        const use = st.uses[Math.floor(rand() * st.uses.length)]
        lots.push({
          ...rect,
          id: id++,
          face: (r.axis === 'x' ? (lo ? 's' : 'n') : lo ? 'e' : 'w') as Side,
          use,
          floors,
          h: floors * st.floorH + (use === 'warehouse' ? 0 : 0.6),
          district: dist.name,
          style: dist.style,
          seed: rand(),
          road: r.id,
        })
        a = a1 + gap
      }
    }
  }
  return lots
}

export const LOTS: Lot[] = buildLots()

// ------------------------------------------------------------------ queries

/** True if (x, z) is on a carriageway (kerb to kerb), junction boxes included. */
export function onRoad(x: number, z: number, pad = 0): Road | null {
  for (const r of ROADS) if (inside(x, z, roadRect(r), pad)) return r
  return null
}

/** True if a circle at (x, z) of radius r overlaps no road corridor, lot, reserved rect or water. */
export function isFree(x: number, z: number, r = 0): boolean {
  const box: Rect = { x0: x - r, x1: x + r, z0: z - r, z1: z + r }
  if (CORRIDORS.some((c) => overlaps(box, c))) return false
  if (LOTS.some((l) => overlaps(box, l))) return false
  if (RESERVED.some((c) => overlaps(box, c))) return false
  if (WATER.some((w) => ((x - w.x) / (w.rx + r)) ** 2 + ((z - w.z) / (w.rz + r)) ** 2 < 1)) return false
  return true
}

/** The road whose corridor contains (x, z), nearest centreline first; for "You are on …" labels. */
export function roadAt(x: number, z: number): Road | null {
  let best: Road | null = null
  let bd = Infinity
  for (const r of ROADS) {
    if (!inside(x, z, corridorRect(r))) continue
    const d = Math.abs((r.axis === 'x' ? z : x) - r.c)
    if (d < bd) {
      bd = d
      best = r
    }
  }
  return best
}

/** A point on the sidewalk (centre of the walk band) of `road` at `along`, on `side`. */
export function sidewalkPoint(road: Road, along: number, side: Side) {
  const lo = side === 'n' || side === 'w'
  const o = lo ? -(road.w / 2 + road.walk[0] / 2) : road.w / 2 + road.walk[1] / 2
  return road.axis === 'x' ? { x: along, z: road.c + o } : { x: road.c + o, z: along }
}

/** Signal poles at the four corners of a signalled junction (on the sidewalk, just behind the kerb). */
export function signalPoles(j: Junction) {
  return (
    [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const
  ).map(([sx, sz]) => ({ x: j.x + sx * (j.hx + 0.9), z: j.z + sz * (j.hz + 0.9), sx, sz }))
}

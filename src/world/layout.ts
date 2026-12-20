import type { VenueId } from '../game/types'

export const PALETTE = {
  skyTop: '#1f1640',
  skyMid: '#7a3f78',
  skyHorizon: '#ff9a6b',
  fog: '#d97a6c',
  ground: '#6f4d6b',
  sidewalk: '#e8c7b0',
  curb: '#c99c8a',
  asphalt: '#4d3b5c',
  lane: '#ffd9a8',
  sun: '#ffd27a',
  ink: '#1b1530',
}

export interface DoorDef {
  venue: VenueId
  x: number
  z: number // trigger point (in front of the door)
}

// Street runs along X. Building fronts sit at z = FRONT_Z, doors face +z.
export const FRONT_Z = -5
// maxZ keeps people on the near half of the road, off the two traffic lanes (z ≈ 7.8 and 9.6).
export const BOUNDS = { minX: -40, maxX: 40, minZ: -4.35, maxZ: 4.6 }

export const BUILDINGS = {
  coffee: { x: -16, w: 10, h: 6.5, d: 8 },
  cowork: { x: 0, w: 13, h: 10, d: 9 },
  vc: { x: 17.5, w: 11, h: 22, d: 10 },
}

export const DOORS: DoorDef[] = [
  { venue: 'coffee', x: BUILDINGS.coffee.x + 1.5, z: FRONT_Z + 0.75 },
  { venue: 'cowork', x: BUILDINGS.cowork.x, z: FRONT_Z + 0.75 },
  { venue: 'vc', x: BUILDINGS.vc.x, z: FRONT_Z + 0.75 },
]

/** The founder's home: a plot at the west end of the street (drawn by HomePlot.tsx). */
export const HOME_DOOR = { x: -31, z: FRONT_Z + 0.75 }
/** Each morning starts just outside the home gate. */
export const SPAWN = { x: HOME_DOOR.x, z: HOME_DOOR.z + 2.4 }
/** Riding lane: the near-side of the road, inside the parked autos, so traffic never sits between camera and rider. */
export const RIDE_Z = 2.75

/** Circular obstacles (lamps, trees, NPCs, benches). */
export const OBSTACLES: { x: number; z: number; r: number }[] = []
export const LAMP_XS = [-36, -26, -8, 8, 26, 36]
export const TREE_XS = [-34, -21, -4, 4.5, 11.5, 31]
for (const x of LAMP_XS) OBSTACLES.push({ x, z: 0.9, r: 0.35 })
for (const x of TREE_XS) OBSTACLES.push({ x, z: 0.9, r: 0.8 })
// Street furniture near the venues.
OBSTACLES.push(
  { x: -11, z: 0.6, r: 0.9 },
  { x: 23, z: 0.6, r: 0.9 },
  { x: -19.6, z: -2.8, r: 0.6 },
  { x: -17.2, z: -2.8, r: 0.6 },
  { x: 17.5 - 3.1, z: -3.2, r: 0.35 },
  { x: 17.5 + 3.1, z: -3.2, r: 0.35 },
  { x: 17.5 - 4.4, z: -3.4, r: 0.65 },
  { x: 17.5 + 4.4, z: -3.4, r: 0.65 },
  { x: 4.9, z: -3.6, r: 0.9 },
)

/** Bengaluru street props: parked autos on the road side, a chai cart on the pavement. */
export const PROPS = {
  autos: [
    { x: -21.5, z: 2.45, rot: 0 },
    { x: 27, z: 2.45, rot: Math.PI },
  ],
  chai: { x: -6.8, z: -1.9 },
}
for (const a of PROPS.autos) {
  OBSTACLES.push({ x: a.x - 0.7, z: a.z, r: 0.85 }, { x: a.x + 0.7, z: a.z, r: 0.85 })
}
OBSTACLES.push({ x: PROPS.chai.x, z: PROPS.chai.z, r: 1.0 })

/** Bus shelter on the kerb at the east end, clear of the doors (open side faces the road). */
export const BUS_STOP = { x: 33.6, z: 0.75 }
for (const dx of [-1.2, 0, 1.2]) OBSTACLES.push({ x: BUS_STOP.x + dx, z: BUS_STOP.z - 0.35, r: 0.7 })

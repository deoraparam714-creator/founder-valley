/**
 * The four home interiors as data + a build function. Dollhouse cutaway: every room is open toward +z
 * (the camera side). Non-PG homes have the bedroom as a second cutaway room to the left.
 */
import type { HomeKind } from '../../game/life'
import {
  bed,
  books,
  ceilingFanStatic,
  chair,
  clothesLine,
  cot,
  counter,
  floorLamp,
  gasCylinder,
  glazingX,
  hob,
  laptop,
  mug,
  officeChair,
  pendant,
  plant,
  plasticChair,
  pressureCooker,
  railingX,
  roundTable,
  sofa,
  splitAC,
  table,
  windowX,
} from './furniture'
import { type Kit, type V3, wallX, wallZ } from './kit'

export type SpotName = 'bed' | 'desk' | 'seat' | 'balcony' | 'kitchen' | 'floor' | 'door'
/**
 * Where the founder stands/sits/lies, in FounderModel's conventions: origin at the feet facing +z when standing;
 * sitting poses put the hips ~0.6 above the origin with thighs forward (seat tops are at SEAT_Y);
 * 'sleep' puts the hips at the origin, head toward −z, back at y ≈ 0.55 (so bed spots sit at mattressTop − 0.55).
 */
export interface Spot {
  pos: V3
  rotY: number
}
export interface LightSpec {
  pos: V3
  color: string
  intensity: number
  distance: number
  /** fades with the room lights when the founder goes to bed */
  room?: boolean
}
export interface RoomDef {
  kind: HomeKind
  H: number
  spots: Record<SpotName, Spot>
  key: { pos: V3; target: V3; color: string; intensity: number; angle: number }
  practicals: LightSpec[]
  hemi: [string, string, number]
  moon: number
  fan?: V3
  tube?: V3
  /** far city backdrop plane: centre + size */
  backdrop: { pos: V3; size: [number, number] }
  /** establishing camera */
  cam: { pos: V3; look: V3 }
  build(k: Kit, v: RoomVariant): void
}
export interface RoomVariant {
  /** tier 1 in the PG: your own room (no roommate's cot) */
  ownRoom: boolean
}

const PI = Math.PI

/**
 * Architectural "poché": the building cut away around the room, in near-black, so the cutaway reads
 * as a section through a building at night instead of a box floating in the sky.
 */
function poche(k: Kit, x0: number, x1: number, z0: number, z1: number, top: number) {
  const B = 40
  k.span('poche', [-B, -B, z0], [x0, B, z1])
  k.span('poche', [x1, -B, z0], [B, B, z1])
  k.span('poche', [x0, top, z0], [x1, B, z1])
  k.span('poche', [x0, -B, z0], [x1, -0.1, z1])
}

// ---------------------------------------------------------------- PG
const PG: RoomDef = {
  kind: 'pg',
  H: 3.4,
  spots: {
    bed: { pos: [-2.95, 0, 0.95], rotY: 0 },
    seat: { pos: [-2.72, 0, 1.0], rotY: PI / 2 - 0.35 },
    desk: { pos: [2.3, 0, -1.8], rotY: PI / 2 },
    kitchen: { pos: [2.42, 0, 0.3], rotY: PI / 2 },
    floor: { pos: [0.4, 0, 1.0], rotY: -0.25 },
    door: { pos: [2.6, 0, 2.05], rotY: 1.0 },
    balcony: { pos: [0.95, 0, -4.3], rotY: 2.75 },
  },
  key: { pos: [-1.2, 3.1, -2.2], target: [0.6, 0, 1.2], color: '#e2efff', intensity: 55, angle: 1.3 },
  practicals: [
    { pos: [1.4, 3.05, -4.0], color: '#ffad5a', intensity: 4.5, distance: 7 },
    { pos: [2.9, 1.2, -1.8], color: '#7fb0ff', intensity: 0.8, distance: 3 },
  ],
  hemi: ['#9db2d4', '#3a2c24', 0.42],
  moon: 0.55,
  fan: [0.3, 3.4, 0.2],
  tube: [-1.4, 2.96, -2.88],
  backdrop: { pos: [0, 7, -40], size: [130, 52] },
  cam: { pos: [0.2, 2.6, 6.4], look: [-0.4, 1.2, -1.2] },
  build(k, v) {
    const H = this.H
    k.span('floor', [-3.5, -0.1, -3], [3.5, 0, 3.3])
    k.span('ceiling', [-3.7, H, -3.2], [3.7, H + 0.12, 3.3])
    wallX(k, 'wall', -3.1, -3.7, 3.7, H, 0.2, [
      [0.2, 1.5, 0, 2.55],
      [2.1, 3.2, 1.05, 2.35],
    ])
    wallX(k, 'wallOut', -3.205, -0.8, 3.7, H, 0.01, [
      [0.2, 1.5, 0, 2.55],
      [2.1, 3.2, 1.05, 2.35],
    ])
    wallZ(k, 'wall', -3.6, -3.2, 3.3, H, 0.2)
    wallZ(k, 'wall', 3.6, -3.2, 3.3, H, 0.2)
    // skirting
    k.span('skirt', [-3.5, 0, -3.0], [0.2, 0.1, -2.98])
    k.span('skirt', [1.5, 0, -3.0], [3.5, 0.1, -2.98])
    k.span('skirt', [-3.5, 0, -3.0], [-3.48, 0.1, 3.3])
    k.span('skirt', [3.48, 0, -3.0], [3.5, 0.1, 3.3])

    // balcony
    k.span('balconyFloor', [-0.8, -0.16, -4.8], [3.7, -0.03, -3.2])
    k.span('parapet', [-0.8, -0.16, -4.98], [3.7, 1.12, -4.78])
    k.span('wallOut', [-1.0, -0.16, -4.98], [-0.8, H, -3.2])
    k.span('wallOut', [3.7, -0.16, -4.98], [3.9, H, -3.2])
    k.span('wallOut', [-1.0, H, -4.98], [3.9, H + 0.2, -3.2])
    k.span('wallOut', [-1.0, -1.4, -5.0], [3.9, -0.16, -3.2])
    k.cyl('bucket', [3.2, -0.03, -4.4], 0.2, 0.34, 12, 0.24)
    k.cyl('emitBulb', [1.4, H - 0.2, -4.0], 0.05, 0.1, 8)
    k.cyl('black', [1.4, H - 0.1, -4.0], 0.03, 0.1, 6)
    clothesLine(k, [-0.8, 2.55, -4.35], [3.7, 2.55, -4.35], ['cloth2', 'towel', 'cloth3'])
    // the lane outside: a neighbour's wall, tangled overhead wires
    k.span('wallOut', [-14, -8, -13.5], [-2.5, 7, -12.5])
    k.span('wallOut', [2.5, -8, -15], [16, 9, -14])
    for (const [x, y, z] of [
      [-10, 3.6, -12.4],
      [-7, 1.2, -12.4],
      [-4.5, 4.6, -12.4],
      [5, 2.4, -13.9],
      [9, 5.6, -13.9],
      [12, 1.8, -13.9],
    ] as V3[]) {
      k.box('emitBulb', [x, y, z], [1.1, 1.3, 0.05])
      k.box('steelGrille', [x, y, z + 0.04], [1.2, 0.05, 0.03])
    }
    const wire = (a: V3, b: V3, sag: number) => {
      const m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2]
      k.rod('wire', a, m, 0.02, 4)
      k.rod('wire', m, b, 0.02, 4)
    }
    wire([-14, 5.2, -9], [14, 4.6, -10.5], 1.2)
    wire([-14, 4.6, -10], [14, 5.4, -8.5], 1.5)
    wire([-14, 5.8, -8], [14, 5.0, -11], 0.9)
    k.cyl('wallOut', [-1.6, -6, -9.2], 0.16, 13, 8) // electric pole
    k.span('steelDark', [-2.4, 5.6, -9.25], [-0.8, 5.7, -9.15])

    // balcony door (leaf open into the room) + window with grille
    k.span('doorPaint', [0.15, 0, -3.02], [0.2, 2.6, -2.98])
    k.span('doorPaint', [1.5, 0, -3.02], [1.55, 2.6, -2.98])
    k.span('doorPaint', [0.15, 2.55, -3.02], [1.55, 2.62, -2.98])
    k.span('doorPaint', [0.22, 0.02, -2.98], [0.27, 2.5, -1.72])
    k.span('chrome', [0.27, 1.1, -1.85], [0.3, 1.14, -1.78])
    windowX(k, -3.1, 2.1, 3.2, 1.05, 2.35, 'frameGreen', 0.24, 'steelGrille')

    // two cots: the roommate's (back) and yours (front)
    if (v.ownRoom) {
      // your own room: a second-hand bookshelf and a plant where the roommate's cot used to be
      k.at([-3.2, 0, -1.6], PI / 2, () => {
        k.span('wood', [-0.7, 0, -0.18], [0.7, 1.5, 0.18])
        for (const y of [0.45, 0.95]) k.span('steelDark', [-0.66, y, -0.16], [0.66, y + 0.03, 0.16])
        books(k, [-0.35, 1.5, 0], 3)
        for (let i = 0; i < 7; i++) k.box(['book1', 'book2', 'book3', 'paper'][i % 4], [-0.5 + i * 0.09, 0.62 + (i % 3) * 0.02, 0], [0.06, 0.3 + (i % 3) * 0.04, 0.24])
      })
      k.at([-3.1, 0, -2.6], 0, () => plant(k, 0.6))
      k.span('paper', [-3.5, 1.4, -1.2], [-3.48, 2.3, -0.5])
      k.span('cloth2', [-3.48, 1.5, -1.12], [-3.475, 2.2, -0.58])
    } else {
      k.at([-2.95, 0, -1.75], 0, () => {
        cot(k, 'sheetA', { rumpled: true })
        k.box('bag', [0.15, 0.72, 0.6], [0.45, 0.3, 0.25], 0.5)
      })
    }
    k.at([-2.95, 0, 0.85], 0, () => cot(k, 'sheetB', { bare: true }))
    // steel almirah with a suitcase on top
    k.at([-1.35, 0, -2.68], 0, () => {
      k.span('almirah', [-0.55, 0.08, -0.3], [0.55, 2.2, 0.3])
      for (const x of [-0.5, 0.5]) k.span('steelDark', [x - 0.03, 0, -0.25], [x + 0.03, 0.08, 0.25])
      k.span('steelDark', [-0.006, 0.15, 0.3], [0.006, 2.12, 0.306])
      for (const x of [-0.07, 0.07]) k.span('chrome', [x - 0.012, 1.05, 0.3], [x + 0.012, 1.25, 0.33])
      k.span('bag', [-0.45, 2.2, -0.25], [0.35, 2.48, 0.22])
      k.span('paper', [0.36, 2.2, -0.2], [0.54, 2.4, 0.15])
    })
    // tube light on the back wall
    k.span('tubeHolder', [-2.05, 2.9, -3.0], [-0.75, 2.98, -2.92])
    k.rod('emitCool', [-2.0, 2.93, -2.88], [-0.8, 2.93, -2.88], 0.028, 8)
    k.rod('white', [-1.4, 2.98, -2.95], [-1.4, H, -2.95], 0.012, 4) // conduit
    // clothes on a nylon rope over the roommate's cot
    clothesLine(k, [-3.48, 2.62, -0.2], [-0.82, 2.5, -2.4], ['cloth1', 'towel', 'cloth2', 'cloth3'])
    // desk corner: small table, old laptop, plastic chair
    k.at([3.12, 0, -1.8], -PI / 2, () => {
      table(k, 1.2, 0.62, 0.86, 'wood', 'steelDark', 0.04)
      laptop(k, 0.86)
      mug(k, [0.42, 0.86, 0.1])
      books(k, [-0.4, 0.86, -0.05], 3)
      k.span('paper', [-0.15, 0.86, 0.12], [0.1, 0.865, 0.26])
    })
    k.at([2.3, 0, -1.8], PI / 2, () => plasticChair(k))
    // kitchen corner: a granite platform, two-burner stove, pressure cooker, gas cylinder below
    k.at([3.13, 0, 0.3], -PI / 2, () => {
      k.span('granite', [-0.68, 0.82, -0.3], [0.68, 0.87, 0.3])
      for (const x of [-0.62, 0.62]) k.span('wallOut', [x - 0.06, 0, -0.3], [x + 0.06, 0.82, 0.28])
      hob(k, 0.87, 2)
      pressureCooker(k, [-0.16, 0.92, 0])
      k.cyl('vessel', [0.16, 0.92, 0], 0.12, 0.1, 14)
      gasCylinder(k, [-0.25, 0, -0.05])
      k.cyl('bucket', [0.3, 0, -0.05], 0.18, 0.5, 14) // water can
      k.span('steel', [-0.65, 1.5, -0.3], [0.65, 1.53, 0.0])
      for (let i = 0; i < 6; i++) k.cyl('vessel', [-0.5 + i * 0.2, 1.53, -0.15], 0.05, 0.12, 10)
    })
    // door to the corridor, switchboard, a calendar
    k.span('doorPaint', [3.44, 0, 1.45], [3.5, 2.4, 2.55])
    k.span('wood', [3.42, 2.4, 1.4], [3.5, 2.48, 2.6])
    k.span('chrome', [3.4, 1.1, 1.55], [3.44, 1.16, 1.7])
    k.span('tubeHolder', [3.47, 1.25, 1.05], [3.5, 1.5, 1.3])
    k.rod('white', [3.48, 1.5, 1.18], [3.48, H, 1.18], 0.012, 4)
    k.span('paper', [-3.5, 1.5, 1.2], [-3.48, 2.1, 1.65])
    k.span('plasticRed', [-3.5, 1.98, 1.2], [-3.475, 2.1, 1.65])
    for (const [x, z] of [[3.1, 2.9], [3.25, 2.7], [2.95, 2.75]]) k.box('rubber', [x, 0.04, z], [0.12, 0.08, 0.28], x)
    ceilingFanStatic(k, H, 0.3, 0.2)
    poche(k, -3.7, 3.7, -3.2, 3.3, H + 0.12)
  },
}

// ---------------------------------------------------------------- 2BHK flat (HSR Layout)
const FLAT: RoomDef = {
  kind: 'flat',
  H: 3.4,
  spots: {
    bed: { pos: [-6.68, 0.05, -2.25], rotY: 0 },
    seat: { pos: [-1.75, 0, -2.85], rotY: 0 },
    desk: { pos: [3.35, 0, 1.6], rotY: PI / 2 },
    kitchen: { pos: [3.45, 0, -2.5], rotY: PI / 2 },
    floor: { pos: [-1.9, 0, 1.9], rotY: 0 },
    door: { pos: [3.7, 0, -0.35], rotY: 1.25 },
    balcony: { pos: [2.6, 0, -4.9], rotY: 2.6 },
  },
  key: { pos: [-0.6, 3.25, -0.6], target: [-0.4, 0, 0.4], color: '#ffe2c0', intensity: 13, angle: 1.3 },
  practicals: [
    { pos: [-4.1, 1.6, -3.0], color: '#ffb56b', intensity: 5, distance: 7, room: true },
    { pos: [1.6, 2.05, -0.9], color: '#ffc78a', intensity: 4, distance: 6, room: true },
    { pos: [4.2, 1.35, 2.1], color: '#ffd29a', intensity: 1.8, distance: 3.5, room: true },
    { pos: [-7.7, 1.25, -3.0], color: '#ffb066', intensity: 3, distance: 5 },
  ],
  hemi: ['#a9b6d6', '#3a2e26', 0.28],
  moon: 0.45,
  fan: [-1.6, 3.4, -0.6],
  backdrop: { pos: [0, 8, -42], size: [140, 56] },
  cam: { pos: [-0.6, 3.0, 8.6], look: [-0.6, 1.3, -1.6] },
  build(k) {
    const H = this.H
    k.span('floor', [-8.6, -0.1, -3.5], [4.5, 0, 3.7])
    k.span('ceiling', [-8.8, H, -3.7], [4.7, H + 0.12, 3.7])
    wallX(k, 'wall', -3.6, -8.8, 4.7, H, 0.2, [
      [-7.6, -5.8, 1.0, 2.5],
      [0.6, 3.6, 0, 2.7],
    ])
    wallX(k, 'wallOut', -3.705, 0.2, 4.0, H, 0.01, [[0.6, 3.6, 0, 2.7]])
    k.span('wallAccent', [-4.5, 0, -3.5], [0.35, H, -3.49])
    wallZ(k, 'wall', -8.7, -3.7, 3.7, H, 0.2)
    wallZ(k, 'wall', -4.6, -3.7, 3.7, H, 0.2, [[1.2, 2.3, 0, 2.4]])
    wallZ(k, 'wall', 4.6, -3.7, 3.7, H, 0.2)
    k.span('skirt', [0.35, 0, -3.5], [0.6, 0.1, -3.48])
    k.span('skirt', [3.6, 0, -3.5], [4.5, 0.1, -3.48])
    k.span('skirt', [4.48, 0, -3.5], [4.5, 0.1, 3.7])
    k.span('skirt', [-4.5, 0, -3.5], [-4.48, 0.1, 1.2])

    // balcony: sliding door, railing, plants
    k.span('balconyFloor', [0.2, -0.14, -5.4], [4.0, -0.02, -3.7])
    k.span('parapet', [0.2, -0.14, -5.55], [4.0, 0.5, -5.38])
    railingX(k, -5.46, 0.2, 4.0, 1.15)
    k.span('wallOut', [0.0, -0.14, -5.55], [0.2, H, -3.7])
    k.span('wallOut', [4.0, -0.14, -5.55], [4.2, H, -3.7])
    k.span('wallOut', [0.0, H, -5.55], [4.2, H + 0.2, -3.7])
    k.span('wallOut', [0.0, -1.6, -5.55], [4.2, -0.14, -3.7])
    glazingX(k, -3.6, 0.6, 3.6, 2.7, 1.5, 'alu', [2.1, 3.6])
    k.span('glass', [0.7, 0.06, -3.66], [2.2, 2.62, -3.64])
    k.at([0.65, -0.02, -5.0], 0, () => plant(k, 0.7))
    k.at([3.6, -0.02, -5.05], 0, () => plant(k, 0.9, 'potGrey'))
    k.at([1.3, -0.02, -4.4], 0.4, () => chair(k, 'wood'))

    // living: accent wall, sofa, rug, coffee table, lamp, art
    k.at([-2.2, 0, -3.0], 0, () => sofa(k, 2.8))
    k.span('rug', [-3.9, 0, -3.3], [-0.5, 0.012, -0.5])
    k.at([-2.2, 0, -1.55], 0, () => {
      table(k, 1.2, 0.62, 0.42, 'wood', 'woodDark', 0.04)
      books(k, [-0.3, 0.42, 0], 2)
      mug(k, [0.3, 0.42, 0.1])
    })
    k.at([-4.05, 0, -3.1], 0, () => floorLamp(k))
    k.span('woodDark', [-3.2, 1.55, -3.49], [-1.2, 2.6, -3.45])
    k.span('cushion', [-3.12, 1.63, -3.45], [-1.28, 2.52, -3.44])
    k.span('cloth2', [-2.6, 1.8, -3.44], [-1.6, 2.3, -3.435])
    // TV on the partition
    k.span('woodDark', [-4.5, 0, -2.6], [-4.12, 0.5, -0.2])
    k.span('black', [-4.49, 1.0, -2.1], [-4.43, 1.78, -0.7])
    k.span('tvScreen', [-4.43, 1.03, -2.07], [-4.425, 1.75, -0.73])
    k.at([-4.3, 0.5, -0.5], 0, () => plant(k, 0.3, 'potGrey'))
    // dining table + pendant
    k.at([1.6, 0, -0.9], 0, () => {
      table(k, 1.5, 0.9, 0.86, 'wood', 'woodDark')
      for (const [x, z, r] of [[-0.4, 0.75, PI], [0.4, 0.75, PI], [-0.4, -0.75, 0], [0.4, -0.75, 0]] as V3[]) k.at([x, 0, z], r, () => chair(k))
      k.cyl('steel', [0, 0.86, 0], 0.16, 0.06, 16)
    })
    pendant(k, 1.6, -0.9, H, 2.05, 0.25)
    // kitchen run on the right wall
    k.at([4.13, 0, -2.5], -PI / 2, () => {
      counter(k, 1.8, 'granite')
      hob(k, 0.9, 2)
      pressureCooker(k, [-0.16, 0.95, 0])
      k.cyl('chrome', [0.6, 0.9, -0.1], 0.1, 0.2, 12)
      k.span('steel', [-0.45, 1.85, -0.32], [0.45, 2.1, 0.1])
      k.span('cabinet', [-0.9, 1.95, -0.32], [-0.5, 2.6, 0.0])
      k.span('cabinet', [0.5, 1.95, -0.32], [0.9, 2.6, 0.0])
    })
    // entrance door
    k.span('woodDark', [4.44, 0, -1.0], [4.5, 2.4, 0.2])
    k.span('wood', [4.42, 2.4, -1.05], [4.5, 2.48, 0.25])
    k.span('chrome', [4.4, 1.1, 0.0], [4.44, 1.16, 0.14])
    k.span('woodDark', [4.1, 0, 0.35], [4.5, 0.5, 0.95])
    // desk
    k.at([4.12, 0, 1.6], -PI / 2, () => {
      table(k, 1.4, 0.66, 0.86, 'wood', 'blackMatte', 0.04)
      laptop(k, 0.86)
      k.span('black', [-0.35, 1.05, -0.26], [0.35, 1.45, -0.23])
      k.span('screen', [-0.33, 1.07, -0.23], [0.33, 1.43, -0.225])
      k.span('blackMatte', [-0.03, 0.86, -0.27], [0.03, 1.06, -0.24])
      k.cyl('blackMatte', [-0.55, 0.86, -0.1], 0.07, 0.03, 10)
      k.rod('blackMatte', [-0.55, 0.89, -0.1], [-0.5, 1.35, -0.05], 0.012, 4)
      k.cyl('emitShade', [-0.5, 1.25, 0.02], 0.1, 0.12, 12, 0.05)
      books(k, [0.5, 0.86, 0], 2)
    })
    k.at([3.35, 0, 1.6], PI / 2, () => officeChair(k))
    k.at([4.15, 0, 3.1], 0, () => plant(k, 1.2, 'pot', true))
    // workout mat
    k.span('matPurple', [-2.3, 0, 1.0], [-1.5, 0.015, 2.9])
    ceilingFanStatic(k, H, -1.6, -0.6)

    // bedroom (left cutaway)
    k.at([-6.25, 0, -2.3], 0, () => bed(k, 1.8))
    for (const x of [-7.6, -4.9]) k.at([x, 0, -3.15], 0, () => {
      table(k, 0.5, 0.45, 0.55, 'woodDark', 'woodDark')
      k.cyl('emitShade', [0, 0.55, 0], 0.12, 0.26, 12, 0.08)
    })
    k.span('woodDark', [-8.6, 0, -0.4], [-8.0, 2.5, 1.9])
    k.span('chrome', [-8.0, 1.1, 0.7], [-7.97, 1.4, 0.74])
    k.span('chrome', [-8.0, 1.1, 0.78], [-7.97, 1.4, 0.82])
    windowX(k, -3.6, -7.6, -5.8, 1.0, 2.5, 'alu', 0.22)
    k.span('glass', [-7.55, 1.05, -3.61], [-5.85, 2.45, -3.59])
    k.span('cloth2', [-7.95, 0.6, -3.48], [-7.5, 2.7, -3.44])
    k.span('cloth2', [-5.9, 0.6, -3.48], [-5.45, 2.7, -3.44])
    k.span('rug', [-7.4, 0, -1.2], [-5.1, 0.012, 0.4])
    poche(k, -8.8, 4.7, -3.7, 3.7, H + 0.12)
  },
}

// ---------------------------------------------------------------- apartment in a gated society
const APT: RoomDef = {
  kind: 'apartment',
  H: 3.6,
  spots: {
    bed: { pos: [-8.08, 0.05, -2.85], rotY: 0 },
    seat: { pos: [-2.1, 0, -3.15], rotY: 0 },
    desk: { pos: [-4.25, 0, 2.0], rotY: -PI / 2 },
    kitchen: { pos: [3.2, 0, 0.75], rotY: 0 },
    floor: { pos: [-1.0, 0, 1.8], rotY: 0 },
    door: { pos: [4.6, 0, 3.0], rotY: 1.3 },
    balcony: { pos: [4.4, 0, -5.4], rotY: 2.55 },
  },
  key: { pos: [0.2, 3.45, 0.2], target: [-0.6, 0, -0.6], color: '#fff0dc', intensity: 15, angle: 1.35 },
  practicals: [
    { pos: [-4.4, 1.9, -3.4], color: '#ffbf7a', intensity: 5, distance: 7, room: true },
    { pos: [1.2, 2.2, -1.0], color: '#ffc98e', intensity: 4, distance: 6, room: true },
    { pos: [3.2, 2.3, 1.6], color: '#ffd7a2', intensity: 4, distance: 6, room: true },
    { pos: [-9.0, 1.3, -3.5], color: '#ffb066', intensity: 3, distance: 5 },
  ],
  hemi: ['#a4b4dc', '#2c2622', 0.3],
  moon: 0.6,
  backdrop: { pos: [0, 10, -46], size: [160, 64] },
  cam: { pos: [-0.8, 3.3, 9.8], look: [-0.5, 1.5, -2.0] },
  build(k) {
    const H = this.H
    k.span('floor', [-10.0, -0.1, -4.0], [5.5, 0, 4.2])
    k.span('ceiling', [-10.2, H, -4.2], [5.7, H + 0.12, 4.2])
    wallX(k, 'wall', -4.1, -10.2, 5.7, H, 0.2, [
      [-9.6, -8.6, 0.5, 3.0],
      [-5.4, 5.4, 0, 3.3],
    ])
    k.span('ceiling', [-5.5, 3.3, -4.2], [5.5, H, -4.0])
    wallZ(k, 'wall', -10.1, -4.2, 4.2, H, 0.2)
    wallZ(k, 'wall', -5.6, -4.2, 4.2, H, 0.2, [[0.4, 1.4, 0, 2.5]])
    wallZ(k, 'wall', 5.6, -4.2, 4.2, H, 0.2)
    k.span('wallAccent', [-5.5, 0, -3.4], [-5.47, H, 0.2])
    k.span('skirt', [5.48, 0, -4.0], [5.5, 0.08, 4.2])
    k.span('skirt', [-5.5, 0, 0.2], [-5.48, 0.08, 0.4])

    // glass wall + deck with glass railing
    glazingX(k, -4.1, -5.4, 5.4, 3.3, 1.8, 'alu', [3.6, 5.4])
    k.span('balconyFloor', [-5.6, -0.14, -6.3], [5.6, -0.02, -4.2])
    k.span('wallOut', [-5.6, -1.8, -6.3], [5.6, -0.14, -4.2])
    k.span('wallOut', [-5.8, H, -6.4], [5.8, H + 0.25, -4.2])
    railingX(k, -6.2, -5.6, 5.6, 1.15, 'alu', true)
    k.at([-4.8, -0.02, -5.6], 0, () => plant(k, 1.0, 'potGrey', true))
    k.at([1.2, -0.02, -5.7], 0, () => plant(k, 0.7, 'potGrey'))
    for (const x of [-2.6, -1.4]) k.at([x, -0.02, -5.3], PI + (x + 2) * 0.4, () => chair(k, 'wood'))

    // living
    k.at([-2.5, 0, -3.3], 0, () => sofa(k, 3.4))
    k.at([-4.6, 0, -1.9], PI / 2, () => sofa(k, 1.6))
    k.span('rug', [-4.6, 0, -3.0], [-0.4, 0.012, 0.2])
    k.at([-2.4, 0, -1.6], 0, () => {
      table(k, 1.4, 0.8, 0.4, 'woodDark', 'chrome', 0.05)
      books(k, [0.3, 0.4, 0], 3)
    })
    k.at([-0.4, 0, -3.6], 0, () => floorLamp(k, 1.9))
    // TV on the wood-panelled partition
    k.span('woodDark', [-5.5, 0.35, -2.8], [-5.15, 0.6, -0.4])
    k.span('black', [-5.47, 1.05, -2.4], [-5.42, 2.0, -0.8])
    k.span('tvScreen', [-5.42, 1.08, -2.37], [-5.415, 1.97, -0.83])
    k.at([-5.0, 0, 3.6], 0, () => plant(k, 1.4, 'potGrey', true))
    // dining
    k.at([1.2, 0, -1.0], 0, () => {
      roundTable(k, 0.65, 0.86)
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * PI * 2 + PI / 4
        k.at([Math.sin(a) * 0.85, 0, Math.cos(a) * 0.85], a + PI, () => chair(k, 'wood', 'sofa'))
      }
    })
    pendant(k, 1.2, -1.0, H, 2.15, 0.3)
    // kitchen: wall run + island with stools
    k.at([5.18, 0, -1.0], -PI / 2, () => {
      counter(k, 4.0, 'counter')
      k.span('cabinet', [-2.0, 1.95, -0.33], [2.0, 2.8, 0.02])
      k.span('steel', [-0.4, 1.75, -0.33], [0.4, 1.95, 0.1])
      k.cyl('chrome', [1.4, 0.9, -0.1], 0.1, 0.22, 12)
    })
    k.span('steel', [4.85, 0, 1.2], [5.5, 2.4, 2.1])
    k.span('blackMatte', [4.84, 0.1, 1.64], [4.85, 2.3, 1.66])
    k.at([3.2, 0, 1.6], 0, () => {
      counter(k, 2.2, 'counter', 'cabinet', 0.94)
      k.span('counter', [-1.12, 0.9, 0.3], [1.12, 0.94, 0.5])
      k.at([0, 0, 0], PI, () => hob(k, 0.94, 2))
      pressureCooker(k, [-0.2, 0.99, 0])
      for (const x of [-0.7, 0, 0.7]) {
        k.cyl('chrome', [x, 0, 0.75], 0.02, 0.62, 6)
        k.cyl('woodDark', [x, 0.62, 0.75], 0.18, 0.06, 14)
        k.cyl('chrome', [x, 0, 0.75], 0.16, 0.02, 12)
      }
    })
    pendant(k, 2.6, 1.6, H, 2.3, 0.16)
    pendant(k, 3.8, 1.6, H, 2.3, 0.16)
    // entrance door
    k.span('woodDark', [5.44, 0, 2.6], [5.5, 2.5, 3.8])
    k.span('chrome', [5.4, 1.1, 2.7], [5.44, 1.16, 2.86])
    // desk
    k.at([-4.95, 0, 2.0], PI / 2, () => {
      table(k, 1.5, 0.7, 0.86, 'woodDark', 'chrome', 0.05)
      laptop(k, 0.86)
      k.span('black', [-0.4, 1.05, -0.28], [0.4, 1.5, -0.25])
      k.span('screen', [-0.38, 1.07, -0.25], [0.38, 1.48, -0.245])
      k.span('blackMatte', [-0.03, 0.86, -0.29], [0.03, 1.06, -0.26])
      k.cyl('emitShade', [0.6, 0.86, -0.15], 0.06, 0.4, 10, 0.06)
    })
    k.at([-4.25, 0, 2.0], -PI / 2, () => officeChair(k))
    k.at([-5.36, 2.75, -1.6], PI / 2, () => splitAC(k))
    k.span('mat', [-1.4, 0, 0.9], [-0.6, 0.015, 2.8])

    // bedroom
    k.at([-7.6, 0, -2.9], 0, () => bed(k, 2.0, { head: 'wallAccent' }))
    for (const x of [-9.1, -6.1]) k.at([x, 0, -3.6], 0, () => {
      table(k, 0.55, 0.45, 0.55, 'woodDark', 'woodDark')
      k.cyl('emitShade', [0, 0.55, 0], 0.12, 0.3, 12, 0.08)
    })
    windowX(k, -4.1, -9.6, -8.6, 0.5, 3.0, 'alu', 0.22)
    k.span('glass', [-9.55, 0.55, -4.11], [-8.65, 2.95, -4.09])
    k.span('rug', [-9.0, 0, -1.8], [-6.2, 0.012, 0.0])
    k.span('woodDark', [-10.0, 0, 0.6], [-9.4, 2.6, 3.4])
    poche(k, -10.2, 5.7, -4.2, 4.2, H + 0.12)
  },
}

// ---------------------------------------------------------------- the villa off Sarjapur Road
const VILLA: RoomDef = {
  kind: 'villa',
  H: 6.4,
  spots: {
    bed: { pos: [-9.55, 0.05, -3.25], rotY: 0 },
    seat: { pos: [-1.4, 0, -2.65], rotY: 0 },
    desk: { pos: [-5.15, 0, 2.4], rotY: -PI / 2 },
    kitchen: { pos: [1.8, 0, 0.75], rotY: 0 },
    floor: { pos: [-0.4, 0, 2.6], rotY: 0 },
    door: { pos: [4.9, 0, 3.4], rotY: 1.2 },
    balcony: { pos: [3.2, 0, -5.6], rotY: 2.6 },
  },
  key: { pos: [0.5, 5.9, 0.8], target: [-0.6, 0, -0.5], color: '#ffe7c8', intensity: 60, angle: 1.0 },
  practicals: [
    { pos: [-6.0, 5.6, -1.0], color: '#ffb871', intensity: 10, distance: 12, room: true },
    { pos: [5.6, 5.6, -1.0], color: '#ffb871', intensity: 10, distance: 12, room: true },
    { pos: [1.8, 2.5, 1.6], color: '#ffd29c', intensity: 5, distance: 6, room: true },
    { pos: [-2.0, -0.2, -7.0], color: '#3fc9d9', intensity: 4, distance: 6 },
  ],
  hemi: ['#a4b4dc', '#2c2622', 0.4],
  moon: 0.6,
  backdrop: { pos: [0, 12, -50], size: [180, 72] },
  cam: { pos: [-0.8, 4.2, 11.5], look: [-0.6, 2.2, -2.0] },
  build(k) {
    const H = this.H
    const HB = 3.6
    k.span('floor', [-11.4, -0.1, -4.5], [6.5, 0, 4.6])
    k.span('ceiling', [-6.6, H, -4.7], [6.7, H + 0.15, 4.6])
    k.span('ceiling', [-11.6, HB, -4.7], [-6.7, HB + 0.15, 4.6])
    // walls
    wallX(k, 'wall', -4.6, -11.6, 6.7, H, 0.2, [
      [-11.2, -10.0, 0.5, 3.0],
      [-6.4, 6.4, 0, 6.2],
    ])
    k.span('wallOut', [-11.6, HB, -4.7], [-6.7, H, -4.5]) // above the bedroom (outside)
    wallZ(k, 'wall', -11.5, -4.7, 4.6, HB, 0.2)
    wallZ(k, 'wall', -6.6, -4.7, 4.6, H, 0.2, [[0.6, 1.8, 0, 2.6]])
    k.span('wallAccent', [-6.5, 0, -4.5], [-6.46, H, 0.6])
    k.span('wallAccent', [-6.5, 2.6, 0.6], [-6.46, H, 1.8])
    k.span('wallAccent', [-6.5, 0, 1.8], [-6.46, H, 4.6])
    wallZ(k, 'wall', 6.6, -4.7, 4.6, H, 0.2)
    // cove lighting
    k.span('emitWarm', [-6.45, H - 0.42, -4.4], [-6.4, H - 0.38, 4.5])
    k.span('emitWarm', [6.4, H - 0.42, -4.4], [6.45, H - 0.38, 4.5])
    k.span('woodDark', [-6.5, H - 0.38, -4.5], [-6.2, H - 0.3, 4.5])
    k.span('woodDark', [6.2, H - 0.38, -4.5], [6.5, H - 0.3, 4.5])
    // tall glazing + terrace with a pool strip
    glazingX(k, -4.6, -6.4, 6.4, 6.2, 1.6, 'woodDark', [3.2, 4.8])
    k.span('woodDark', [-6.4, 3.1, -4.66], [6.4, 3.2, -4.54])
    k.span('balconyFloor', [-6.6, -0.16, -8.2], [6.6, -0.02, -4.7])
    k.span('wallOut', [-6.6, -2, -8.2], [6.6, -0.16, -4.7])
    k.span('emitPool', [-6.0, -0.08, -7.7], [1.0, -0.05, -6.5])
    k.span('offWhite', [-6.2, -0.05, -7.9], [1.2, 0.0, -7.7])
    k.span('offWhite', [-6.2, -0.05, -6.5], [1.2, 0.0, -6.3])
    railingX(k, -8.1, -6.6, 6.6, 1.15, 'alu', true)
    k.at([2.6, -0.02, -7.4], 0, () => plant(k, 1.2, 'potGrey', true))
    k.at([5.6, -0.02, -7.4], 0, () => plant(k, 1.0, 'potGrey', true))
    k.at([4.6, -0.02, -6.2], PI + 0.3, () => chair(k, 'wood'))
    // floating staircase to the landing
    for (let i = 0; i < 10; i++) k.span('woodDark', [5.3, 0.32 * (i + 1) - 0.08, 1.6 - i * 0.44], [6.45, 0.32 * (i + 1), 2.06 - i * 0.44])
    k.span('woodDark', [3.2, 3.12, -4.4], [6.45, 3.3, -2.8])
    railingX(k, -2.75, 3.2, 6.4, 4.35, 'alu', true)
    k.span('glass', [5.25, 0.3, -2.8], [5.27, 4.2, 2.0])
    // living
    k.at([-1.8, 0, -3.1], 0, () => sofa(k, 3.8))
    k.at([-4.6, 0, -1.6], PI / 2 - 0.3, () => sofa(k, 1.2))
    k.span('rug', [-4.6, 0, -3.4], [0.8, 0.012, 0.4])
    k.at([-1.8, 0, -1.4], 0, () => {
      table(k, 1.8, 0.9, 0.38, 'woodDark', 'woodDark', 0.08)
      books(k, [0.5, 0.38, 0], 3)
      k.cyl('pot', [-0.4, 0.38, 0], 0.12, 0.2, 12)
    })
    k.at([-5.6, 0, -3.8], 0, () => plant(k, 2.2, 'potGrey', true))
    k.at([0.7, 0, -3.8], 0, () => floorLamp(k, 2.0))
    // art on the plaster wall above the stairs side
    k.span('woodDark', [6.36, 4.3, -1.2], [6.4, 5.7, 1.2])
    k.span('cushion', [6.34, 4.36, -1.12], [6.36, 5.64, 1.12])
    // kitchen island
    k.at([1.8, 0, 1.6], 0, () => {
      counter(k, 2.8, 'counter', 'cabinet', 0.94)
      k.span('counter', [-1.42, 0.9, 0.3], [1.42, 0.94, 0.52])
      k.at([0, 0, 0], PI, () => hob(k, 0.94, 2))
      pressureCooker(k, [-0.2, 0.99, 0])
      for (const x of [-0.9, 0, 0.9]) {
        k.cyl('chrome', [x, 0, 0.78], 0.02, 0.62, 6)
        k.cyl('woodDark', [x, 0.62, 0.78], 0.18, 0.06, 14)
      }
    })
    for (const x of [1.0, 1.8, 2.6]) pendant(k, x, 1.6, H, 2.45, 0.13)
    // pivot door
    k.span('woodDark', [6.42, 0, 2.6], [6.5, 3.4, 4.2])
    k.span('chrome', [6.38, 0.9, 2.75], [6.42, 2.3, 2.8])
    // study nook
    k.at([-5.85, 0, 2.4], PI / 2, () => {
      table(k, 1.6, 0.7, 0.86, 'woodDark', 'woodDark', 0.06)
      laptop(k, 0.86)
      k.cyl('emitShade', [0.65, 0.86, -0.15], 0.06, 0.4, 10, 0.06)
      books(k, [-0.55, 0.86, -0.05], 3)
    })
    k.at([-5.15, 0, 2.4], -PI / 2, () => officeChair(k))
    k.span('mat', [-0.8, 0, 1.6], [0.0, 0.015, 3.5])

    // bedroom (left, single height)
    k.at([-9.05, 0, -3.3], 0, () => bed(k, 2.1, { head: 'wallAccent', frame: 'woodDark' }))
    for (const x of [-10.65, -7.45]) k.at([x, 0, -4.05], 0, () => {
      table(k, 0.5, 0.4, 0.55, 'woodDark', 'woodDark')
      k.cyl('emitShade', [0, 0.55, 0], 0.12, 0.3, 12, 0.08)
    })
    windowX(k, -4.6, -11.2, -10.0, 0.5, 3.0, 'woodDark', 0.22)
    k.span('glass', [-11.15, 0.55, -4.61], [-10.05, 2.95, -4.59])
    k.span('rug', [-10.4, 0, -2.0], [-7.6, 0.012, 0.0])
    poche(k, -11.6, 6.7, -4.7, 4.6, H + 0.15)
    k.span('poche', [-11.6, HB + 0.15, -4.5], [-6.7, H + 0.15, 4.6])
  },
}

export const ROOMS: Record<HomeKind, RoomDef> = { pg: PG, flat: FLAT, apartment: APT, villa: VILLA }

/**
 * The buildings of the places you can walk into (PLACE_GEO with a footprint): each kind gets its own recognisable
 * building in its lot (a chai stall, a darshini, a glass café, the mall, the red heritage library, a petrol
 * forecourt, the bus stand…), with a name board, a lit entrance at the door and a door mat.
 *
 * Geometry goes into the per-chunk meshes through a ChunkSink; the names (drei Text) and the glowing door markers
 * are drawn by Places.tsx from PLACE_SIGNS / PLACE_DOORS computed here.
 * Solid places are blocked by their whole lot (plan:places); open ones (petrol, bus stand) register their own
 * small colliders here.
 */
import { PLACE_BY_ID } from '../../game/places'
import { hashStr, mulberry32 } from '../../game/rng'
import { Batch, mix, rgb, shade } from './batch'
import { addTank, type BoxSpec } from './buildings'
import type { ChunkSink } from './chunks'
import { FK, GS, MAT } from './cityMats'
import { MASK, setGroup, type Shape } from './collide'
import { LAYER } from './layers'
import { autoRickshaw, bench } from './models'
import { PLACE_GEO, RENTALS, type PlaceGeo, type Rect, type RentalStand } from './plan'
import { signUV } from './signs'

export interface PlaceSign {
  id: string
  text: string
  x: number
  y: number
  z: number
  ry: number
  size: number
  color: string
  font: 'display' | 'sans'
  maxWidth: number
}

export interface PlaceDoor {
  id: string
  x: number
  z: number
  color: string
}

export const PLACE_SIGNS: PlaceSign[] = []
export const PLACE_DOORS: PlaceDoor[] = []

// ------------------------------------------------------------------ frames

interface Ctx {
  p: PlaceGeo
  L: Rect
  /** frame: origin at the middle of the front edge, +z out toward the road, x along the frontage */
  ox: number
  oz: number
  ry: number
  W: number
  D: number
  /** door x in the frame */
  dx: number
  b: Batch
  sink: ChunkSink
  rand: () => number
  seed: number
  cols: Shape[]
}

function makeCtx(p: PlaceGeo, sink: ChunkSink): Ctx {
  const L = p.lot!
  const cx = (L.x0 + L.x1) / 2
  const cz = (L.z0 + L.z1) / 2
  let ox = cx
  let oz = cz
  let ry = 0
  let W = L.x1 - L.x0
  let D = L.z1 - L.z0
  if (p.face === 's') oz = L.z1
  else if (p.face === 'n') ((oz = L.z0), (ry = Math.PI))
  else {
    W = L.z1 - L.z0
    D = L.x1 - L.x0
    if (p.face === 'e') ((ox = L.x1), (ry = Math.PI / 2))
    else ((ox = L.x0), (ry = -Math.PI / 2))
  }
  const c = Math.cos(ry)
  const s = Math.sin(ry)
  const ddx = p.x - ox
  const ddz = p.z - oz
  const dx = c * ddx - s * ddz
  const b = sink.kit(cx, cz)
  b.frame(ox, 0, oz, ry)
  // a clean paved base under the whole lot
  if (p.solid) b.box(MAT.pavers, '#cfc6b6', W, 0.03, D, 0, 0.015, -D / 2, { uv: 2 })
  return { p, L, ox, oz, ry, W, D, dx, b, sink, rand: mulberry32(hashStr('place:' + p.id)), seed: (hashStr(p.id) % 1000) / 1000, cols: [] }
}

function toW(c: Ctx, x: number, z: number): [number, number] {
  const cs = Math.cos(c.ry)
  const sn = Math.sin(c.ry)
  return [c.ox + cs * x + sn * z, c.oz - sn * x + cs * z]
}

function wrect(c: Ctx, x0: number, x1: number, z0: number, z1: number): Rect {
  const [ax, az] = toW(c, x0, z0)
  const [bx, bz] = toW(c, x1, z1)
  return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) }
}

interface FacOpts {
  kind?: number
  tint: string | [number, number, number]
  layer?: number
  floorH?: number
  groundH?: number
  topY?: number
  gs?: number
  roof?: boolean
  /** sides (in the frame: 'back', 'left', 'right') drawn without windows */
  blind?: boolean
}

/** A facade-material box given in the frame. */
function fac(c: Ctx, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, o: FacOpts) {
  const r = wrect(c, x0, x1, z0, z1)
  const spec: BoxSpec = {
    ...r,
    y0,
    y1,
    kind: o.kind ?? FK.plain,
    front: c.p.face,
    gs: o.gs ?? GS.none,
    floorH: o.floorH ?? 3.2,
    groundH: o.groundH ?? y0,
    topY: o.topY ?? y1 - 0.8,
    seed: c.seed,
    tint: typeof o.tint === 'string' ? rgb(o.tint) : o.tint,
    layer: o.layer ?? LAYER.plaster,
    roof: o.roof ?? true,
  }
  if (o.blind) spec.plain = { n: true, s: true, e: true, w: true, [c.p.face]: false }
  c.sink.box(spec)
}

function fontSize(text: string, w: number, h: number, display: boolean) {
  const per = display ? 0.62 : 0.66
  return Math.min(h * 0.62, (w * 0.9) / Math.max(4, text.length * per))
}

/** A painted name board in the frame with the place's name in 3D text on it. */
function board(c: Ctx, text: string, x: number, y: number, z: number, w: number, h: number, bg: string, fg: string, font: 'display' | 'sans' = 'display', frameCol = '#2a2522') {
  c.b.box(MAT.paint, frameCol, w + 0.14, h + 0.14, 0.1, x, y, z - 0.02)
  c.b.box(MAT.lightbox, bg, w, h, 0.06, x, y, z + 0.03)
  label(c, text, x, y, z + 0.07, w, h, fg, font)
}

function label(c: Ctx, text: string, x: number, y: number, z: number, w: number, h: number, fg: string, font: 'display' | 'sans' = 'display', ry = 0) {
  const [wx, wz] = toW(c, x, z)
  PLACE_SIGNS.push({ id: c.p.id, text, x: wx, y, z: wz, ry: c.ry + ry, size: fontSize(text, w, h, font === 'display'), color: fg, font, maxWidth: w * 0.96 })
}

/** Lit doorway (frame, warm light, threshold) in a wall at z, and a mat on the ground in front. */
function doorway(c: Ctx, x: number, z: number, w = 1.6, h = 2.5, frameCol = '#4a3a2c', glass = false) {
  const b = c.b
  b.box(MAT.wood, frameCol, w + 0.3, 0.16, 0.14, x, h + 0.08, z + 0.05)
  for (const s of [-1, 1]) b.box(MAT.wood, frameCol, 0.15, h, 0.14, x + (s * (w + 0.15)) / 2, h / 2, z + 0.05)
  b.quad(glass ? MAT.glassLit : MAT.interior, glass ? '#ffe2b8' : '#ffd9a0', w, h, x, h / 2, z + 0.02)
  b.box(MAT.stone, '#8f8a86', w + 0.4, 0.06, 0.5, x, 0.03, z + 0.25)
}

function doorMat(c: Ctx, x: number, z: number, col = '#7a2a22') {
  c.b.box(MAT.fabric, col, 1.3, 0.025, 0.75, x, 0.0125, z)
  c.b.box(MAT.fabric, shade(col, 1.4), 1.0, 0.03, 0.5, x, 0.015, z)
}

function door(c: Ctx) {
  const def = PLACE_BY_ID[c.p.id]
  PLACE_DOORS.push({ id: c.p.id, x: c.p.x, z: c.p.z, color: def?.color ?? '#ffd166' })
}

function tanks(c: Ctx, y: number, n: number) {
  const b = c.b
  b.unframe()
  for (let i = 0; i < n; i++) {
    const [x, z] = toW(c, (i - (n - 1) / 2) * 1.6 + (c.seed - 0.5) * 2, -c.D + 1.4)
    addTank(b, x, y, z, 1)
  }
  b.frame(c.ox, 0, c.oz, c.ry)
}

function tubeLights(c: Ctx, x0: number, x1: number, y: number, z: number) {
  for (let x = x0; x <= x1; x += 2.2) c.b.box(MAT.neon, '#f4fbff', 1.1, 0.05, 0.08, x, y, z)
}

// ------------------------------------------------------------------ the shop-type building

interface ShopOpts {
  floors: number
  gH?: number
  fH?: number
  kind?: number
  tint: string
  layer?: number
  rec?: number
  front: 'open' | 'glass'
  bg: string
  fg: string
  font?: 'display' | 'sans'
  name?: string
  interior: string
  awning?: string
  roof?: 'flat' | 'tile'
  pillars?: string
}

/** Ground floor set back under the upper floors (a deep shop recess you see into), name board over it. */
function shop(c: Ctx, o: ShopOpts) {
  const b = c.b
  const { W, D } = c
  const gH = o.gH ?? 4
  const fH = o.fH ?? 3.1
  const rec = o.rec ?? 1.8
  const h = gH + (o.floors - 1) * fH + (o.roof === 'tile' ? 0 : 0.9)
  const tint = o.tint
  // back part of the ground floor, and the upper floors over the whole lot
  fac(c, -W / 2, W / 2, -D, -rec, 0, gH, { tint, layer: o.layer, roof: o.floors === 1 && o.roof !== 'tile', topY: 0 })
  if (o.floors > 1)
    fac(c, -W / 2, W / 2, -D, 0, gH, h, { kind: o.kind ?? FK.resi, tint, layer: o.layer, floorH: fH, groundH: gH, topY: h - (o.roof === 'tile' ? 0.3 : 1.2), roof: o.roof !== 'tile' })
  else b.box(MAT.concrete, shade(tint, 0.85), W + 0.3, 0.22, rec + 0.6, 0, gH + 0.11, -rec / 2 + 0.3)
  if (o.roof === 'tile') {
    const top = o.floors > 1 ? h : gH
    b.prism(MAT.rooftile, mix('#b4553a', '#7a3a2a', c.rand() * 0.5), D + 1.2, D * 0.3, W + 0.6, 0, top, -D / 2, { ry: Math.PI / 2, uv: 2, ends: false })
    b.prism(MAT.plaster, tint, D, D * 0.28, W, 0, top, -D / 2, { ry: Math.PI / 2, uv: 2 })
  }
  // the recess: floor step, end pillars, soffit, lit back wall, tube lights
  b.box(MAT.tiles, '#d9d2c2', W - 0.1, 0.14, rec, 0, 0.07, -rec / 2, { uv: 0.8 })
  for (const s of [-1, 1]) b.box(MAT.plaster, o.pillars ?? shade(tint, 0.92), 0.45, gH, rec + 0.05, s * (W / 2 - 0.225), gH / 2, -rec / 2, { uv: 2 })
  b.box(MAT.concrete, shade(tint, 0.88), W, 0.35, rec, 0, gH - 0.175, -rec / 2, { uv: 2 })
  b.quad(MAT.interior, o.interior, W - 0.9, gH - 1.15, 0, 0.14 + (gH - 1.15) / 2, -rec + 0.015)
  tubeLights(c, -W / 2 + 1.4, W / 2 - 1.4, gH - 0.38, -rec / 2)
  // name board across the front
  const bh = Math.min(1.0, gH * 0.24)
  board(c, o.name ?? (PLACE_BY_ID[c.p.id]?.name ?? c.p.id).toUpperCase(), 0, gH - 0.08 - bh / 2, 0.1, W - 0.7, bh, o.bg, o.fg, o.font)
  if (o.front === 'glass') {
    // glass shopfront with a door gap at the entrance
    const z = -0.35
    const y0 = 0.14
    const gh = gH - 0.35 - y0 - 0.05
    const segs: [number, number][] = []
    const a = -W / 2 + 0.45
    const e = W / 2 - 0.45
    if (c.dx - 0.85 > a) segs.push([a, c.dx - 0.85])
    if (c.dx + 0.85 < e) segs.push([c.dx + 0.85, e])
    for (const [s0, s1] of segs) {
      b.box(MAT.glassLit, '#ffe6c4', s1 - s0, gh, 0.04, (s0 + s1) / 2, y0 + gh / 2, z)
      for (let x = s0; x <= s1 + 0.01; x += Math.max(0.9, (s1 - s0) / Math.max(1, Math.round((s1 - s0) / 1.6)))) b.box(MAT.steel, '#3c4044', 0.06, gh, 0.08, x, y0 + gh / 2, z)
      b.box(MAT.steel, '#3c4044', s1 - s0, 0.06, 0.08, (s0 + s1) / 2, y0 + 2.3, z)
    }
    b.box(MAT.steel, '#3c4044', 1.7, 0.08, 0.1, c.dx, y0 + 2.4, z)
  } else {
    // open counter on the side away from the door
    const cw = Math.min(W - 3, Math.max(1.6, W * 0.45))
    const cx = c.dx > 0 ? -W / 2 + 0.6 + cw / 2 : W / 2 - 0.6 - cw / 2
    b.box(MAT.tiles, '#e9e4d8', cw, 1.0, 0.6, cx, 0.64, -0.55, { uv: 0.6 })
    b.box(MAT.steel, '#c9ccd0', cw + 0.06, 0.04, 0.66, cx, 1.16, -0.55)
  }
  if (o.awning) {
    b.quad(MAT.awning, o.awning, W - 0.4, 1.4, 0, gH - 1.05, 0.55, { rx: -1.0, uv: [0, 0, (W - 0.4) / 1.6, 1], double: true })
    b.box(MAT.awning, o.awning, W - 0.4, 0.22, 0.02, 0, gH - 1.45, 1.12, { uv: [1.6, 1] })
  }
  doorMat(c, c.dx, 0.55)
  if (o.floors > 1 && o.roof !== 'tile') tanks(c, h - 0.9, W > 9 ? 2 : 1)
  return { gH, h, rec }
}

// ------------------------------------------------------------------ small props

function glassJars(c: Ctx, x: number, y: number, z: number, n: number) {
  const cols = ['#e8b02a', '#d2461c', '#f0d9a0', '#a35b2a', '#7cb342']
  for (let i = 0; i < n; i++) {
    c.b.cyl(MAT.glass, '#d6e4ea', 0.11, 0.11, 0.26, 8, x + (i - (n - 1) / 2) * 0.26, y + 0.13, z)
    c.b.cyl(MAT.paint, cols[i % cols.length], 0.09, 0.09, 0.16, 8, x + (i - (n - 1) / 2) * 0.26, y + 0.09, z)
    c.b.cyl(MAT.paint, '#c8102e', 0.08, 0.08, 0.04, 8, x + (i - (n - 1) / 2) * 0.26, y + 0.28, z)
  }
}

function hangingPackets(c: Ctx, x0: number, x1: number, y: number, z: number) {
  const cols = ['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#457b9d', '#ffb703']
  let i = 0
  for (let x = x0; x <= x1; x += 0.22, i++) {
    c.b.box(MAT.paint, '#d9d9d9', 0.01, 0.9, 0.01, x, y - 0.45, z)
    for (let k = 0; k < 4; k++) c.b.box(MAT.gloss, cols[(i + k) % cols.length], 0.16, 0.18, 0.02, x, y - 0.15 - k * 0.21, z + 0.02)
  }
}

function standingTable(c: Ctx, x: number, z: number) {
  c.b.cyl(MAT.steel, '#b9bec2', 0.05, 0.05, 1.0, 6, x, 0.64, z)
  c.b.cyl(MAT.steel, '#d4d8db', 0.38, 0.38, 0.04, 12, x, 1.15, z)
  c.b.cyl(MAT.steel, '#9fa4a8', 0.25, 0.3, 0.05, 10, x, 0.165, z)
}

function plant(c: Ctx, x: number, z: number, s = 1) {
  c.b.cyl(MAT.paint, '#9b5a3c', 0.25 * s, 0.18 * s, 0.45 * s, 8, x, 0.225 * s, z)
  c.b.sphere(MAT.leaf, mix('#3f7a3a', '#6a9a3a', c.rand()), 0.42 * s, x, 0.75 * s, z, { w: 7, h: 5 })
}

function figure(c: Ctx, x: number, z: number, col: string, seated = false) {
  const by = seated ? 0.75 : 1.05
  c.b.box(MAT.fabric, col, 0.42, seated ? 0.55 : 0.75, 0.24, x, by, z)
  c.b.sphere(MAT.fabric, '#6b4a35', 0.14, x, by + (seated ? 0.43 : 0.53), z, { w: 7, h: 5 })
  if (!seated) for (const s of [-1, 1]) c.b.box(MAT.fabric, '#2d3240', 0.16, 0.7, 0.18, x + s * 0.11, 0.35, z)
}

// ------------------------------------------------------------------ per-kind buildings

type Builder = (c: Ctx) => void

const B: Record<string, Builder> = {
  chai(c) {
    shop(c, { floors: 2, gH: 3.7, tint: '#e9c98f', front: 'open', bg: '#fff1c9', fg: '#8c2f2a', interior: '#f0b070', awning: '#2f8a3a', rec: 2.2 })
    const b = c.b
    // the brass kettle on its stove, glass jars, packets, a bench outside
    const cx = c.dx > 0 ? -c.W / 2 + 1.5 : c.W / 2 - 1.5
    b.cyl(MAT.steel, '#3a3a3a', 0.25, 0.25, 0.3, 10, cx, 1.31, -0.55)
    b.cyl(MAT.chrome, '#d9a54a', 0.18, 0.24, 0.42, 10, cx, 1.67, -0.55)
    b.cyl(MAT.chrome, '#d9a54a', 0.05, 0.05, 0.3, 6, cx + 0.25, 1.7, -0.55, { rz: 0.9 })
    glassJars(c, cx > 0 ? cx - 1.1 : cx + 1.1, 1.16, -0.45, 4)
    hangingPackets(c, -c.W / 2 + 0.8, c.W / 2 - 0.8, 3.2, -1.6)
    for (let i = 0; i < 5; i++) b.cyl(MAT.glass, '#f2e4c8', 0.035, 0.03, 0.09, 6, cx - 0.6 + i * 0.12, 1.22, -0.35)
    figure(c, cx, -1.3, '#e8e0d0')
  },
  darshini(c) {
    shop(c, { floors: 3, gH: 4.2, tint: '#f2e2b6', front: 'open', bg: '#1f6b3c', fg: '#ffe9a8', interior: '#ffd9a0', rec: 3.2, kind: FK.oldhouse })
    // standing tables inside, a menu board, steel counter with tumblers
    for (const [x, z] of [
      [-c.W / 2 + 2.2, -1.2],
      [-c.W / 2 + 4.0, -2.2],
      [c.W / 2 - 2.2, -1.4],
      [c.W / 2 - 4.2, -2.3],
    ])
      if (Math.abs(x - c.dx) > 1.2) standingTable(c, x, z)
    c.b.box(MAT.paint, '#20302a', 2.6, 1.3, 0.05, c.dx > 0 ? -c.W / 4 : c.W / 4, 2.6, -3.15)
    c.b.box(MAT.paint, '#f3e6c4', 2.3, 1.05, 0.02, c.dx > 0 ? -c.W / 4 : c.W / 4, 2.6, -3.12)
    figure(c, c.W / 2 - 3, -2.6, '#f2f2f2')
    figure(c, -c.W / 2 + 3, -1.8, '#3a6db3')
  },
  thirdplace(c) {
    shop(c, { floors: 2, gH: 4.2, tint: '#3b3a38', layer: LAYER.concrete, kind: FK.office, front: 'glass', bg: '#efe6d6', fg: '#2b2220', font: 'sans', name: 'THIRD PLACE CAFE', interior: '#ffcf96', rec: 1.6, pillars: '#7a5a3a' })
    // wooden slats over the front, plants, tables seen through the glass
    for (let x = -c.W / 2 + 0.6; x < c.W / 2 - 0.4; x += 0.35) c.b.box(MAT.wood, '#8a5a32', 0.12, 1.0, 0.1, x, 5.0, 0.06, { uv: 1 })
    plant(c, -c.W / 2 + 0.9, -0.9)
    plant(c, c.W / 2 - 0.9, -0.9)
    for (const x of [-3, 2.5]) if (Math.abs(x - c.dx) > 1.5) {
      c.b.cyl(MAT.wood, '#6b4a30', 0.4, 0.4, 0.05, 12, x, 0.9, -1.2)
      c.b.cyl(MAT.steel, '#222222', 0.04, 0.04, 0.75, 6, x, 0.5, -1.2)
      figure(c, x - 0.55, -1.2, '#c66a3a', true)
    }
  },
  biryani(c) {
    shop(c, { floors: 2, gH: 4.0, tint: '#e7d3a8', front: 'open', bg: '#14532d', fg: '#ffd166', interior: '#ffc886', awning: '#7a2d1a', rec: 2.4 })
    // the big copper handi sealed with dough on a wood fire
    const x = c.dx > 0 ? -c.W / 2 + 1.8 : c.W / 2 - 1.8
    c.b.cyl(MAT.brick, '#8a4a32', 0.7, 0.75, 0.5, 10, x, 0.39, 0.45)
    c.b.sphere(MAT.chrome, '#b8673a', 0.62, x, 1.05, 0.45, { sy: 0.75, w: 12, h: 6 })
    c.b.cyl(MAT.fabric, '#e8d8b0', 0.42, 0.42, 0.12, 10, x, 1.52, 0.45)
    c.b.sphere(MAT.neon, '#ff7a1a', 0.25, x, 0.66, 0.45, { sy: 0.5, w: 6, h: 3 })
    for (let i = 0; i < 4; i++) {
      const tx = -c.W / 2 + 2 + i * 2.6
      if (Math.abs(tx - c.dx) < 1.3) continue
      c.b.box(MAT.steel, '#c9ccd0', 1.2, 0.05, 0.7, tx, 0.85, -1.7)
      figure(c, tx, -2.1, ['#2a9d8f', '#e9c46a', '#d2461c', '#457b9d'][i], true)
    }
    c.cols.push({ t: 'circle', ...xz(c, x, 0.45), r: 0.75, mask: MASK.walk })
  },
  juice(c) {
    shop(c, { floors: 2, gH: 3.7, tint: '#f6d06a', front: 'open', bg: '#f3722c', fg: '#ffffff', font: 'sans', interior: '#fff0c0', rec: 1.6, awning: '#f2a51a' })
    // pyramids of fruit on the counter, the juicer, hanging bananas
    const x = c.dx > 0 ? -c.W / 2 + 1.7 : c.W / 2 - 1.7
    const fruit = ['#f08a1c', '#7cb342', '#e8302a', '#ffd23f', '#5a2a6a']
    for (let i = 0; i < 18; i++) c.b.sphere(MAT.gloss, fruit[i % 5], 0.1, x - 0.6 + (i % 6) * 0.22, 1.25 + Math.floor(i / 6) * 0.14, -0.5 - Math.floor(i / 6) * 0.08, { w: 6, h: 4 })
    c.b.box(MAT.steel, '#c9ccd0', 0.35, 0.45, 0.3, x + 0.9, 1.37, -0.55)
    for (let i = 0; i < 3; i++) c.b.box(MAT.paint, '#e8c53a', 0.3, 0.45, 0.12, x - 0.6 + i * 0.6, 2.6, -0.3)
  },
  bakery(c) {
    shop(c, { floors: 2, gH: 4.0, tint: '#f1e3c6', front: 'glass', bg: '#8c2f2a', fg: '#ffe9c8', interior: '#ffe0a8', awning: '#c8102e', rec: 1.8 })
    // glass display counter with puffs and cakes, jars of rusk on top
    const x = c.dx > 0 ? -c.W / 4 : c.W / 4
    c.b.box(MAT.glassLit, '#fff0d0', 3.0, 0.9, 0.6, x, 0.6, -1.2)
    for (let i = 0; i < 10; i++) c.b.box(MAT.paint, ['#d9a05b', '#f3d9b1', '#c8102e', '#fff4e0'][i % 4], 0.22, 0.12, 0.18, x - 1.2 + (i % 5) * 0.55, 0.62 + Math.floor(i / 5) * 0.32, -1.2)
    glassJars(c, x, 1.06, -1.2, 6)
    figure(c, x, -1.75, '#ffffff')
  },
  bank(c) {
    const { gH } = shop(c, { floors: 3, gH: 4.4, fH: 3.4, kind: FK.office, tint: '#e6e1d6', layer: LAYER.concrete, front: 'glass', bg: '#1f3f8a', fg: '#ffffff', font: 'sans', interior: '#e8f0ff', rec: 2.0, pillars: '#b9b2a6' })
    // ATM lobby: lit sign, the machine behind the glass
    const ax = c.dx > 0 ? -c.W / 2 + 2 : c.W / 2 - 2
    c.b.quad(MAT.sign, '#ffffff', 2.4, 2.4 / 5.63, ax, gH - 1.6, -0.3, { uv: signUV('b:atm') })
    c.b.box(MAT.paint, '#2c3e66', 0.8, 1.6, 0.6, ax, 0.94, -1.5)
    c.b.box(MAT.neon, '#9fd0ff', 0.5, 0.35, 0.02, ax, 1.4, -1.19)
    // emblem roundel on the parapet
    c.b.cyl(MAT.lightbox, '#ffd166', 0.9, 0.9, 0.12, 20, 0, gH + 2 * 3.4 + 0.2, 0.06, { rx: Math.PI / 2 })
  },
  books(c) {
    shop(c, { floors: 2, gH: 4.0, tint: '#d9c7a3', front: 'glass', bg: '#1d4d3a', fg: '#f3e6c4', interior: '#ffd9a8', rec: 1.8, pillars: '#6b4a30', kind: FK.oldhouse })
    // shelves of books behind the glass
    for (let k = 0; k < 4; k++)
      for (let i = 0; i < 22; i++) {
        const x = -c.W / 2 + 0.8 + i * 0.48
        if (Math.abs(x - c.dx) < 1.0) continue
        c.b.box(MAT.paint, ['#8a1f3a', '#1f5fa8', '#e8b02a', '#2f8a3a', '#efeae0', '#6d4c9f'][(i + k * 3) % 6], 0.42, 0.32, 0.2, x, 0.45 + k * 0.55, -1.65)
      }
    c.b.box(MAT.wood, '#6b4a30', 1.2, 0.9, 0.6, c.dx > 0 ? -1.4 : 1.4, 0.6, -0.8)
  },
  gym(c) {
    const { gH } = shop(c, { floors: 3, gH: 4.0, fH: 3.4, kind: FK.curtain, tint: '#2b2d30', layer: LAYER.concrete, front: 'glass', bg: '#c8102e', fg: '#ffffff', font: 'sans', interior: '#e8eef4', rec: 1.6 })
    // treadmills along the upper glass, a big lit logo band
    for (let i = 0; i < 4; i++) {
      const x = -c.W / 2 + 2 + i * 3.2
      c.b.box(MAT.paint, '#1a1a1a', 0.8, 0.3, 1.6, x, gH + 0.25, -1.2)
      c.b.box(MAT.paint, '#1a1a1a', 0.7, 1.2, 0.1, x, gH + 0.9, -0.5)
    }
    c.b.box(MAT.neon, '#ff3b3b', c.W - 1, 0.12, 0.05, 0, gH + 3.4 * 2 - 0.2, 0.05)
  },
  salon(c) {
    shop(c, { floors: 2, gH: 3.8, tint: '#efd9e4', front: 'glass', bg: '#2b2b2b', fg: '#ffd1e8', font: 'sans', interior: '#fff4fa', rec: 1.5 })
    // barber pole, mirrors and chairs
    const px = c.dx > 0 ? -c.W / 2 + 0.6 : c.W / 2 - 0.6
    c.b.cyl(MAT.lightbox, '#e63946', 0.12, 0.12, 0.9, 10, px, 1.8, 0.2)
    c.b.cyl(MAT.lightbox, '#ffffff', 0.13, 0.13, 0.12, 10, px, 1.6, 0.2)
    c.b.cyl(MAT.lightbox, '#1f5fa8', 0.13, 0.13, 0.12, 10, px, 2.0, 0.2)
    c.b.quad(MAT.glass, '#cfe3ea', 2.2, 1.2, c.dx > 0 ? -1.5 : 1.5, 1.7, -1.47)
    c.b.box(MAT.paint, '#1a1a1a', 0.6, 1.0, 0.6, c.dx > 0 ? -1.5 : 1.5, 0.6, -1.0)
  },
  supermarket(c) {
    const { gH } = shop(c, { floors: 2, gH: 5.0, fH: 4.0, kind: FK.office, tint: '#f2efe8', layer: LAYER.concrete, front: 'glass', bg: '#d62828', fg: '#ffd166', font: 'sans', interior: '#f4f8ff', rec: 3.0 })
    // aisles of shelves, trolleys at the entrance
    for (let i = 0; i < 6; i++) {
      const x = -c.W / 2 + 3 + i * 4.6
      if (Math.abs(x - c.dx) < 2) continue
      c.b.box(MAT.paint, '#dcdcdc', 0.6, 1.8, 2.2, x, 1.04, -2.0)
      for (let k = 0; k < 3; k++) c.b.box(MAT.paint, ['#e63946', '#2a9d8f', '#e9c46a', '#457b9d'][(i + k) % 4], 0.65, 0.35, 2.0, x, 0.5 + k * 0.55, -2.0)
    }
    for (let i = 0; i < 4; i++) {
      const x = c.dx + (c.dx > 0 ? -2.2 : 2.2) - i * 0.25 * Math.sign(c.dx || 1)
      c.b.box(MAT.steel, '#b9bec2', 0.6, 0.55, 0.9, x, 0.75, 0.9)
    }
    c.b.box(MAT.neon, '#ffd166', c.W - 2, 0.1, 0.05, 0, gH + 3.4, 0.05)
  },
  police(c) {
    shop(c, { floors: 2, gH: 4.2, fH: 3.6, kind: FK.oldhouse, tint: '#f1e9da', front: 'open', bg: '#1d3f8a', fg: '#ffffff', font: 'sans', interior: '#fff2d8', rec: 3.0, pillars: '#c84a2a', roof: 'tile' })
    // verandah arches in red, a flagpole and the blue lamp over the gate
    for (let i = -2; i <= 2; i++) c.b.box(MAT.plaster, '#c84a2a', 0.5, 3.8, 0.5, (i * (c.W - 1)) / 4.6, 1.9, -0.25, { uv: 2 })
    c.b.box(MAT.wood, '#6b4a30', 2.2, 0.85, 0.8, c.dx > 0 ? -3 : 3, 0.57, -2.0)
    const fx = c.dx > 0 ? c.W / 2 + 0.6 : -c.W / 2 - 0.6
    c.b.cyl(MAT.steel, '#d9d9d9', 0.05, 0.07, 7.5, 6, fx, 3.75, 0.9)
    c.b.sphere(MAT.neon, '#4da3ff', 0.22, c.dx, 3.95, 0.3, { w: 8, h: 5 })
    c.cols.push({ t: 'circle', ...xz(c, fx, 0.9), r: 0.15, mask: MASK.both })
  },
  canteen(c) {
    shop(c, { floors: 1, gH: 3.6, tint: '#f3e3b0', front: 'open', bg: '#7a1f1f', fg: '#f6e7c8', interior: '#ffe2b0', rec: 2.4, awning: '#2f5fa8' })
    for (let i = 0; i < 3; i++) {
      const x = -c.W / 2 + 2 + i * 3.5
      if (Math.abs(x - c.dx) < 1.4) continue
      c.b.box(MAT.wood, '#8a5a32', 1.4, 0.06, 0.8, x, 0.95, -1.4)
      figure(c, x - 0.4, -1.9, ['#3a6db3', '#d2461c', '#2f8a3a'][i], true)
    }
  },
  boatclub(c) {
    shop(c, { floors: 1, gH: 3.6, tint: '#f3efe4', front: 'open', bg: '#0f5c74', fg: '#ffffff', interior: '#ffe8c0', rec: 3.0, roof: 'tile', pillars: '#ffffff' })
    // life rings and oars on the verandah posts
    for (const s of [-1, 1]) {
      c.b.cyl(MAT.paint, '#ff6b2b', 0.32, 0.32, 0.1, 12, s * (c.W / 2 - 0.25), 2.2, 0.05, { rx: Math.PI / 2 })
      c.b.box(MAT.wood, '#a8743a', 0.08, 2.4, 0.12, s * (c.W / 2 - 0.7), 1.3, -0.4, { rz: s * 0.2 })
    }
  },
  stadium(c) {
    // ticket counter: a low block of grilled windows under a cantilevered roof
    const b = c.b
    const { W, D } = c
    fac(c, -W / 2, W / 2, -D, -1.2, 0, 3.6, { tint: '#e8e4da', layer: LAYER.concrete })
    b.box(MAT.concrete, '#d8d2c6', W + 1.2, 0.25, D + 1.6, 0, 3.75, -D / 2 + 0.6)
    const n = Math.max(3, Math.floor(W / 2.2))
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + (i + 0.5) * (W / n)
      b.quad(MAT.interior, '#ffe6b8', 1.1, 0.8, x, 1.55, -1.18)
      for (let k = 0; k < 6; k++) b.box(MAT.steel, '#2b2f33', 0.03, 0.8, 0.03, x - 0.5 + k * 0.2, 1.55, -1.15)
      b.box(MAT.concrete, '#a8a196', 1.3, 0.08, 0.35, x, 1.1, -1.05)
    }
    // queue rails
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + (i + 0.5) * (W / n) + W / n / 2
      if (i < n - 1 && Math.abs(x - c.dx) > 0.8) b.box(MAT.steel, '#9aa2a8', 0.05, 1.0, 2.0, x, 0.5, -0.1)
    }
    board(c, 'TICKETS', 0, 3.25, -1.0, W * 0.5, 0.55, '#c8102e', '#ffffff', 'sans')
    label(c, 'CITY CRICKET STADIUM', 0, 4.4, -0.5, W - 0.5, 0.8, '#1f5c3a', 'sans')
    b.box(MAT.paint, '#f4f1e8', W - 0.2, 0.7, 0.06, 0, 4.4, -0.56)
    doorMat(c, c.dx, 0.5)
  },
  garage(c) {
    // open-fronted workshop: car on a ramp, tyres, oil drums, a tin roof
    const b = c.b
    const { W, D } = c
    fac(c, -W / 2, W / 2, -D, -D + 1, 0, 5.2, { tint: '#d0c8b8', layer: LAYER.concrete })
    for (const s of [-1, 1]) fac(c, s > 0 ? W / 2 - 0.4 : -W / 2, s > 0 ? W / 2 : -W / 2 + 0.4, -D + 1, 0, 0, 5.2, { tint: '#d0c8b8', layer: LAYER.concrete, roof: true })
    b.prism(MAT.metalV, '#8a9aa3', W + 0.8, 1.2, D + 0.6, 0, 5.2, -D / 2, { uv: 2, ends: false })
    b.prism(MAT.concrete, '#c4bcac', W, 1.1, D, 0, 5.2, -D / 2, { uv: 2 })
    b.box(MAT.concrete, '#6f6a62', W - 0.8, 0.06, D - 1, 0, 0.03, -D / 2 + 0.5, { uv: 3 })
    b.quad(MAT.concrete, '#4a4640', W - 0.8, 5.0, 0, 2.6, -D + 1.01)
    // the car on the ramp
    const cx = c.dx > 0 ? -2.5 : 2.5
    b.box(MAT.steel, '#c8a01a', 2.4, 0.5, 5, cx, 0.5, -D / 2)
    b.box(MAT.gloss, '#3a6db3', 1.8, 0.75, 4.1, cx, 1.2, -D / 2)
    b.box(MAT.glass, '#2a3a44', 1.6, 0.55, 2.0, cx, 1.85, -D / 2 - 0.2)
    for (let i = 0; i < 5; i++) b.cyl(MAT.rubber, '#1a1a1a', 0.35, 0.35, 0.24, 12, c.dx > 0 ? W / 2 - 1.2 : -W / 2 + 1.2, 0.12 + i * 0.25, -D + 2.2, { caps: true })
    for (let i = 0; i < 3; i++) b.cyl(MAT.paint, ['#1f5fa8', '#c8102e', '#2f8a3a'][i], 0.3, 0.3, 0.9, 10, -W / 2 + 1 + i * 0.7, 0.45, -1.2)
    tubeLights(c, -W / 2 + 2, W / 2 - 2, 4.6, -D / 2)
    board(c, 'BABU MOTOR WORKS', 0, 4.6, 0.05, W - 1.5, 0.9, '#f2c230', '#1a1a1a', 'sans')
    doorMat(c, c.dx, 0.5, '#3a3a3a')
  },
  trucks(c) {
    // yard office of the truck rental: two floors with a long sunshade, a shed behind
    shop(c, { floors: 2, gH: 4.0, fH: 3.2, kind: FK.office, tint: '#dfe3e6', layer: LAYER.concrete, front: 'glass', bg: '#1d3f8a', fg: '#ffd166', font: 'sans', interior: '#eef4ff', rec: 1.6 })
    c.b.box(MAT.metalV, '#7f8f99', c.W - 2, 2.2, 0.08, 0, 8.6, -c.D / 2, { uv: 2 })
  },
  flowers(c) {
    // KR-market style hall: an old two-storey market building with a row of flower stalls under a long awning
    const b = c.b
    const { W, D } = c
    fac(c, -W / 2, W / 2, -D, -4, 0, 4.4, { tint: '#d9b98a', layer: LAYER.plaster, roof: false })
    fac(c, -W / 2, W / 2, -D, -4, 4.4, 8.6, { kind: FK.oldhouse, tint: '#d9b98a', floorH: 3.5, groundH: 4.4, topY: 7.8 })
    b.box(MAT.concrete, '#a89a84', W, 0.2, 4.2, 0, 4.3, -2.0)
    for (let i = 0; i <= 8; i++) b.box(MAT.plaster, '#e8d6b0', 0.45, 4.3, 0.45, -W / 2 + 0.3 + (i * (W - 0.6)) / 8, 2.15, -0.3, { uv: 2 })
    b.box(MAT.tiles, '#a8a090', W - 0.2, 0.12, 4, 0, 0.06, -2, { uv: 1 })
    b.quad(MAT.interior, '#ffd9a0', W - 1, 3.4, 0, 1.9, -3.98)
    const fl = ['#ff8c1a', '#fff3c4', '#e0245e', '#f6d32d', '#d84f9a', '#ffffff', '#ff5d2a']
    for (let i = 0; i < 16; i++) {
      const x = -W / 2 + 1.4 + i * ((W - 2.8) / 15)
      if (Math.abs(x - c.dx) < 1.2) continue
      b.box(MAT.wood, '#7a5232', 1.6, 0.6, 1.2, x, 0.42, -1.6, { uv: 1 })
      for (let k = 0; k < 4; k++) b.sphere(MAT.paint, fl[(i + k) % fl.length], 0.28, x - 0.5 + k * 0.33, 0.85, -1.6 + (k % 2) * 0.3, { sy: 0.55, w: 7, h: 4 })
      // strings of marigold hanging from the beam
      for (let k = 0; k < 3; k++) b.cyl(MAT.paint, k % 2 ? '#ff8c1a' : '#f6d32d', 0.06, 0.06, 1.4, 5, x - 0.4 + k * 0.4, 3.3, -0.4)
    }
    tubeLights(c, -W / 2 + 2, W / 2 - 2, 4.1, -2)
    board(c, 'KR FLOWER MARKET', 0, 5.6, 0.06, W * 0.6, 1.2, '#d6336c', '#ffffff', 'display')
    tanks(c, 8.6, 3)
    doorMat(c, c.dx, 0.5, '#2f6a3a')
  },
  market(c) {
    // City Market: a big hall with a stepped gable, arched openings and a clock over the entrance
    const b = c.b
    const { W, D } = c
    fac(c, -W / 2, W / 2, -D, -2.5, 0, 9, { tint: '#d8c39a', layer: LAYER.plaster, kind: FK.oldhouse, floorH: 4.5, groundH: 4.5, topY: 8.2, roof: false })
    b.prism(MAT.rooftile, '#9a4a30', D, 6, W + 0.8, 0, 9, -D / 2 - 1.2, { ry: Math.PI / 2, uv: 2, ends: false })
    b.prism(MAT.plaster, '#d8c39a', D - 2.5, 5.6, W, 0, 9, -D / 2 - 1.25, { ry: Math.PI / 2, uv: 2 })
    // arcade in front: piers and arches
    const n = 9
    for (let i = 0; i <= n; i++) b.box(MAT.plaster, '#e8d6b0', 0.8, 4.4, 0.8, -W / 2 + 0.4 + (i * (W - 0.8)) / n, 2.2, -1.25, { uv: 2 })
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + 0.4 + ((i + 0.5) * (W - 0.8)) / n
      b.cyl(MAT.plaster, '#e8d6b0', (W - 0.8) / n / 2 - 0.4, (W - 0.8) / n / 2 - 0.4, 0.8, 10, x, 4.0, -1.25, { rx: Math.PI / 2, caps: true, sz: 1 })
    }
    b.box(MAT.concrete, '#c9b48e', W, 0.7, 2.6, 0, 4.75, -1.25)
    b.quad(MAT.interior, '#ffcf8a', W - 1, 3.6, 0, 1.9, -2.48)
    b.box(MAT.tiles, '#a8a090', W - 0.2, 0.12, 2.5, 0, 0.06, -1.25, { uv: 1 })
    // crates and sacks under the arcade
    for (let i = 0; i < 12; i++) {
      const x = -W / 2 + 2 + i * ((W - 4) / 11)
      if (Math.abs(x - c.dx) < 1.6) continue
      b.box(MAT.wood, '#9a6a3a', 1.0, 0.45, 0.8, x, 0.35, -1.9, { uv: 1 })
      b.box(MAT.paint, ['#e8302a', '#7cb342', '#f08a1c', '#ffd23f'][i % 4], 0.9, 0.15, 0.7, x, 0.62, -1.9)
    }
    // clock tower over the entrance
    b.box(MAT.plaster, '#e3cfa6', 4, 6, 4, c.dx, 12, -3.5, { uv: 2 })
    b.cyl(MAT.paint, '#fff8e8', 1.1, 1.1, 0.12, 20, c.dx, 13, -1.45, { rx: Math.PI / 2 })
    b.box(MAT.paint, '#222222', 0.08, 0.8, 0.04, c.dx, 13.3, -1.37)
    b.box(MAT.paint, '#222222', 0.6, 0.08, 0.04, c.dx + 0.25, 13, -1.37)
    b.prism(MAT.rooftile, '#8a3a24', 4.6, 2.2, 4.6, c.dx, 15, -3.5, { uv: 2 })
    board(c, 'CITY MARKET', c.dx, 7.0, 0.05, 9, 1.4, '#7a1f1f', '#ffe9a8', 'display')
    doorMat(c, c.dx, 0.5)
  },
  hospital(c) {
    const b = c.b
    const { W, D } = c
    // main block: white with green bands, entrance porch for ambulances, the green cross
    fac(c, -W / 2, W / 2, -D, -1.5, 0, 22, { kind: FK.office, tint: '#f3f0ea', layer: LAYER.concrete, floorH: 3.6, groundH: 4.6, topY: 21.2, gs: GS.lobby })
    for (let k = 1; k <= 5; k++) b.box(MAT.paint, '#2f8a5a', W + 0.1, 0.25, 0.1, 0, 4.6 + k * 3.6 - 0.3, -1.45)
    b.box(MAT.concrete, '#e8e4dc', 9, 0.4, 6.5, c.dx, 4.2, 1.6 - 1.5)
    for (const s of [-1, 1]) b.cyl(MAT.concrete, '#e8e4dc', 0.25, 0.25, 4.0, 10, c.dx + s * 4.1, 2.0, 1.4)
    b.box(MAT.neon, '#e8fff0', 7, 0.08, 0.1, c.dx, 3.98, 0.8)
    const gx = c.dx > 0 ? -W / 2 + 4 : W / 2 - 4
    b.box(MAT.paint, '#ffffff', 3.2, 3.2, 0.2, gx, 17, -1.3)
    b.box(MAT.neon, '#19b35a', 2.4, 0.8, 0.12, gx, 17, -1.15)
    b.box(MAT.neon, '#19b35a', 0.8, 2.4, 0.12, gx, 17, -1.15)
    board(c, 'CITY GENERAL HOSPITAL', 0, 20.2, -1.4, W * 0.62, 1.6, '#ffffff', '#1f6b4a', 'sans')
    label(c, 'EMERGENCY', c.dx, 4.75, 1.6 - 1.5 + 3.27, 6, 0.6, '#c8102e', 'sans')
    b.box(MAT.paint, '#ffffff', 6, 0.6, 0.02, c.dx, 4.75, 1.6 - 1.5 + 3.26)
    doorway(c, c.dx, -1.5, 2.6, 2.8, '#9aa2a8', true)
    tanks(c, 22, 3)
    c.cols.push({ t: 'circle', ...xz(c, c.dx - 4.1, 1.4), r: 0.3, mask: MASK.both }, { t: 'circle', ...xz(c, c.dx + 4.1, 1.4), r: 0.3, mask: MASK.both })
    doorMat(c, c.dx, 0.6, '#2f6a5a')
  },
  mall(c) {
    const b = c.b
    const { W, D } = c
    // podium of white panels and glass, a tall glass atrium over the entrance, the name in big letters
    fac(c, -W / 2, W / 2, -D, -1.5, 0, 24, { kind: FK.plain, tint: '#ece8e0', layer: LAYER.concrete })
    const aw = 14
    fac(c, c.dx - aw / 2, c.dx + aw / 2, -10, -1.4, 0, 26, { kind: FK.curtain, tint: '#cfd8de', layer: LAYER.concrete, floorH: 4.2, groundH: 0, topY: 25.5, gs: GS.none })
    // horizontal glass bands on the podium
    for (let k = 0; k < 4; k++) {
      const y = 6 + k * 5
      for (const s of [-1, 1]) {
        const x0 = s < 0 ? -W / 2 + 0.6 : c.dx + aw / 2 + 0.5
        const x1 = s < 0 ? c.dx - aw / 2 - 0.5 : W / 2 - 0.6
        if (x1 - x0 < 1) continue
        b.box(MAT.glassLit, '#bcd6e4', x1 - x0, 1.6, 0.08, (x0 + x1) / 2, y, -1.45)
      }
    }
    // big lit lightbox ads on the podium
    for (const s of [-1, 1]) b.box(MAT.lightbox, s < 0 ? '#ffd0d8' : '#d0ecff', 6, 8, 0.25, s * (W / 2 - 5), 14, -1.3)
    // entrance canopy
    b.box(MAT.steel, '#d9dde0', aw + 2, 0.35, 4.5, c.dx, 5.0, 0.2 - 1.5)
    b.box(MAT.neon, '#f4fbff', aw, 0.06, 0.1, c.dx, 4.8, 0.6)
    doorway(c, c.dx, -1.4, 4, 3, '#8a9399', true)
    label(c, 'LOTUS MALL', c.dx, 21, -1.22, aw - 1, 3, '#ffffff', 'display')
    b.box(MAT.paint, '#c2185b', aw - 0.5, 3.4, 0.2, c.dx, 21, -1.4)
    // planters and bollards on the plaza (the plaza is the lot front)
    for (const s of [-1, 1]) {
      plant(c, c.dx + s * (aw / 2 + 2), 0.0 - 0.2, 1.3)
    }
    doorMat(c, c.dx, 0.6, '#2b2b2b')
  },
  cinema(c) {
    const b = c.b
    const { W, D } = c
    // a tall blank box with film posters, a marquee and the name in lights
    fac(c, -W / 2, W / 2, -D, -2, 0, 16, { kind: FK.plain, tint: '#3a2f4a', layer: LAYER.concrete })
    b.box(MAT.concrete, '#2b2236', W, 0.5, 3.0, 0, 4.6, -0.5)
    b.box(MAT.neon, '#ffcf5a', W - 0.4, 0.12, 0.08, 0, 4.3, 1.0)
    for (let i = 0; i < 12; i++) b.sphere(MAT.neon, '#fff0b0', 0.09, -W / 2 + 1 + (i * (W - 2)) / 11, 4.95, 1.0, { w: 5, h: 3 })
    const posters = ['#e63946', '#457b9d', '#f4a261', '#2a9d8f']
    for (let i = 0; i < 4; i++) {
      const x = -W / 2 + 3 + i * ((W - 6) / 3)
      if (Math.abs(x - c.dx) < 2.5) continue
      b.box(MAT.paint, '#111111', 2.6, 3.6, 0.15, x, 2.2, -1.9)
      b.box(MAT.lightbox, posters[i], 2.3, 3.3, 0.05, x, 2.2, -1.8)
    }
    b.quad(MAT.glassLit, '#ffe6c4', 6, 3.2, c.dx, 1.7, -1.98)
    board(c, 'GALAXY CINEMAS', 0, 11, -1.85, W * 0.8, 2.6, '#1a1030', '#ffd166', 'display', '#ffcf5a')
    doorMat(c, c.dx, 0.6, '#5a1a2a')
  },
  library(c) {
    // red heritage building: red walls, white trim, columned porch with a pediment, gothic windows
    const b = c.b
    const { W, D } = c
    const red = '#b0402e'
    fac(c, -W / 2, W / 2, -D, -3, 0, 11, { kind: FK.oldhouse, tint: red, layer: LAYER.plaster, floorH: 4.6, groundH: 1.2, topY: 10.2 })
    for (const y of [1.2, 5.8, 10.6]) b.box(MAT.plaster, '#f4efe2', W + 0.1, 0.3, 0.15, 0, y, -2.95)
    // porch: steps, columns, entablature, pediment
    b.box(MAT.stone, '#c9c2b4', 10, 0.25, 3.2, c.dx, 0.125, -1.4)
    b.box(MAT.stone, '#bdb5a5', 9, 0.25, 2.6, c.dx, 0.375, -1.7)
    for (let i = 0; i < 6; i++) b.cyl(MAT.plaster, '#f4efe2', 0.32, 0.36, 7.4, 12, c.dx - 3.75 + i * 1.5, 4.2, -0.6)
    b.box(MAT.plaster, '#f4efe2', 9.6, 1.1, 3.2, c.dx, 8.45, -1.6)
    b.prism(MAT.plaster, '#efe7d6', 10, 2.4, 3.2, c.dx, 9.0, -1.6, { uv: 2 })
    b.box(MAT.plaster, red, 0.3, 0.3, 0.3, c.dx, 10.7, -0.05)
    b.quad(MAT.interior, '#ffd9a0', 2.2, 3.4, c.dx, 2.2, -2.98)
    board(c, 'CITY CENTRAL LIBRARY', c.dx, 7.6, 0.0, 8.6, 0.7, '#f4efe2', '#7a1f1f', 'display', '#f4efe2')
    for (let i = 0; i < 6; i++) c.cols.push({ t: 'circle', ...xz(c, c.dx - 3.75 + i * 1.5, -0.6), r: 0.36, mask: MASK.both })
    doorMat(c, c.dx, 0.5, '#5a1a1a')
  },
  techpark(c) {
    // visitor lobby of the tech park: a glass box under a floating roof, the name on a stone wall
    const b = c.b
    const { W, D } = c
    fac(c, -W / 2, W / 2, -D, -3, 0, 12, { kind: FK.curtain, tint: '#a9c2cf', layer: LAYER.concrete, floorH: 4, groundH: 0, topY: 11.5, gs: GS.none })
    b.box(MAT.concrete, '#e8e6e0', W + 2, 0.6, D + 2, 0, 12.3, -D / 2 + 1)
    for (const s of [-1, 1]) b.box(MAT.steel, '#cfd4d8', 0.4, 12, 0.4, s * (W / 2 + 0.5), 6, 0.6)
    b.box(MAT.stone, '#3a3d40', 10, 2.4, 0.6, c.dx > 0 ? -W / 2 + 6 : W / 2 - 6, 1.2, -0.5)
    label(c, 'ORBIT TECH PARK', c.dx > 0 ? -W / 2 + 6 : W / 2 - 6, 1.4, -0.18, 9, 1.4, '#8fd3ff', 'sans')
    doorway(c, c.dx, -3, 3.2, 3, '#8a9399', true)
    b.box(MAT.steel, '#2b2f33', 3, 1.1, 0.6, c.dx + 3.4, 0.55, -1.8)
    doorMat(c, c.dx, 0.6, '#2b2b2b')
    c.cols.push({ t: 'circle', ...xz(c, -W / 2 - 0.5, 0.6), r: 0.3, mask: MASK.both }, { t: 'circle', ...xz(c, W / 2 + 0.5, 0.6), r: 0.3, mask: MASK.both })
  },
  garden(c) {
    // the Lalbagh glass house: iron and glass, a barrel vault with a raised central bay
    const b = c.b
    const { W, D } = c
    const L = W - 1
    const R = D / 2 - 1
    b.box(MAT.stone, '#bdb5a5', W, 0.5, D, 0, 0.25, -D / 2)
    for (let i = 0; i <= 16; i++) {
      const x = -L / 2 + (i * L) / 16
      for (let k = 0; k < 8; k++) {
        const a0 = (k / 8) * Math.PI
        const a1 = ((k + 1) / 8) * Math.PI
        const y0 = 0.5 + 2.2 + Math.sin(a0) * R * 0.7
        const y1 = 0.5 + 2.2 + Math.sin(a1) * R * 0.7
        const z0 = -D / 2 + Math.cos(a0) * R
        const z1 = -D / 2 + Math.cos(a1) * R
        const len = Math.hypot(y1 - y0, z1 - z0)
        b.box(MAT.steel, '#e8ece9', 0.08, 0.08, len, x, (y0 + y1) / 2, (z0 + z1) / 2, { rx: Math.atan2(y1 - y0, z0 - z1) })
      }
    }
    // glass skin: the walls and the vault as quads
    for (const s of [-1, 1]) b.box(MAT.glass, '#cfe6e4', L, 2.2, 0.05, 0, 0.5 + 1.1, -D / 2 + s * R)
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI
      const a1 = ((k + 1) / 8) * Math.PI
      const y0 = 2.7 + Math.sin(a0) * R * 0.7
      const y1 = 2.7 + Math.sin(a1) * R * 0.7
      const z0 = -D / 2 + Math.cos(a0) * R
      const z1 = -D / 2 + Math.cos(a1) * R
      const len = Math.hypot(y1 - y0, z1 - z0)
      b.box(MAT.glass, '#cfe6e4', L, 0.04, len, 0, (y0 + y1) / 2, (z0 + z1) / 2, { rx: Math.atan2(y1 - y0, z0 - z1) })
    }
    for (const s of [-1, 1]) b.box(MAT.glass, '#cfe6e4', 0.05, 2.2 + R * 0.7, D - 2, s * (L / 2), 1.6 + R * 0.35, -D / 2)
    // plants inside, a white porch at the door
    for (let i = 0; i < 14; i++) b.sphere(MAT.leaf, mix('#2f6a2a', '#7aa83a', c.rand()), 0.9 + c.rand() * 0.6, -L / 2 + 1.5 + i * ((L - 3) / 13), 1.3, -D / 2 + (c.rand() - 0.5) * 4, { w: 7, h: 5 })
    b.box(MAT.plaster, '#f4f1e8', 4.4, 4.4, 1.4, c.dx, 2.7, -1.2)
    doorway(c, c.dx, -0.48, 2.0, 2.8, '#e8ece9', true)
    label(c, 'GLASS HOUSE', c.dx, 4.3, -0.42, 4, 0.6, '#2d5a27', 'display')
    doorMat(c, c.dx, 0.5, '#2d5a27')
  },
  school(c) {
    const b = c.b
    const { W, D } = c
    // long three-storey block in cream and blue with corridors facing the road, a gate arch with the name
    fac(c, -W / 2, W / 2, -D, -2.6, 0, 11, { kind: FK.resi, tint: '#f3e3b0', floorH: 3.5, groundH: 0.4, topY: 10.3 })
    for (let k = 0; k < 3; k++) {
      const y = 0.4 + k * 3.5
      b.box(MAT.concrete, '#e8dcb0', W, 0.25, 2.6, 0, y + 3.4, -1.3)
      b.box(MAT.paint, '#2f5fa8', W, 0.9, 0.12, 0, y + 3.5 + 0.45 - 3.5 + 1.0, -0.06)
    }
    for (let i = 0; i <= 10; i++) b.box(MAT.plaster, '#f3e3b0', 0.4, 10.5, 0.4, -W / 2 + 0.2 + (i * (W - 0.4)) / 10, 5.25, -0.25, { uv: 2 })
    b.quad(MAT.interior, '#ffe2b0', W - 1, 2.8, 0, 1.8, -2.58)
    // gate arch
    for (const s of [-1, 1]) b.box(MAT.plaster, '#2f5fa8', 0.8, 5, 0.8, c.dx + s * 3, 2.5, 0.3)
    b.box(MAT.plaster, '#2f5fa8', 7, 1.3, 0.8, c.dx, 5.6, 0.3)
    label(c, 'SUNSHINE PUBLIC SCHOOL', c.dx, 5.6, 0.75, 6.6, 1.0, '#ffe066', 'sans')
    doorMat(c, c.dx, 0.6, '#2f5fa8')
    c.cols.push({ t: 'circle', ...xz(c, c.dx - 3, 0.3), r: 0.5, mask: MASK.both }, { t: 'circle', ...xz(c, c.dx + 3, 0.3), r: 0.5, mask: MASK.both })
  },
  college(c) {
    const b = c.b
    const { W, D } = c
    // main block of brick and granite with a central tower and a portico
    fac(c, -W / 2, W / 2, -D, -3, 0, 15, { kind: FK.oldhouse, tint: '#b8633f', layer: LAYER.brick, floorH: 3.8, groundH: 0.6, topY: 14.2 })
    fac(c, c.dx - 6, c.dx + 6, -D + 6, -2.5, 0, 22, { kind: FK.oldhouse, tint: '#c9c2b4', layer: LAYER.stone, floorH: 3.8, groundH: 0.6, topY: 18.6 })
    b.box(MAT.stone, '#bdb5a5', 14, 0.3, 4, c.dx, 0.15, -1.0)
    for (let i = 0; i < 6; i++) b.cyl(MAT.stone, '#d6cfc2', 0.4, 0.45, 6, 12, c.dx - 5 + i * 2, 3.3, -0.5)
    b.box(MAT.stone, '#c9c2b4', 12, 1.2, 3, c.dx, 6.9, -1.2)
    b.prism(MAT.stone, '#d6cfc2', 12.4, 2.6, 3, c.dx, 7.5, -1.2, { uv: 2 })
    b.cyl(MAT.paint, '#fff8e8', 1.3, 1.3, 0.12, 20, c.dx, 19.5, -2.42, { rx: Math.PI / 2 })
    board(c, 'VIDYA INSTITUTE OF TECHNOLOGY', c.dx, 12.2, -2.4, 11, 0.9, '#7a1f1f', '#f6e7c8', 'display')
    b.quad(MAT.interior, '#ffd9a0', 3, 3.6, c.dx, 2.4, -2.48)
    doorMat(c, c.dx, 0.7, '#7a1f1f')
  },
}

function xz(c: Ctx, x: number, z: number) {
  const [wx, wz] = toW(c, x, z)
  return { x: wx, z: wz }
}


// ------------------------------------------------------------------ metro entrances

/** Street-level entrance pavilion of a metro station: stairs and an escalator rising toward the station deck. */
function metroEntrance(c: Ctx) {
  const b = c.b
  const { W, D } = c
  const purple = '#5b2c8a'
  // enclosure walls (glass and steel) and a purple roof that steps up toward the road
  fac(c, -W / 2, W / 2, -D, -D + 1.2, 0, 6, { tint: '#d8d6dc', layer: LAYER.concrete })
  for (const s of [-1, 1]) {
    b.box(MAT.glass, '#b9c8d2', 0.06, 3.2, D - 1.3, s * (W / 2 - 0.1), 1.7, -D / 2 + 0.55)
    b.box(MAT.steel, '#cfd2d6', 0.2, 6.4, 0.2, s * (W / 2 - 0.1), 3.2, -0.15)
  }
  b.box(MAT.paint, purple, W + 1.2, 0.35, D + 1.2, 0, 6.3, -D / 2 + 0.2, { rx: 0.05 })
  b.box(MAT.neon, '#f4fbff', W - 1, 0.05, 0.1, 0, 6.05, -0.2)
  // stairs and an escalator going up and back
  const n = 16
  for (let i = 0; i < n; i++) b.box(MAT.stone, '#bdb8b0', 2.4, 0.3, 0.35, -1.4, 0.15 + i * 0.3, -1 - i * 0.35)
  b.box(MAT.steel, '#9aa2a8', 1.2, 0.2, 6.2, 1.2, 2.4, -3.8, { rx: -0.71 })
  b.box(MAT.rubber, '#1a1a1a', 1.0, 0.05, 6.2, 1.2, 2.52, -3.8, { rx: -0.71 })
  b.quad(MAT.sign, '#ffffff', 4.6, 4.6 / 4.7, 0, 5.4, 0.45, { uv: signUV(`metro:${c.p.id}`) })
  label(c, (PLACE_BY_ID[c.p.id]?.name ?? 'METRO').toUpperCase(), 0, 4.55, 0.5, W - 1, 0.5, '#ffffff', 'sans')
  b.box(MAT.paint, purple, W - 0.6, 0.6, 0.05, 0, 4.55, 0.44)
  doorMat(c, c.dx, 0.5, '#3a2a5c')
}

// ------------------------------------------------------------------ open places (no lot collider)

function petrol(c: Ctx) {
  const b = c.b
  const { W, D } = c
  const teal = '#0f6e74'
  // forecourt slab
  b.box(MAT.concrete, '#b9b4aa', W, 0.06, D, 0, 0.03, -D / 2, { uv: 3 })
  // canopy over two islands of pumps
  const cz = -D * 0.42
  const cw = W * 0.72
  const cd = D * 0.48
  b.box(MAT.paint, '#f4f6f6', cw, 1.0, cd, 0, 5.8, cz)
  b.box(MAT.paint, teal, cw + 0.05, 0.45, cd + 0.05, 0, 6.05, cz)
  b.box(MAT.neon, '#f4fbff', cw - 1, 0.04, cd - 1, 0, 5.28, cz)
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = (sx * cw) / 4
      const z = cz + (sz * cd) / 4
      b.box(MAT.paint, '#f4f6f6', 0.5, 5.3, 0.5, x, 2.65, z)
      c.cols.push({ t: 'box', ...wrect(c, x - 0.3, x + 0.3, z - 0.3, z + 0.3), mask: MASK.both })
    }
  for (const sx of [-1, 1]) {
    const x = (sx * cw) / 4
    b.box(MAT.concrete, '#d9d4ca', 1.2, 0.2, cd * 0.8, x, 0.1, cz)
    for (const sz of [-1, 1]) {
      const z = cz + sz * cd * 0.2
      b.box(MAT.paint, '#f4f6f6', 0.8, 1.9, 0.5, x, 1.15, z)
      b.box(MAT.paint, teal, 0.82, 0.4, 0.52, x, 1.9, z)
      b.box(MAT.lightbox, '#e8fff8', 0.5, 0.3, 0.52, x, 1.45, z)
      b.box(MAT.rubber, '#1a1a1a', 0.05, 0.8, 0.05, x + 0.42, 1.1, z)
    }
    c.cols.push({ t: 'box', ...wrect(c, x - 0.6, x + 0.6, cz - cd * 0.4, cz + cd * 0.4), mask: MASK.both })
  }
  label(c, 'INDUS FUEL', 0, 6.05, cz + cd / 2 + 0.04, cw * 0.5, 0.45, '#ffffff', 'sans')
  // kiosk at the back with the door
  const kw = 9
  const kd = 4.5
  const kx = c.dx
  fac(c, kx - kw / 2, kx + kw / 2, -D, -D + kd, 0, 3.6, { tint: '#eef2f2', layer: LAYER.concrete })
  b.box(MAT.paint, teal, kw + 0.6, 0.5, kd + 1.2, kx, 3.85, -D + kd / 2 + 0.3)
  b.quad(MAT.glassLit, '#ffeacc', 3, 2.0, kx + 2.6, 1.5, -D + kd + 0.02)
  b.quad(MAT.glassLit, '#ffeacc', 2, 2.0, kx - 2.8, 1.5, -D + kd + 0.02)
  doorway(c, kx, -D + kd, 1.4, 2.3, '#9aa2a8', true)
  label(c, 'INDUS FUEL STATION', kx, 3.85, -D + kd + 0.92, kw, 0.45, '#ffffff', 'sans')
  c.cols.push({ t: 'box', ...wrect(c, kx - kw / 2, kx + kw / 2, -D, -D + kd), mask: MASK.both })
  // price pylon at the front corner
  const px = c.dx > 0 ? -W / 2 + 1.5 : W / 2 - 1.5
  b.box(MAT.paint, teal, 1.6, 7, 0.5, px, 3.5, -1.2)
  b.quad(MAT.sign, '#ffffff', 1.5, 1.5 / 5.63, px, 6.4, -0.94, { uv: signUV('b:fuel') })
  for (let i = 0; i < 3; i++) b.box(MAT.lightbox, '#1a1a1a', 1.2, 0.45, 0.04, px, 5.3 - i * 0.6, -0.93)
  c.cols.push({ t: 'box', ...wrect(c, px - 0.8, px + 0.8, -1.45, -0.95), mask: MASK.both })
  doorMat(c, c.dx, -D + kd + 0.6, '#0f4e54')
}

function busstand(c: Ctx) {
  const b = c.b
  const { W, D } = c
  const green = '#1f5c3a'
  // asphalt yard, raised platforms with long shelters, the enquiry office at the door
  b.box(MAT.asphalt, '#5a5a58', W, 0.04, D, 0, 0.02, -D / 2, { uv: 4 })
  const plats = 3
  for (let i = 0; i < plats; i++) {
    const x = -W / 2 + 6 + i * ((W - 12) / (plats - 1))
    const pz0 = -D + 2
    const pz1 = dz(c) - 8
    b.box(MAT.concrete, '#b9b2a6', 3.2, 0.3, pz1 - pz0, x, 0.15, (pz0 + pz1) / 2)
    b.box(MAT.paint, '#f2c230', 0.12, 0.02, pz1 - pz0, x - 1.55, 0.31, (pz0 + pz1) / 2)
    b.box(MAT.paint, '#f2c230', 0.12, 0.02, pz1 - pz0, x + 1.55, 0.31, (pz0 + pz1) / 2)
    b.box(MAT.paint, green, 4.2, 0.2, pz1 - pz0, x, 3.6, (pz0 + pz1) / 2, { rz: 0.04 })
    for (let z = pz0 + 1; z < pz1; z += 5) {
      b.box(MAT.steel, '#7d8489', 0.15, 3.3, 0.15, x, 1.95, z)
      b.box(MAT.steel, '#9aa2a8', 1.6, 0.06, 0.4, x, 0.75, z + 1.5)
      c.cols.push({ t: 'circle', ...xz(c, x, z), r: 0.15, mask: MASK.both })
    }
    b.quad(MAT.sign, '#ffffff', 2.6, 2.6 / 5.63, x, 3.2, pz1 + 0.02, { uv: signUV('b:platform') })
    c.cols.push({ t: 'box', ...wrect(c, x - 1.6, x + 1.6, pz0, pz1), mask: MASK.drive })
    // a parked bus at every platform but one
    if (i !== 1) bus(c, x + 3.4, (pz0 + pz1) / 2, i)
  }
  // enquiry office, its door facing the plan's door point
  const ox = c.dx
  const doorZ = dz(c)
  const f = doorZ - 1.2
  fac(c, ox - 5, ox + 5, f - 5, f, 0, 3.6, { tint: '#f2ead6' })
  b.box(MAT.paint, green, 11, 0.4, 6.6, ox, 3.8, f - 2.3)
  b.quad(MAT.glassLit, '#ffeacc', 2.6, 1.4, ox + 2.8, 1.6, f + 0.02)
  b.quad(MAT.glassLit, '#ffeacc', 2.0, 1.4, ox - 3.0, 1.6, f + 0.02)
  doorway(c, ox, f, 1.4, 2.4, '#4a5055', false)
  board(c, 'CITY BUS STAND', ox, 4.6, f + 0.4, 9, 1.0, green, '#ffe28a', 'sans')
  c.cols.push({ t: 'box', ...wrect(c, ox - 5, ox + 5, f - 5, f), mask: MASK.both })
  doorMat(c, ox, f + 0.6, '#1f3a2a')
}

/** The door point's z in the frame (inside the lot for open places). */
function dz(c: Ctx) {
  const cs = Math.cos(c.ry)
  const sn = Math.sin(c.ry)
  return sn * (c.p.x - c.ox) + cs * (c.p.z - c.oz)
}

function bus(c: Ctx, x: number, z: number, i: number) {
  const b = c.b
  const body = ['#2f7a4a', '#c8102e', '#1f5fa8'][i % 3]
  b.box(MAT.gloss, body, 2.5, 2.4, 11, x, 1.6, z)
  b.box(MAT.gloss, '#f2efe6', 2.52, 0.6, 11.02, x, 2.55, z)
  b.box(MAT.glass, '#2a3a44', 2.54, 0.9, 9.5, x, 2.0, z - 0.3)
  b.box(MAT.glass, '#2a3a44', 2.2, 1.2, 0.05, x, 2.1, z + 5.51)
  for (const zz of [-3.6, 3.6]) for (const s of [-1, 1]) b.cyl(MAT.rubber, '#151515', 0.5, 0.5, 0.3, 12, x + s * 1.1, 0.5, z + zz, { rz: Math.PI / 2 })
  b.box(MAT.lightbox, '#ffb000', 1.8, 0.3, 0.06, x, 2.95, z + 5.52)
  c.cols.push({ t: 'box', ...wrect(c, x - 1.3, x + 1.3, z - 5.6, z + 5.6), mask: MASK.both })
}

// ------------------------------------------------------------------ rental kiosks

function rentalKiosk(sink: ChunkSink, r: RentalStand, cols: Shape[]) {
  const { x, z, face } = r.kiosk
  const b = sink.kit(x, z)
  const ry = face === 's' ? 0 : face === 'n' ? Math.PI : face === 'e' ? Math.PI / 2 : -Math.PI / 2
  b.frame(x, 0, z, ry)
  b.box(MAT.paint, '#f2efe6', 2.0, 2.5, 1.6, 0, 1.25, 0)
  b.box(MAT.paint, '#ff8a2b', 2.4, 0.25, 2.0, 0, 2.62, 0.1)
  b.quad(MAT.glassLit, '#ffeacc', 1.3, 0.9, 0, 1.45, 0.81)
  b.box(MAT.paint, '#ff8a2b', 1.9, 0.2, 0.06, 0, 0.9, 0.82)
  b.quad(MAT.sign, '#ffffff', 2.2, 2.2 / 5.63, 0, 3.0, 0.4, { uv: signUV('b:gokey') })
  b.box(MAT.paint, '#2a2a2a', 2.28, 2.2 / 5.63 + 0.08, 0.06, 0, 3.0, 0.36)
  b.unframe()
  cols.push({ t: 'box', x0: x - 1.1, x1: x + 1.1, z0: z - 1.1, z1: z + 1.1, mask: MASK.both })
}

// ------------------------------------------------------------------ all places

let BUILT = false

/** Add every place building, rental kiosk and their colliders to the sink (once per sink). */
export function addPlaces(sink: ChunkSink) {
  PLACE_SIGNS.length = 0
  PLACE_DOORS.length = 0
  const cols: Shape[] = []
  for (const p of PLACE_GEO) {
    if (!p.lot) continue
    const c = makeCtx(p, sink)
    if (p.id.startsWith('metro-')) metroEntrance(c)
    else if (p.id === 'petrol') petrol(c)
    else if (p.id === 'busstand') busstand(c)
    else (B[p.id] ?? genericPlace)(c)
    c.b.unframe()
    door(c)
    cols.push(...c.cols)
  }
  for (const r of RENTALS) rentalKiosk(sink, r, cols)
  const lot = PLACE_GEO.find((q) => q.id === 'busstand')
  if (lot?.lot) autoRickshaw(sink.kit(lot.x, lot.z), lot.x + 8, lot.z + 2, Math.PI / 2)
  const lib = PLACE_GEO.find((q) => q.id === 'library')
  if (lib?.lot) for (const s of [-1, 1]) bench(sink.kit(lib.x, lib.z), lib.x + s * 7, lib.z - 0.2, 0)
  setGroup('city:places', cols)
  BUILT = true
}

export const placesBuilt = () => BUILT

function genericPlace(c: Ctx) {
  shop(c, { floors: 2, tint: '#e8dcc0', front: 'glass', bg: '#2a2a2a', fg: '#ffffff', interior: '#ffe0b0' })
}

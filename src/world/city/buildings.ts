/**
 * Building shells: one box (plus podium / crown / stair room) per plan lot and per house filling the block
 * interiors, drawn with the facade material (windows, shopfronts and roofs are procedural, in world space).
 * Shells are merged per 128 m chunk; roofs that are not flat (godown gables, tiled old houses) and rooftop kit
 * go into the chunk's uber batch. Water tanks are one instanced mesh for the whole city.
 */
import * as THREE from 'three'
import { hashStr, mulberry32 } from '../../game/rng'
import { Batch, mix, rgb, shade } from './batch'
import { FK, GS, MAT } from './cityMats'
import { MASK, setGroup, type Shape } from './collide'
import { GROUND_HOLES } from './ground'
import { LAYER } from './layers'
import { signUV } from './signs'
import {
  CITY,
  LOTS,
  PLACE_GEO,
  RESERVED,
  ROADS,
  WATER,
  corridorRect,
  districtAt,
  overlaps,
  type Lot,
  type LotUse,
  type Rect,
  type Side,
  type Style,
} from './plan'

export const CHUNK = 128
export const chunkKey = (x: number, z: number) => `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`

export interface Shell extends Rect {
  id: string
  lot: Lot | null
  use: LotUse
  style: Style
  /** wall top (parapet top for flat roofs, eave for pitched ones) */
  h: number
  floors: number
  floorH: number
  groundH: number
  /** windows stop below this height */
  topY: number
  kind: number
  gs: number
  face: Side
  tint: [number, number, number]
  layer: number
  seed: number
  roof: 'flat' | 'gable' | 'tile'
  /** sides with a neighbour close by (no windows there) */
  party: Partial<Record<Side, boolean>>
  /** tower: podium height (0 = none) */
  podium: number
  inCity: boolean
}

// ------------------------------------------------------------------ palettes

const PAL: Record<string, string[]> = {
  residential: ['#eadfc4', '#f1e4b8', '#e8cbab', '#d9e3c8', '#cfe0e4', '#ddd3e6', '#f2efe6', '#e9b9a0', '#c9d8b8', '#f3d9a4', '#e3c3c9'],
  oldres: ['#d8c6a0', '#c99d7a', '#e3d5b8', '#b7c4a8', '#d6b38a', '#e6dccb', '#c9b48e', '#a9c2b8'],
  market: ['#e9c46a', '#8ecae6', '#f4a6a6', '#a8d5a2', '#f1e3b1', '#d4a5d6', '#f6bd60', '#84a59d', '#e5989b', '#ffd6a5', '#9ad1d4'],
  food: ['#f6c28b', '#f7e1ae', '#e8a87c', '#d9e3c8', '#f2efe6', '#f4b6a0', '#c8dfb0'],
  shopping: ['#e9e4dc', '#d8d0c4', '#cfc6b8', '#f0ebe3', '#c4bcb2', '#dcd2e2'],
  startup: ['#ecebe6', '#d9d6cf', '#cfd4d6', '#e6dccb', '#c4ccd0', '#f0e6da'],
  cbd: ['#cfd3d6', '#bfc5c9', '#e2e0dc', '#a9b2b8', '#d8d2c8'],
  hospital: ['#f3f0ea', '#e6efe9', '#efe6d8', '#e3ebef'],
  apartments: ['#efe9df', '#e8dcc8', '#dfe4e6', '#f3ead7', '#e6d6c6', '#dde3d4'],
  industrial: ['#b8bcbc', '#a7b0b6', '#c9c2b4', '#9fa9a3', '#b9b09e'],
  outskirts: ['#e8dcc0', '#d9c7a3', '#e7c9a9', '#cfd8c0', '#e3d3bb'],
}
PAL.bazaar = PAL.market
PAL.depot = PAL.industrial
const palFor = (st: Style) => PAL[st] ?? PAL.residential

// ------------------------------------------------------------------ shells from lots

/** Shrink a lot by setbacks given relative to its face (front, back, sides). */
function inset(l: Rect, face: Side, front: number, back: number, side: number): Rect {
  const r = { x0: l.x0 + side, x1: l.x1 - side, z0: l.z0 + side, z1: l.z1 - side }
  if (face === 's') ((r.z1 = l.z1 - front), (r.z0 = l.z0 + back))
  if (face === 'n') ((r.z0 = l.z0 + front), (r.z1 = l.z1 - back))
  if (face === 'e') ((r.x1 = l.x1 - front), (r.x0 = l.x0 + back), (r.z0 = l.z0 + side), (r.z1 = l.z1 - side))
  if (face === 'w') ((r.x0 = l.x0 + front), (r.x1 = l.x1 - back), (r.z0 = l.z0 + side), (r.z1 = l.z1 - side))
  if (face === 'n' || face === 's') ((r.x0 = l.x0 + side), (r.x1 = l.x1 - side))
  return r
}

const SETBACK: Record<LotUse, [front: number, back: number, side: number]> = {
  shophouse: [0, 0.5, 0],
  house: [2.4, 1, 0.35],
  apartment: [3.2, 1.5, 1.2],
  office: [3.5, 1, 0.8],
  tower: [5, 2, 2],
  warehouse: [5, 1, 1],
}

function shellOfLot(l: Lot): Shell {
  const rand = mulberry32(hashStr(`lot:${l.id}`))
  const [sf, sb, ss] = SETBACK[l.use]
  const depth = l.face === 'n' || l.face === 's' ? l.z1 - l.z0 : l.x1 - l.x0
  const k = Math.min(1, (depth - 5) / Math.max(0.1, sf + sb))
  const fp = inset(l, l.face, sf * k, sb * k, ss)
  const pal = palFor(l.style)
  let tint = rgb(pal[Math.floor(rand() * pal.length)])
  let layer: number = LAYER.plaster
  let kind: number = FK.resi
  let gs: number = GS.none
  let roof: Shell['roof'] = 'flat'
  const floors = Math.max(1, l.floors)
  let floorH = (l.h - 0.6) / floors
  let groundH = floorH
  let h = l.h + 0.3
  let topY = l.h - 0.6
  let podium = 0
  const old = l.style === 'oldres' || l.style === 'market' || l.style === 'bazaar'
  switch (l.use) {
    case 'house':
      kind = l.style === 'oldres' ? (rand() < 0.75 ? FK.oldhouse : FK.resi) : rand() < 0.15 ? FK.oldhouse : FK.resi
      groundH = 0
      if (kind === FK.oldhouse && floors <= 2 && rand() < 0.55) {
        roof = 'tile'
        h = l.h - 0.4
        topY = h - 0.3
      }
      if (old && rand() < 0.18) layer = LAYER.brick
      break
    case 'shophouse':
      kind = old && rand() < 0.35 ? FK.oldhouse : FK.resi
      gs = GS.shops
      groundH = Math.max(3.1, floorH)
      if (old && rand() < 0.12) layer = LAYER.brick
      break
    case 'apartment':
      kind = FK.apart
      gs = GS.stilt
      groundH = Math.max(2.8, floorH)
      break
    case 'office':
      kind = (l.style === 'cbd' || l.style === 'startup') && rand() < 0.35 ? FK.curtain : FK.office
      gs = GS.lobby
      groundH = floorH * 1.25
      if (rand() < 0.4) layer = LAYER.concrete
      break
    case 'tower':
      kind = FK.curtain
      gs = GS.lobby
      groundH = floorH * 1.4
      podium = Math.min(3, floors - 4) > 0 ? groundH + floorH * 2 : 0
      layer = LAYER.concrete
      tint = rgb(PAL.cbd[Math.floor(rand() * PAL.cbd.length)])
      break
    case 'warehouse':
      kind = FK.shed
      gs = GS.doors
      floorH = l.h / floors
      groundH = Math.min(5, l.h)
      h = l.h
      topY = l.h - 0.3
      roof = 'gable'
      layer = rand() < 0.55 ? LAYER.metalV : LAYER.concrete
      if (layer === LAYER.metalV) tint = rgb(['#b9c4c9', '#9fb3bf', '#c9c1b0', '#a8b8a0', '#c7a998'][Math.floor(rand() * 5)])
      break
  }
  return {
    ...fp,
    id: `lot:${l.id}`,
    lot: l,
    use: l.use,
    style: l.style,
    h,
    floors,
    floorH,
    groundH,
    topY,
    kind,
    gs,
    face: l.face,
    tint,
    layer,
    seed: l.seed,
    roof,
    party: {},
    podium,
    inCity: true,
  }
}

// ------------------------------------------------------------------ houses filling the block interiors

const CORRIDORS = ROADS.map(corridorRect)

function fillShells(existing: Rect[]): Shell[] {
  const rand = mulberry32(hashStr('city-fill-v1'))
  const blockers: Rect[] = [
    ...CORRIDORS.map((c) => ({ x0: c.x0 - 1.5, x1: c.x1 + 1.5, z0: c.z0 - 1.5, z1: c.z1 + 1.5 })),
    ...existing.map((c) => ({ x0: c.x0 - 1.4, x1: c.x1 + 1.4, z0: c.z0 - 1.4, z1: c.z1 + 1.4 })),
    ...RESERVED.map((c) => ({ x0: c.x0 - 1.5, x1: c.x1 + 1.5, z0: c.z0 - 1.5, z1: c.z1 + 1.5 })),
    ...GROUND_HOLES,
    ...WATER.map((w) => ({ x0: w.x - w.rx - 3, x1: w.x + w.rx + 3, z0: w.z - w.rz - 3, z1: w.z + w.rz + 3 })),
  ]
  // bucket blockers on a coarse grid
  const G = 32
  const grid = new Map<string, Rect[]>()
  const addTo = (r: Rect) => {
    for (let i = Math.floor(r.x0 / G); i <= Math.floor(r.x1 / G); i++)
      for (let j = Math.floor(r.z0 / G); j <= Math.floor(r.z1 / G); j++) {
        const k = `${i},${j}`
        let l = grid.get(k)
        if (!l) grid.set(k, (l = []))
        l.push(r)
      }
  }
  blockers.forEach(addTo)
  const free = (r: Rect) => {
    for (let i = Math.floor(r.x0 / G); i <= Math.floor(r.x1 / G); i++)
      for (let j = Math.floor(r.z0 / G); j <= Math.floor(r.z1 / G); j++) {
        const l = grid.get(`${i},${j}`)
        if (l) for (const b of l) if (overlaps(r, b)) return false
      }
    return true
  }
  const out: Shell[] = []
  const OUT = 150
  const area: Rect = { x0: CITY.x0 - OUT, x1: CITY.x1 + OUT, z0: CITY.z0 - OUT, z1: CITY.z1 + OUT }
  const step = 11
  let n = 0
  for (let x = area.x0; x < area.x1; x += step)
    for (let z = area.z0; z < area.z1; z += step) {
      const inCity = x >= CITY.x0 && x <= CITY.x1 && z >= CITY.z0 && z <= CITY.z1
      const tries = inCity ? 3 : 1
      for (let t = 0; t < tries; t++) {
        if (!inCity && rand() < 0.62) continue
        const w = 6 + rand() * 7
        const d = 6 + rand() * 7
        const cx = x + rand() * step
        const cz = z + rand() * step
        const r: Rect = { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 }
        const rin = r.x0 >= CITY.x0 && r.x1 <= CITY.x1 && r.z0 >= CITY.z0 && r.z1 <= CITY.z1
        const rout = r.x1 < CITY.x0 - 4 || r.x0 > CITY.x1 + 4 || r.z1 < CITY.z0 - 4 || r.z0 > CITY.z1 + 4
        if (!rin && !rout) continue
        if (!free(r)) continue
        addTo({ x0: r.x0 - 1.1, x1: r.x1 + 1.1, z0: r.z0 - 1.1, z1: r.z1 + 1.1 })
        const d0 = districtAt(cx, cz)
        const st: Style = rin ? d0.style : 'outskirts'
        const industrial = st === 'industrial' || st === 'depot'
        const floors = industrial ? 1 : rout ? 1 + Math.floor(rand() * 2) : 2 + Math.floor(Math.pow(rand(), 1.5) * 3)
        const fh = industrial ? 5 : 3.05
        const pal = palFor(st)
        const kind = industrial ? FK.shed : st === 'oldres' || rout ? (rand() < 0.6 ? FK.oldhouse : FK.resi) : rand() < 0.2 ? FK.oldhouse : FK.resi
        const roof: Shell['roof'] = industrial ? 'gable' : kind === FK.oldhouse && floors <= 2 && rand() < (rout ? 0.7 : 0.4) ? 'tile' : 'flat'
        const hh = floors * fh + (industrial || roof === 'tile' ? 0 : 0.9)
        out.push({
          ...r,
          id: `fill:${n++}`,
          lot: null,
          use: industrial ? 'warehouse' : 'house',
          style: st,
          h: hh,
          floors,
          floorH: fh,
          groundH: 0,
          topY: floors * fh - (industrial ? 0.3 : 0),
          kind,
          gs: industrial ? GS.doors : GS.none,
          face: (['n', 's', 'e', 'w'] as Side[])[Math.floor(rand() * 4)],
          tint: industrial ? rgb(['#b9c4c9', '#9fb3bf', '#c9c1b0', '#b8bcbc'][Math.floor(rand() * 4)]) : rgb(pal[Math.floor(rand() * pal.length)]),
          layer: industrial ? LAYER.metalV : rand() < 0.1 ? LAYER.brick : LAYER.plaster,
          seed: rand(),
          roof,
          party: {},
          podium: 0,
          inCity: rin,
        })
      }
    }
  return out
}

// ------------------------------------------------------------------ the shell list

function markParty(shells: Shell[]) {
  const G = 32
  const grid = new Map<string, Shell[]>()
  for (const s of shells)
    for (let i = Math.floor(s.x0 / G); i <= Math.floor(s.x1 / G); i++)
      for (let j = Math.floor(s.z0 / G); j <= Math.floor(s.z1 / G); j++) {
        const k = `${i},${j}`
        let l = grid.get(k)
        if (!l) grid.set(k, (l = []))
        l.push(s)
      }
  const near = (s: Shell, r: Rect) => {
    for (let i = Math.floor(r.x0 / G); i <= Math.floor(r.x1 / G); i++)
      for (let j = Math.floor(r.z0 / G); j <= Math.floor(r.z1 / G); j++)
        for (const o of grid.get(`${i},${j}`) ?? []) if (o !== s && overlaps(r, o) && o.h > 2.5) return true
    return false
  }
  const places = PLACE_GEO.filter((p) => p.lot).map((p) => p.lot!)
  const gap = 1.6
  for (const s of shells) {
    const strips: Record<Side, Rect> = {
      n: { x0: s.x0 + 0.5, x1: s.x1 - 0.5, z0: s.z0 - gap, z1: s.z0 - 0.01 },
      s: { x0: s.x0 + 0.5, x1: s.x1 - 0.5, z0: s.z1 + 0.01, z1: s.z1 + gap },
      w: { x0: s.x0 - gap, x1: s.x0 - 0.01, z0: s.z0 + 0.5, z1: s.z1 - 0.5 },
      e: { x0: s.x1 + 0.01, x1: s.x1 + gap, z0: s.z0 + 0.5, z1: s.z1 - 0.5 },
    }
    for (const side of ['n', 's', 'e', 'w'] as Side[]) {
      if (side === s.face) continue
      if (near(s, strips[side]) || places.some((p) => overlaps(strips[side], p))) s.party[side] = true
    }
  }
}

let SHELL_CACHE: Shell[] | null = null

/** Every building shell in and around the city (built once). */
export function shells(): Shell[] {
  if (SHELL_CACHE) return SHELL_CACHE
  const fromLots = LOTS.map(shellOfLot)
  const fill = fillShells([...LOTS, ...PLACE_GEO.filter((p) => p.lot).map((p) => p.lot!)])
  const all = [...fromLots, ...fill]
  markParty(all)
  // the interior houses are solid for people and vehicles alike
  const shapes: Shape[] = fill.filter((s) => s.inCity).map((s) => ({ t: 'box', x0: s.x0, z0: s.z0, x1: s.x1, z1: s.z1, mask: MASK.both }))
  setGroup('city:fill', shapes)
  SHELL_CACHE = all
  return all
}

// ------------------------------------------------------------------ facade geometry

class FacadeGeo {
  pos: number[] = []
  nrm: number[] = []
  col: number[] = []
  f0: number[] = []
  f1: number[] = []
  f2: number[] = []
  idx: number[] = []

  face(c: number[][], n: [number, number, number], tint: [number, number, number], layer: number, f0: number[], f1: number[], f2: number[]) {
    const a = this.pos.length / 3
    for (const p of c) {
      this.pos.push(p[0], p[1], p[2])
      this.nrm.push(Math.round(n[0] * 127), Math.round(n[1] * 127), Math.round(n[2] * 127), 0)
      this.col.push(tint[0], tint[1], tint[2], layer)
      this.f0.push(...f0)
      this.f1.push(...f1)
      this.f2.push(...f2)
    }
    this.idx.push(a, a + 1, a + 2, a, a + 2, a + 3)
  }

  build(): THREE.BufferGeometry | null {
    if (!this.pos.length) return null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.nrm), 4, true))
    g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(this.col), 4, true))
    g.setAttribute('aF0', new THREE.Float32BufferAttribute(this.f0, 4))
    g.setAttribute('aF1', new THREE.Float32BufferAttribute(this.f1, 4))
    g.setAttribute('aF2', new THREE.Float32BufferAttribute(this.f2, 4))
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1))
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
}

const PITCH: Record<number, number> = {
  [FK.plain]: 3,
  [FK.resi]: 3.0,
  [FK.office]: 1.55,
  [FK.curtain]: 1.5,
  [FK.shed]: 4.6,
  [FK.oldhouse]: 2.5,
  [FK.apart]: 3.3,
}

export interface BoxSpec {
  x0: number
  z0: number
  x1: number
  z1: number
  y0: number
  y1: number
  kind: number
  /** kinds per side override (party walls) */
  plain?: Partial<Record<Side, boolean>>
  front: Side
  gs: number
  floorH: number
  groundH: number
  topY: number
  seed: number
  tint: [number, number, number]
  layer: number
  roof: boolean
}

export function windowGrid(kind: number, start: number, len: number, seed: number) {
  if (kind === FK.plain) return [start, 3, 0]
  const pitch = PITCH[kind] * (kind === FK.resi || kind === FK.apart ? 0.9 + ((seed * 7.3) % 1) * 0.25 : 1)
  const margin = kind === FK.curtain ? 0.25 : kind === FK.office ? 0.5 : 0.7
  const n = Math.max(0, Math.floor((len - 2 * margin) / pitch))
  return [start + (len - n * pitch) / 2, pitch, n]
}

function addBox(G: FacadeGeo, b: BoxSpec) {
  const { x0, z0, x1, z1, y0, y1 } = b
  const sides: { side: Side; c: number[][]; n: [number, number, number]; start: number; len: number }[] = [
    { side: 's', c: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], n: [0, 0, 1], start: x0, len: x1 - x0 },
    { side: 'n', c: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], n: [0, 0, -1], start: x0, len: x1 - x0 },
    { side: 'e', c: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], n: [1, 0, 0], start: z0, len: z1 - z0 },
    { side: 'w', c: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], n: [-1, 0, 0], start: z0, len: z1 - z0 },
  ]
  for (const s of sides) {
    const front = s.side === b.front
    const kind = b.plain?.[s.side] ? FK.plain : b.kind
    const [a0, pitch, n] = windowGrid(kind, s.start, s.len, b.seed)
    const gs = front ? b.gs : GS.none
    let bays = 1
    if (gs === GS.shops) bays = Math.max(1, Math.min(6, Math.round(s.len / 3.8)))
    else if (gs === GS.lobby) bays = Math.max(1, Math.round(s.len / 6))
    else if (gs === GS.stilt) bays = Math.max(1, Math.round(s.len / 5))
    else if (gs === GS.doors) bays = Math.max(1, Math.round(s.len / 7))
    G.face(s.c, s.n, b.tint, b.layer, [a0, pitch, n, kind], [b.floorH, b.groundH, b.topY, b.seed], [s.start, s.len, gs, bays])
  }
  if (b.roof)
    G.face(
      [
        [x0, y1, z1],
        [x1, y1, z1],
        [x1, y1, z0],
        [x0, y1, z0],
      ],
      [0, 1, 0],
      b.tint,
      b.layer,
      [x0, z0, x1, z1],
      [0, 0, 0, b.seed],
      [0, 0, 0, 0],
    )
}

/** Stair room on the terrace: which corner (toward the back of the building). */
function backCorner(s: Shell): [number, number] {
  const bx = s.face === 'e' ? s.x0 + 1.8 : s.face === 'w' ? s.x1 - 1.8 : s.seed < 0.5 ? s.x0 + 1.8 : s.x1 - 1.8
  const bz = s.face === 's' ? s.z0 + 1.8 : s.face === 'n' ? s.z1 - 1.8 : s.seed < 0.5 ? s.z0 + 1.8 : s.z1 - 1.8
  return [bx, bz]
}

function addShell(G: FacadeGeo, s: Shell) {
  const base = {
    kind: s.kind,
    plain: s.party,
    front: s.face,
    gs: s.gs,
    floorH: s.floorH,
    groundH: s.groundH,
    topY: s.topY,
    seed: s.seed,
    tint: s.tint,
    layer: s.layer,
  }
  if (s.podium > 0 && s.x1 - s.x0 > 12 && s.z1 - s.z0 > 12) {
    // podium with the lobby, then a slimmer glass shaft
    addBox(G, { ...base, x0: s.x0, z0: s.z0, x1: s.x1, z1: s.z1, y0: 0, y1: s.podium, kind: FK.office, topY: s.podium - 0.6, roof: true })
    const k = 2.2
    addBox(G, { ...base, x0: s.x0 + k, z0: s.z0 + k, x1: s.x1 - k, z1: s.z1 - k, y0: s.podium, y1: s.h, gs: GS.none, groundH: s.podium, roof: true })
    // crown
    const c = 1.2
    addBox(G, { ...base, x0: s.x0 + k + c, z0: s.z0 + k + c, x1: s.x1 - k - c, z1: s.z1 - k - c, y0: s.h, y1: s.h + 3.2, kind: FK.plain, gs: GS.none, roof: true, tint: shade(s.tint, 0.85) })
    return
  }
  addBox(G, { ...base, x0: s.x0, z0: s.z0, x1: s.x1, z1: s.z1, y0: 0, y1: s.h, roof: s.roof === 'flat' })
  if (s.roof === 'flat' && s.use !== 'warehouse' && s.x1 - s.x0 > 6 && s.z1 - s.z0 > 6 && s.floors >= 2) {
    // stair room (mumty) with its door
    const [bx, bz] = backCorner(s)
    const mh = 2.5
    addBox(G, {
      ...base,
      x0: bx - 1.4,
      x1: bx + 1.4,
      z0: bz - 1.4,
      z1: bz + 1.4,
      y0: s.h - 0.9,
      y1: s.h - 0.9 + mh,
      kind: FK.plain,
      plain: {},
      gs: GS.none,
      floorH: 3,
      groundH: 0,
      topY: 0,
      roof: true,
    })
  }
  if (s.use === 'office' && s.floors >= 6) {
    // lift machine room and a services box
    const cxm = (s.x0 + s.x1) / 2
    const czm = (s.z0 + s.z1) / 2
    addBox(G, { ...base, x0: cxm - 2.5, x1: cxm + 2.5, z0: czm - 2, z1: czm + 2, y0: s.h - 0.9, y1: s.h + 2.6, kind: FK.plain, plain: {}, gs: GS.none, roof: true, tint: shade(s.tint, 0.9) })
  }
}

/** Facade geometry of a list of shells (plus any extra facade boxes, e.g. place buildings in the same chunk). */
export function buildShellChunk(list: Shell[], extra: BoxSpec[] = []): THREE.BufferGeometry | null {
  const G = new FacadeGeo()
  for (const s of list) addShell(G, s)
  for (const b of extra) addBox(G, b)
  return G.build()
}

// ------------------------------------------------------------------ roofs and rooftop kit (uber)

export function addRoofKit(b: Batch, s: Shell) {
  const rand = mulberry32(hashStr(s.id + ':roof'))
  const w = s.x1 - s.x0
  const d = s.z1 - s.z0
  const cx = (s.x0 + s.x1) / 2
  const cz = (s.z0 + s.z1) / 2
  if (s.roof === 'gable') {
    // godown: corrugated sheet or asbestos gable along the long side, ridge vent
    const alongX = w >= d
    const span = alongX ? d : w
    const len = alongX ? w : d
    const rise = span * 0.22
    const mat = rand() < 0.5 ? MAT.asbestos : MAT.metalV
    const col = mat === MAT.asbestos ? mix('#c9c6bf', '#8f8b84', rand() * 0.5) : rgb(['#9aa7ad', '#7f8f99', '#a35b3c', '#6f8a73', '#b0b3b5'][Math.floor(rand() * 5)])
    b.prism(mat, col, span + 0.8, rise, len + 0.6, cx, s.h, cz, { ry: alongX ? Math.PI / 2 : 0, uv: 2, ends: false })
    // gable end walls (triangles) in the wall colour
    b.prism(MAT.concrete, mix(s.tint, '#9a958c', 0.4), span, rise * 0.9, len, cx, s.h, cz, { ry: alongX ? Math.PI / 2 : 0, uv: 2 })
    b.box(MAT.steel, '#7d8489', alongX ? len * 0.6 : 0.5, 0.35, alongX ? 0.5 : len * 0.6, cx, s.h + rise + 0.12, cz)
    return
  }
  if (s.roof === 'tile') {
    // Mangalore-tile pitched roof, ridge along the frontage
    const alongX = s.face === 'n' || s.face === 's' ? true : false
    const span = alongX ? d : w
    const len = alongX ? w : d
    const rise = span * 0.32
    const col = mix('#b4553a', '#7a3a2a', rand() * 0.6)
    b.prism(MAT.rooftile, col, span + 1.0, rise, len + 0.7, cx, s.h, cz, { ry: alongX ? Math.PI / 2 : 0, uv: 2, ends: false })
    b.prism(MAT.plaster, s.tint, span, rise * 0.9, len, cx, s.h, cz, { ry: alongX ? Math.PI / 2 : 0, uv: 2 })
    return
  }
  if (s.podium > 0) {
    // tower: its name high on the front of the shaft, a mast and an aircraft-warning light
    const top = s.h + 3.2
    const k = 2.2
    const key = `tower:${Math.floor(s.seed * 8) % 8}`
    const fw = (s.face === 'n' || s.face === 's' ? w : d) - 2 * k
    const sw = Math.min(fw * 0.7, 14)
    const sh = sw / 4.7
    const ry = s.face === 's' ? 0 : s.face === 'n' ? Math.PI : s.face === 'e' ? Math.PI / 2 : -Math.PI / 2
    const fx = s.face === 'e' ? s.x1 - k + 0.06 : s.face === 'w' ? s.x0 + k - 0.06 : cx
    const fz = s.face === 's' ? s.z1 - k + 0.06 : s.face === 'n' ? s.z0 + k - 0.06 : cz
    b.quad(MAT.sign, '#ffffff', sw, sh, fx, s.h - sh / 2 - 1.2, fz, { ry, uv: signUV(key) })
    b.cyl(MAT.steel, '#c9ccd0', 0.12, 0.2, 8, 6, cx, top + 4, cz)
    b.sphere(MAT.neon, '#ff3020', 0.25, cx, top + 8.2, cz, { w: 6, h: 4 })
    return
  }
  // flat terrace: water tanks, solar heater, dish, clothes line, plants
  const H = s.h - 0.9
  for (const t of tankSpots([s])) addTank(b, t.x, t.y, t.z, t.s)
  if (w > 5 && d > 5) {
    if (rand() < 0.45) {
      // solar water heater: tilted panel on a frame
      const px = cx + (rand() - 0.5) * (w - 3)
      const pz = cz + (rand() - 0.5) * (d - 3)
      b.box(MAT.glass, '#1d2a3a', 1.9, 0.08, 1.1, px, H + 0.85, pz, { rx: -0.6 })
      b.cyl(MAT.steel, '#d6d6d0', 0.18, 0.18, 1.9, 8, px, H + 1.35, pz - 0.35, { rz: Math.PI / 2 })
      b.box(MAT.steel, '#8c9196', 0.05, 0.7, 0.05, px - 0.9, H + 0.35, pz + 0.4)
      b.box(MAT.steel, '#8c9196', 0.05, 0.7, 0.05, px + 0.9, H + 0.35, pz + 0.4)
    }
    if (rand() < 0.35) {
      const px = cx + (rand() - 0.5) * (w - 2)
      const pz = cz + (rand() - 0.5) * (d - 2)
      b.sphere(MAT.paint, '#e9e9e4', 0.45, px, H + 1.2, pz, { dome: true, sy: 0.35, w: 10, h: 3 })
      b.cyl(MAT.steel, '#6d7276', 0.03, 0.03, 1.2, 4, px, H + 0.6, pz)
    }
    if (rand() < 0.5) {
      // clothes line with drying clothes
      const px = cx + (rand() - 0.5) * (w - 4)
      const pz = cz + (rand() - 0.5) * (d - 3)
      const L = 3 + rand() * 2
      b.cyl(MAT.steel, '#6d7276', 0.025, 0.025, 1.7, 4, px - L / 2, H + 0.85, pz)
      b.cyl(MAT.steel, '#6d7276', 0.025, 0.025, 1.7, 4, px + L / 2, H + 0.85, pz)
      b.box(MAT.rubber, '#333333', L, 0.02, 0.02, px, H + 1.68, pz)
      const cloth = ['#b33a3a', '#e0c040', '#3a6db3', '#efeae0', '#4f8a4a', '#d36d9e', '#f08a3c']
      for (let x = -L / 2 + 0.4; x < L / 2 - 0.3; x += 0.5 + rand() * 0.3)
        b.box(MAT.fabric, cloth[Math.floor(rand() * cloth.length)], 0.42, 0.5 + rand() * 0.4, 0.02, px + x, H + 1.4 - rand() * 0.15, pz, { uv: 0 })
    }
    if (rand() < 0.4) {
      // potted plants along the parapet
      const n = 2 + Math.floor(rand() * 4)
      const along = s.face === 'n' || s.face === 's'
      const fz = s.face === 's' ? s.z1 - 0.5 : s.face === 'n' ? s.z0 + 0.5 : cz
      const fx = s.face === 'e' ? s.x1 - 0.5 : s.face === 'w' ? s.x0 + 0.5 : cx
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n - 0.5
        const px = along ? cx + t * (w - 2) : fx
        const pz = along ? fz : cz + t * (d - 2)
        b.cyl(MAT.paint, '#9b5a3c', 0.22, 0.16, 0.4, 7, px, H + 0.2, pz)
        b.sphere(MAT.leaf, mix('#3f7a3a', '#6a9a3a', rand()), 0.35, px, H + 0.6, pz, { w: 6, h: 4 })
      }
    }
  }
}

// ------------------------------------------------------------------ water tanks (instanced, city wide)

export interface TankSpot {
  x: number
  y: number
  z: number
  s: number
}

export function tankSpots(list: Shell[]): TankSpot[] {
  const out: TankSpot[] = []
  for (const s of list) {
    if (s.roof !== 'flat' || s.use === 'warehouse') continue
    const w = s.x1 - s.x0
    const d = s.z1 - s.z0
    if (w < 4.5 || d < 4.5) continue
    const rand = mulberry32(hashStr(s.id + ':tank'))
    const n = s.use === 'apartment' || s.use === 'office' ? 2 + Math.floor(rand() * 3) : s.use === 'tower' ? 0 : rand() < 0.92 ? 1 + Math.floor(rand() * 1.6) : 0
    const [bx, bz] = backCorner(s)
    const mumty = s.floors >= 2 && w > 6 && d > 6
    for (let i = 0; i < n; i++) {
      // on top of the stair room if there is one, else on a stand near the back
      const top = mumty && i === 0
      const x = top ? bx + (rand() - 0.5) * 0.6 : THREE.MathUtils.clamp(bx + (i % 2 ? 1 : -1) * (2.2 + i * 1.3) * (s.x1 - bx > bx - s.x0 ? 1 : -1), s.x0 + 1, s.x1 - 1)
      const z = top ? bz + (rand() - 0.5) * 0.6 : THREE.MathUtils.clamp(bz + (rand() - 0.5) * 2, s.z0 + 1, s.z1 - 1)
      const y = top ? s.h - 0.9 + 2.5 : s.h - 0.9
      out.push({ x, y, z, s: s.use === 'house' || s.use === 'shophouse' ? 0.85 + rand() * 0.3 : 1.1 + rand() * 0.25 })
    }
  }
  return out
}

/** A black rooftop water tank (1000 l), ribbed, with a lid, on a concrete block; (x, y, z) = its base. */
export function addTank(b: Batch, x: number, y: number, z: number, s: number) {
  b.box(MAT.concrete, '#8d8a83', 1.3 * s, 0.08, 0.9 * s, x, y + 0.04, z)
  b.cyl(MAT.gloss, '#1b1c1e', 0.62 * s, 0.6 * s, 1.15 * s, 10, x, y + 0.08 + 0.575 * s, z, { caps: false })
  b.cyl(MAT.gloss, '#232427', 0.64 * s, 0.64 * s, 0.06 * s, 10, x, y + 0.08 + 0.62 * s, z, { caps: false })
  b.sphere(MAT.gloss, '#1b1c1e', 0.62 * s, x, y + 0.08 + 1.15 * s, z, { dome: true, sy: 0.32, w: 10, h: 2 })
  b.cyl(MAT.gloss, '#2a2b2e', 0.2 * s, 0.22 * s, 0.12 * s, 8, x, y + 0.08 + 1.37 * s, z, { caps: true })
}

/**
 * Near detail for the buildings on plan lots, built per chunk when the player comes close: shopfronts with
 * painted boards from the sign atlas, rolling shutters, awnings and goods, sunshades and balconies with MS grills,
 * AC units, compound walls and gates, apartment name stones, office canopies, godown boards and yards.
 * Everything is drawn in the lot's front frame: x along the frontage, +z out toward the road, z = 0 the facade.
 */
import { hashStr, mulberry32 } from '../../game/rng'
import { Batch, mix, shade } from './batch'
import { FK, MAT } from './cityMats'
import { MASK, type Shape } from './collide'
import { windowGrid, type Shell } from './buildings'
import { acUnit, twoWheeler } from './models'
import { APT_NAMES, GODOWN_NAMES, OFFICE_NAMES, SHOP_COUNT, signUV } from './signs'

export interface Frame {
  ox: number
  oz: number
  ry: number
  /** frontage and depth of the building */
  W: number
  D: number
  /** lot frontage (≥ W) and distance from the facade to the lot's front edge */
  LW: number
  sf: number
  /** along-axis centre and the sign mapping world-along → local x */
  ac: number
  sgn: number
}

export function frontFrame(s: Shell): Frame {
  const l = s.lot
  const cx = (s.x0 + s.x1) / 2
  const cz = (s.z0 + s.z1) / 2
  switch (s.face) {
    case 's':
      return { ox: cx, oz: s.z1, ry: 0, W: s.x1 - s.x0, D: s.z1 - s.z0, LW: l ? l.x1 - l.x0 : s.x1 - s.x0, sf: l ? l.z1 - s.z1 : 0, ac: cx, sgn: 1 }
    case 'n':
      return { ox: cx, oz: s.z0, ry: Math.PI, W: s.x1 - s.x0, D: s.z1 - s.z0, LW: l ? l.x1 - l.x0 : s.x1 - s.x0, sf: l ? s.z0 - l.z0 : 0, ac: cx, sgn: -1 }
    case 'e':
      return { ox: s.x1, oz: cz, ry: Math.PI / 2, W: s.z1 - s.z0, D: s.x1 - s.x0, LW: l ? l.z1 - l.z0 : s.z1 - s.z0, sf: l ? l.x1 - s.x1 : 0, ac: cz, sgn: -1 }
    default:
      return { ox: s.x0, oz: cz, ry: -Math.PI / 2, W: s.z1 - s.z0, D: s.x1 - s.x0, LW: l ? l.z1 - l.z0 : s.z1 - s.z0, sf: l ? s.x0 - l.x0 : 0, ac: cz, sgn: 1 }
  }
}

/** Local (x, z) in a front frame → world. */
export function toWorld(f: Frame, x: number, z: number): [number, number] {
  const c = Math.cos(f.ry)
  const s = Math.sin(f.ry)
  return [f.ox + c * x + s * z, f.oz - s * x + c * z]
}

// ------------------------------------------------------------------ shop plans (shared by geometry and colliders)

export interface Bay {
  x: number
  w: number
  sign: string
  /** shutter bottom as a fraction of the opening (1 = fully open) */
  shutter: number
  awning: string | null
  display: 'crates' | 'sacks' | 'rack' | 'flowers' | null
  counter: boolean
  goods: string[]
}

const GOODS = ['#d2461c', '#e8b02a', '#3a6db3', '#7cb342', '#efeae0', '#a33b2f', '#f08a3c', '#6d4c9f', '#2a9d8f']
const AWN = ['#c8102e', '#1f5fa8', '#2f8a3a', '#f2a51a', '#7a2d8a', '#d9480f', '#0f766e']

export function shopBays(s: Shell): Bay[] {
  const f = frontFrame(s)
  const nb = Math.max(1, Math.min(6, Math.round(f.W / 3.8)))
  const bw = f.W / nb
  const rand = mulberry32(hashStr(s.id + ':shop'))
  const base = hashStr(s.id)
  const out: Bay[] = []
  for (let i = 0; i < nb; i++) {
    const r = rand()
    out.push({
      x: -f.W / 2 + (i + 0.5) * bw,
      w: bw,
      sign: `shop:${(base + i * 13) % SHOP_COUNT}`,
      shutter: r < 0.25 ? 0.25 + rand() * 0.5 : 1,
      awning: rand() < 0.45 ? AWN[Math.floor(rand() * AWN.length)] : null,
      display: rand() < 0.32 ? (['crates', 'sacks', 'rack', 'flowers'] as const)[Math.floor(rand() * 4)] : null,
      counter: rand() < 0.4,
      goods: [GOODS[Math.floor(rand() * GOODS.length)], GOODS[Math.floor(rand() * GOODS.length)], GOODS[Math.floor(rand() * GOODS.length)]],
    })
  }
  return out
}

/** Solid bits that stand on the sidewalk in front of lots (goods displays). */
export function lotColliders(list: Shell[]): Shape[] {
  const out: Shape[] = []
  for (const s of list) {
    if (!s.lot || s.use !== 'shophouse') continue
    const f = frontFrame(s)
    for (const b of shopBays(s)) {
      if (!b.display) continue
      const [x0, z0] = toWorld(f, b.x - b.w * 0.32, 0)
      const [x1, z1] = toWorld(f, b.x + b.w * 0.32, 0.85)
      out.push({ t: 'box', x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), mask: MASK.walk })
    }
  }
  return out
}

// ------------------------------------------------------------------ pieces

const GRILL = '#2b2f33'

function grillRail(b: Batch, x: number, w: number, y: number, z: number, h: number, col = GRILL) {
  b.box(MAT.steel, col, w, 0.05, 0.05, x, y + h, z)
  b.box(MAT.steel, col, w, 0.03, 0.03, x, y + 0.1, z)
  const n = Math.max(2, Math.round(w / 0.16))
  // bars as a few thick strips read as a grill from the street; cheap
  for (let i = 0; i <= n; i += 1) b.box(MAT.steel, col, 0.02, h, 0.02, x - w / 2 + (i * w) / n, y + h / 2, z)
}

function sunshades(b: Batch, s: Shell, f: Frame, rand: () => number) {
  const band = shade(s.tint, 0.86)
  const top = s.topY
  for (let k = 0; ; k++) {
    const y = s.groundH + k * s.floorH + s.floorH * 0.83
    if (y > top - 0.2) break
    b.box(MAT.concrete, band, f.W + 0.1, 0.08, 0.45, 0, y, 0.22, { uv: 2 })
  }
  // floor bands
  for (let k = 1; ; k++) {
    const y = s.groundH + (k - 1) * s.floorH
    if (y > top - 0.5 || k > 30) break
    if (k > 1) b.box(MAT.plaster, band, f.W + 0.06, 0.16, 0.06, 0, y, 0.03, { uv: 2 })
  }
  void rand
}

function balconies(b: Batch, s: Shell, f: Frame, rand: () => number) {
  const cloth = ['#b33a3a', '#e0c040', '#3a6db3', '#efeae0', '#4f8a4a', '#d36d9e', '#f08a3c']
  if (s.kind === FK.apart) {
    const start = s.face === 'n' || s.face === 's' ? s.x0 : s.z0
    const [a0, pitch, n] = windowGrid(FK.apart, start, f.W, s.seed)
    for (let c = 1; c < n; c += 3) {
      const x = f.sgn * (a0 + (c + 0.5) * pitch - f.ac)
      const bw = pitch * 0.94
      for (let k = 0; ; k++) {
        const y = s.groundH + k * s.floorH
        if (y > s.topY - 1 || k > 40) break
        if (k === 0 && s.groundH < 2) continue
        b.box(MAT.concrete, shade(s.tint, 0.92), bw, 0.14, 1.1, x, y + 0.07, 0.55, { uv: 2 })
        b.box(MAT.plaster, s.tint, bw, 0.95, 0.06, x, y + 0.6, 1.07, { uv: 2 })
        b.box(MAT.steel, GRILL, bw, 0.04, 0.04, x, y + 1.12, 1.07)
        if (rand() < 0.35) b.box(MAT.fabric, cloth[Math.floor(rand() * cloth.length)], 0.5, 0.6, 0.02, x - bw * 0.2 + rand() * bw * 0.4, y + 1.0, 1.12, { uv: 0 })
      }
    }
    return
  }
  if (s.floors < 2) return
  for (let k = s.groundH > 1 ? 0 : 1; k < s.floors - (s.groundH > 1 ? 1 : 0); k++) {
    if (rand() > 0.45) continue
    const y = s.groundH + k * s.floorH
    const bw = Math.min(f.W * (0.35 + rand() * 0.3), 6)
    const x = (rand() - 0.5) * (f.W - bw)
    b.box(MAT.concrete, shade(s.tint, 0.9), bw, 0.14, 0.95, x, y + 0.07, 0.47, { uv: 2 })
    grillRail(b, x, bw, y + 0.14, 0.92, 0.9)
    if (rand() < 0.5) {
      const n = 2 + Math.floor(rand() * 3)
      for (let i = 0; i < n; i++) b.box(MAT.fabric, cloth[Math.floor(rand() * cloth.length)], 0.42, 0.55, 0.02, x - bw / 2 + 0.4 + i * 0.55, y + 0.85, 0.95, { uv: 0 })
    }
    if (rand() < 0.5) {
      b.cyl(MAT.paint, '#9b5a3c', 0.18, 0.13, 0.32, 7, x + bw / 2 - 0.3, y + 0.3, 0.7)
      b.sphere(MAT.leaf, '#4a7f3a', 0.3, x + bw / 2 - 0.3, y + 0.62, 0.7, { w: 6, h: 4 })
    }
  }
}

function acUnits(b: Batch, s: Shell, f: Frame, rand: () => number) {
  if (s.floors < 2 || s.kind === FK.curtain) return
  const n = Math.min(4, Math.floor(rand() * (s.floors + 1)))
  b.unframe()
  for (let i = 0; i < n; i++) {
    const k = Math.floor(rand() * (s.floors - 1))
    const y = s.groundH + k * s.floorH + 0.5
    const x = (rand() - 0.5) * (f.W - 1)
    const [wx, wz] = toWorld(f, x, 0)
    acUnit(b, wx, y, wz, f.ry)
  }
  b.frame(f.ox, 0, f.oz, f.ry)
}

function shopfront(b: Batch, s: Shell, f: Frame) {
  const gH = s.groundH
  const openTop = gH * 0.76
  for (const bay of shopBays(s)) {
    const ow = bay.w * 0.9
    const x = bay.x
    // pillars between bays, plinth
    b.box(MAT.plaster, shade(s.tint, 0.8), 0.16, openTop, 0.12, x - bay.w / 2 + 0.08, openTop / 2, 0.06, { uv: 2 })
    b.box(MAT.concrete, '#77736c', bay.w, 0.12, 0.3, x, 0.06, 0.15)
    // interior: warm light, shelves of goods
    const sb = openTop * (1 - bay.shutter)
    b.quad(MAT.interior, mix('#c89a6a', bay.goods[0], 0.15), ow, openTop, x, openTop / 2, 0.015)
    for (let k = 0; k < 3; k++) {
      const y = 0.55 + k * 0.6
      if (y > openTop - 0.2) break
      b.box(MAT.wood, '#6b4a30', ow - 0.1, 0.04, 0.22, x, y, 0.12)
      for (let i = 0; i < 6; i++) b.box(MAT.paint, bay.goods[(i + k) % 3], (ow - 0.3) / 7, 0.3, 0.16, x - ow / 2 + 0.25 + i * ((ow - 0.3) / 6), y + 0.17, 0.12)
    }
    if (bay.counter && bay.shutter >= 1) b.box(MAT.wood, '#7a5232', ow * 0.7, 0.95, 0.5, x, 0.48, 0.42, { uv: 1 })
    // rolling shutter (half-down on some), drum box, guide channels
    if (sb < openTop - 0.05) {
      const top = openTop
      const bottom = Math.max(sb, 0)
      b.box(MAT.shutter, '#8c969b', ow, top - bottom, 0.05, x, (top + bottom) / 2, 0.27, { uv: [1.2, 1.2] })
    }
    b.box(MAT.steel, '#5a5f63', ow + 0.1, 0.24, 0.24, x, openTop + 0.12, 0.2)
    for (const sx of [-1, 1]) b.box(MAT.steel, '#4a4f53', 0.06, openTop, 0.3, x + (sx * ow) / 2, openTop / 2, 0.15)
    // the painted board
    const sw = Math.min(bay.w - 0.18, 0.95 * 4.7)
    const sh = sw / 4.7
    const sy = gH * 0.79 + sh / 2 + 0.03
    b.box(MAT.paint, '#2a2a2a', sw + 0.08, sh + 0.08, 0.3, x, sy, 0.2)
    b.quad(MAT.sign, '#ffffff', sw, sh, x, sy, 0.355, { uv: signUV(bay.sign) })
    // awning
    if (bay.awning) {
      b.quad(MAT.awning, bay.awning, ow + 0.1, 1.3, x, openTop - 0.3, 0.62, { rx: -1.05, uv: [0, 0, (ow + 0.1) / 1.6, 1], double: true })
      b.box(MAT.awning, bay.awning, ow + 0.1, 0.22, 0.02, x, openTop - 0.68, 1.18, { uv: [1.6, 1] })
    }
    // goods out on the pavement
    if (bay.display === 'crates') {
      for (let i = 0; i < 4; i++) {
        b.box(MAT.wood, '#9a6a3a', 0.55, 0.32, 0.4, x - 0.8 + i * 0.55, 0.16, 0.45, { uv: 1 })
        b.box(MAT.paint, bay.goods[i % 3], 0.5, 0.12, 0.36, x - 0.8 + i * 0.55, 0.36, 0.45)
      }
    } else if (bay.display === 'sacks') {
      for (let i = 0; i < 5; i++) b.cyl(MAT.fabric, mix('#e2d6b8', bay.goods[i % 3], 0.15), 0.22, 0.26, 0.6, 7, x - 0.9 + i * 0.45, 0.3, 0.5)
    } else if (bay.display === 'rack') {
      b.box(MAT.steel, '#5a5f63', 1.5, 1.6, 0.05, x, 0.8, 0.75)
      for (let i = 0; i < 8; i++) b.box(MAT.fabric, bay.goods[i % 3], 0.16, 0.6, 0.12, x - 0.6 + (i % 4) * 0.4, 1.2 - Math.floor(i / 4) * 0.7, 0.8)
    } else if (bay.display === 'flowers') {
      for (let i = 0; i < 6; i++) {
        b.cyl(MAT.paint, '#2f6fae', 0.2, 0.17, 0.3, 7, x - 0.9 + i * 0.36, 0.15, 0.5)
        b.sphere(MAT.paint, ['#ff8c1a', '#fff3c4', '#e0245e', '#f6d32d'][i % 4], 0.2, x - 0.9 + i * 0.36, 0.42, 0.5, { w: 6, h: 4, sy: 0.6 })
      }
    }
  }
  // the deep sunshade slab over the shops
  b.box(MAT.concrete, shade(s.tint, 0.85), f.W + 0.1, 0.14, 0.95, 0, gH + 0.07, 0.47, { uv: 2 })
}

function compound(b: Batch, s: Shell, f: Frame, rand: () => number, h: number, wallTint: string | [number, number, number], gateCol: string) {
  const z = f.sf - 0.12
  if (z < 0.6) return
  const LW = f.LW
  const gw = 3
  const gx = (rand() < 0.5 ? -1 : 1) * (LW / 2 - 0.4 - gw / 2)
  const pg = gx > 0 ? gx - gw / 2 - 1.4 : gx + gw / 2 + 1.4
  const runs: [number, number][] = []
  const cuts = [
    [gx - gw / 2, gx + gw / 2],
    [pg - 0.55, pg + 0.55],
  ].sort((a, c) => a[0] - c[0])
  let a = -LW / 2
  for (const [c0, c1] of cuts) {
    if (c0 > a) runs.push([a, c0])
    a = c1
  }
  if (a < LW / 2) runs.push([a, LW / 2])
  for (const [r0, r1] of runs) {
    b.box(MAT.plaster, wallTint, r1 - r0, h, 0.2, (r0 + r1) / 2, h / 2, z, { uv: 2 })
    b.box(MAT.concrete, '#a39d93', r1 - r0 + 0.04, 0.07, 0.26, (r0 + r1) / 2, h + 0.035, z)
  }
  // side walls of the yard
  for (const sx of [-LW / 2 + 0.1, LW / 2 - 0.1]) b.box(MAT.plaster, wallTint, 0.2, h, z, sx, h / 2, z / 2, { uv: 2 })
  // gate pillars and MS gates (one swung half open)
  for (const px of [gx - gw / 2 - 0.15, gx + gw / 2 + 0.15, pg - 0.7, pg + 0.7]) {
    b.box(MAT.plaster, shade(wallTint, 0.9), 0.32, h + 0.35, 0.32, px, (h + 0.35) / 2, z)
    b.box(MAT.concrete, '#b5afa5', 0.4, 0.08, 0.4, px, h + 0.39, z)
  }
  b.box(MAT.steel, gateCol, gw / 2, h - 0.1, 0.05, gx - gw / 4, h / 2, z)
  b.box(MAT.steel, gateCol, gw / 2, h - 0.1, 0.05, gx + gw / 4 + 0.2, h / 2, z - 0.55, { ry: 0.9 })
  b.box(MAT.steel, gateCol, 1.0, h - 0.2, 0.04, pg, h / 2, z)
  // yard floor
  b.box(MAT.tiles, mix('#cfc6b8', s.tint, 0.2), LW - 0.4, 0.04, z - 0.1, 0, 0.02, z / 2, { uv: 1.2 })
  return gx
}

function houseFront(b: Batch, s: Shell, f: Frame, rand: () => number) {
  // front door with a small porch hood
  const dx = (rand() - 0.5) * (f.W - 2.5)
  b.box(MAT.wood, mix('#6b3e22', '#3f5a3a', rand() * 0.5), 1.0, 2.1, 0.08, dx, 1.05, 0.04, { uv: 0 })
  b.box(MAT.plaster, shade(s.tint, 0.85), 1.5, 0.1, 0.8, dx, 2.4, 0.4)
  b.box(MAT.stone, '#8f8a86', 1.4, 0.15, 0.6, dx, 0.075, 0.3)
  const gx = compound(b, s, f, rand, 1.35, mix(s.tint, '#ffffff', 0.25), rand() < 0.5 ? '#26352c' : '#2b2b2f')
  if (gx !== undefined && rand() < 0.55) {
    b.unframe()
    const [wx, wz] = toWorld(f, gx, f.sf * 0.45)
    twoWheeler(b, wx, wz, f.ry + Math.PI + 0.25, rand())
    b.frame(f.ox, 0, f.oz, f.ry)
  }
  // potted plants on the wall
  if (f.sf > 1.2)
    for (let i = 0; i < 3; i++) {
      const px = -f.LW / 2 + 0.6 + rand() * (f.LW - 1.2)
      b.cyl(MAT.paint, '#9b5a3c', 0.17, 0.13, 0.3, 7, px, 1.55, f.sf - 0.12)
      b.sphere(MAT.leaf, mix('#3f7a3a', '#86a83a', rand()), 0.26, px, 1.82, f.sf - 0.12, { w: 6, h: 4 })
    }
}

function apartmentFront(b: Batch, s: Shell, f: Frame, rand: () => number) {
  const gx = compound(b, s, f, rand, 1.7, mix(s.tint, '#d8d0c4', 0.5), '#2b2b2f')
  if (gx === undefined) return
  const z = f.sf - 0.12
  // security cabin beside the gate
  const cx = gx > 0 ? gx - 3.2 : gx + 3.2
  b.box(MAT.plaster, '#e8e2d6', 1.6, 2.3, 1.6, cx, 1.15, z - 1.0)
  b.box(MAT.glassLit, '#ffd8a0', 1.0, 0.7, 0.05, cx, 1.5, z - 0.18)
  b.box(MAT.concrete, '#9a958c', 1.9, 0.12, 1.9, cx, 2.36, z - 1.0)
  // name stone on the wall
  const key = `apt:${Math.floor(s.seed * 97) % APT_NAMES.length}`
  const nx = gx > 0 ? gx - gw2(f) : gx + gw2(f)
  b.box(MAT.stone, '#2a2a2a', 2.5, 0.62, 0.08, nx, 1.25, z + 0.12)
  b.quad(MAT.signFlat, '#ffffff', 2.4, 2.4 / 5.63, nx, 1.25, z + 0.165, { uv: signUV(key) })
}
function gw2(f: Frame) {
  return Math.min(5, f.LW / 2 - 1)
}

function officeFront(b: Batch, s: Shell, f: Frame, rand: () => number) {
  const z = Math.max(1.5, f.sf)
  // forecourt paving, planters along the edge with a gap for the entrance, bollards
  b.box(MAT.pavers, '#d4d0c8', f.LW - 0.2, 0.04, z - 0.1, 0, 0.02, z / 2, { uv: 2 })
  for (const sx of [-1, 1]) {
    const w = f.LW / 2 - 2.2
    if (w < 0.5) continue
    const x = sx * (2.2 + w / 2)
    b.box(MAT.concrete, '#b8b2a8', w, 0.55, 0.7, x, 0.275, z - 0.4)
    b.box(MAT.hedge, '#4d7a3a', w - 0.1, 0.35, 0.6, x, 0.72, z - 0.4, { uv: 1 })
  }
  for (const sx of [-1.6, -0.6, 0.6, 1.6]) b.cyl(MAT.steel, '#4a4f53', 0.08, 0.08, 0.8, 6, sx, 0.4, z - 0.2)
  // glass canopy over the entrance on two posts
  const cw = Math.min(6, f.W * 0.5)
  b.box(MAT.glass, '#8fb3c4', cw, 0.12, 2.6, 0, 3.4, 1.3)
  b.box(MAT.steel, '#9aa2a8', cw + 0.1, 0.18, 0.12, 0, 3.4, 2.62)
  for (const sx of [-cw / 2 + 0.2, cw / 2 - 0.2]) b.cyl(MAT.steel, '#9aa2a8', 0.07, 0.07, 3.35, 8, sx, 1.68, 2.4)
  // name on the facade above the canopy
  const key = s.use === 'tower' ? `tower:${Math.floor(s.seed * 8) % 8}` : `office:${hashStr(s.id) % OFFICE_NAMES.length}`
  const sw = Math.min(f.W * 0.55, 4.7)
  b.quad(MAT.sign, '#ffffff', sw, sw / 4.7, 0, Math.min(s.groundH - 0.2, 4.3) + 0.3, 0.06, { uv: signUV(key) })
  void rand
}

function godownFront(b: Batch, s: Shell, f: Frame, rand: () => number) {
  const z = f.sf - 0.15
  if (z > 1) {
    b.box(MAT.concrete, '#b4ada3', f.LW - 0.2, 0.04, z, 0, 0.02, z / 2, { uv: 3 })
    // boundary wall with a wide sliding gate
    const gw = Math.min(7, f.LW * 0.45)
    for (const sx of [-1, 1]) {
      const w = f.LW / 2 - gw / 2
      b.box(MAT.concrete, '#c9c2b4', w, 2.0, 0.22, sx * (gw / 2 + w / 2), 1.0, z, { uv: 2 })
    }
    b.box(MAT.metalV, '#6f8796', gw * 0.5, 1.9, 0.06, gw * 0.25 + 0.3, 0.95, z - 0.2, { uv: 1.5 })
    // loading platform, drums and stacked crates
    b.box(MAT.concrete, '#9d978d', Math.min(f.W - 1, 10), 0.9, 1.4, 0, 0.45, 0.7)
    for (let i = 0; i < 4; i++) b.cyl(MAT.paint, ['#1f5fa8', '#c8102e', '#2f8a3a'][i % 3], 0.3, 0.3, 0.9, 8, -f.LW / 2 + 1.2 + i * 0.7, 0.45, z - 1)
    for (let i = 0; i < 3; i++) b.box(MAT.wood, '#9a6a3a', 1.0, 0.8, 1.0, f.LW / 2 - 1.4, 0.4 + i * 0.8, z - 1.5 - (i % 2) * 0.2, { uv: 1 })
  }
  const g = GODOWN_NAMES.length
  const key = `godown:${hashStr(s.id) % g}`
  const sw = Math.min(f.W * 0.6, 5)
  b.box(MAT.paint, '#2a2a2a', sw + 0.1, sw / 4.7 + 0.1, 0.05, 0, s.groundH + 0.7, 0.03)
  b.quad(MAT.signFlat, '#ffffff', sw, sw / 4.7, 0, s.groundH + 0.7, 0.06, { uv: signUV(key) })
  void rand
}

/** Near detail of one shell (lots only). */
export function addLotDetail(b: Batch, s: Shell) {
  if (!s.lot) return
  const f = frontFrame(s)
  const rand = mulberry32(hashStr(s.id + ':detail'))
  b.frame(f.ox, 0, f.oz, f.ry)
  switch (s.use) {
    case 'shophouse':
      shopfront(b, s, f)
      sunshades(b, s, f, rand)
      balconies(b, s, f, rand)
      acUnits(b, s, f, rand)
      break
    case 'house':
      houseFront(b, s, f, rand)
      sunshades(b, s, f, rand)
      balconies(b, s, f, rand)
      acUnits(b, s, f, rand)
      break
    case 'apartment':
      apartmentFront(b, s, f, rand)
      balconies(b, s, f, rand)
      break
    case 'office':
    case 'tower':
      officeFront(b, s, f, rand)
      acUnits(b, s, f, rand)
      break
    case 'warehouse':
      godownFront(b, s, f, rand)
      break
  }
  b.unframe()
}

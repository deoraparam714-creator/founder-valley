/**
 * Low-poly street furniture and props for the city, drawn into a Batch (uber material) in a local frame:
 * x across, z forward (+z faces the road / the way the thing points), y up. Every function places its own frame.
 */
import { signUV } from './signs'
import { Batch, mix, shade } from './batch'
import { MAT } from './cityMats'

const BODY_COLS = ['#c8102e', '#1f3f8a', '#e8e6e0', '#1d1d1f', '#6b6f73', '#2f7a4a', '#d9a21b', '#8a1f3a', '#3a6db3']

/** A parked scooter / motorbike on its side stand, nose toward +z. */
export function twoWheeler(b: Batch, x: number, z: number, ry: number, seed: number) {
  b.frame(x, 0, z, ry)
  const col = BODY_COLS[Math.floor(seed * BODY_COLS.length) % BODY_COLS.length]
  const scooter = seed * 7 % 1 < 0.55
  const lean = 0.08
  for (const zz of [-0.62, 0.62]) b.cyl(MAT.rubber, '#161616', 0.27, 0.27, 0.09, 10, 0, 0.27, zz, { rz: Math.PI / 2 + lean })
  if (scooter) {
    b.box(MAT.gloss, col, 0.32, 0.42, 1.0, 0.02, 0.5, -0.08, { rz: lean })
    b.box(MAT.gloss, col, 0.36, 0.55, 0.24, 0.04, 0.62, 0.5, { rz: lean })
    b.box(MAT.rubber, '#232323', 0.28, 0.1, 0.6, 0.03, 0.78, -0.15, { rz: lean })
  } else {
    b.box(MAT.gloss, col, 0.24, 0.24, 0.5, 0.03, 0.66, 0.12, { rz: lean })
    b.box(MAT.steel, '#7c8287', 0.18, 0.3, 0.55, 0.02, 0.42, -0.05, { rz: lean })
    b.box(MAT.rubber, '#1b1b1b', 0.24, 0.09, 0.62, 0.05, 0.8, -0.3, { rz: lean })
  }
  b.box(MAT.steel, '#2b2b2b', 0.62, 0.035, 0.035, 0.06, 1.0, 0.55, { rz: lean })
  b.box(MAT.glass, '#cfd6da', 0.14, 0.1, 0.05, 0.05, 0.86, 0.66)
  b.unframe()
}

/** A parked autorickshaw (green-yellow, black canopy), nose toward +z. */
export function autoRickshaw(b: Batch, x: number, z: number, ry: number) {
  b.frame(x, 0, z, ry)
  b.cyl(MAT.rubber, '#151515', 0.22, 0.22, 0.14, 10, 0, 0.22, 1.05, { rz: Math.PI / 2 })
  for (const xx of [-0.62, 0.62]) b.cyl(MAT.rubber, '#151515', 0.22, 0.22, 0.14, 10, xx, 0.22, -0.55, { rz: Math.PI / 2 })
  b.box(MAT.gloss, '#2e7d32', 1.32, 0.5, 1.6, 0, 0.62, -0.25)
  b.box(MAT.gloss, '#f2c230', 1.32, 0.22, 1.62, 0, 0.98, -0.25)
  b.box(MAT.gloss, '#2e7d32', 0.8, 0.85, 0.5, 0, 0.85, 0.85)
  b.box(MAT.glass, '#9fb4bf', 0.82, 0.42, 0.05, 0, 1.46, 0.98, { rx: -0.25 })
  b.box(MAT.fabric, '#1a1a1a', 1.36, 0.08, 2.0, 0, 1.82, -0.1)
  b.box(MAT.fabric, '#1a1a1a', 1.34, 0.72, 0.06, 0, 1.45, -1.06)
  for (const xx of [-0.64, 0.64]) b.box(MAT.steel, '#2a2a2a', 0.04, 0.75, 0.04, xx, 1.42, 0.8)
  b.box(MAT.fabric, '#3b2a22', 1.1, 0.12, 0.45, 0, 0.98, -0.7)
  b.box(MAT.bulb, '#ffe9b0', 0.14, 0.1, 0.04, 0, 1.05, 1.11)
  b.unframe()
}

export type CartKind = 'chai' | 'fruit' | 'flower' | 'corn'

/** A push cart with two big wheels and an umbrella, long side along x, the vendor side at -z. */
export function cart(b: Batch, x: number, z: number, ry: number, kind: CartKind, seed: number) {
  b.frame(x, 0, z, ry)
  b.box(MAT.wood, '#8a5a32', 1.9, 0.12, 0.95, 0, 0.82, 0, { uv: 1 })
  for (const s of [-1, 1]) b.box(MAT.wood, '#6d4426', 1.9, 0.18, 0.05, 0, 0.95, s * 0.47, { uv: 1 })
  for (const s of [-1, 1]) b.cyl(MAT.wood, '#4a3020', 0.42, 0.42, 0.06, 12, s * 0.62, 0.42, 0.5, { rx: Math.PI / 2, caps: true })
  b.box(MAT.steel, '#3a3a3a', 0.06, 0.06, 1.2, 0, 0.42, 0)
  b.box(MAT.wood, '#5a3a22', 0.06, 0.8, 0.06, -0.9, 0.42, 0)
  if (kind === 'chai') {
    b.cyl(MAT.steel, '#c9ccd0', 0.17, 0.17, 0.32, 10, -0.45, 1.04, 0)
    b.cyl(MAT.steel, '#9aa0a5', 0.2, 0.2, 0.08, 10, -0.45, 0.92, 0)
    b.box(MAT.paint, '#2d5aa0', 0.5, 0.36, 0.4, 0.4, 1.06, 0)
    for (let i = 0; i < 6; i++) b.cyl(MAT.glass, '#e8dcc0', 0.03, 0.025, 0.08, 6, 0.1 + (i % 3) * 0.08, 0.92, -0.2 + Math.floor(i / 3) * 0.1)
    b.quad(MAT.sign, '#ffffff', 1.6, 0.28, 0, 0.6, 0.48, { uv: signUV('b:chai') })
  } else {
    const goods = kind === 'fruit' ? ['#e8b02a', '#d2461c', '#7cb342', '#f0d060', '#a33b2f'] : kind === 'flower' ? ['#ff8c1a', '#fff3c4', '#e0245e', '#f6d32d', '#d84f9a'] : ['#e9cf5a', '#c9b24a']
    for (let i = 0; i < 14; i++) {
      const gx = -0.75 + (i % 7) * 0.25
      const gz = -0.22 + Math.floor(i / 7) * 0.4
      b.sphere(MAT.paint, goods[(i + Math.floor(seed * 9)) % goods.length], kind === 'flower' ? 0.16 : 0.13, gx, 0.97, gz, { w: 6, h: 4, sy: 0.7 })
    }
    b.quad(MAT.sign, '#ffffff', 1.6, 0.28, 0, 0.6, 0.48, { uv: signUV(kind === 'flower' ? 'b:flowers' : 'b:fruits') })
  }
  // umbrella
  b.cyl(MAT.steel, '#3a3a3a', 0.02, 0.02, 1.5, 4, 0.8, 1.6, -0.35)
  b.cyl(MAT.fabric, mix(['#1f5fa8', '#c8102e', '#2f8a3a', '#f2c230'][Math.floor(seed * 4) % 4], '#ffffff', 0.08), 0.02, 1.0, 0.35, 10, 0.8, 2.45, -0.35, { caps: false })
  b.unframe()
}

/** A Bengaluru street cow, lying (cud-chewing) or standing. Head toward +z. */
export function cow(b: Batch, x: number, z: number, ry: number, seed: number, lying: boolean) {
  b.frame(x, 0, z, ry)
  const col = ['#efe9df', '#d9d0c2', '#b8a58e', '#e6e1d8'][Math.floor(seed * 4) % 4]
  const y0 = lying ? 0.35 : 0.95
  b.sphere(MAT.fabric, col, 0.42, 0, y0 + 0.05, -0.15, { sx: 1, sy: 0.95, sz: 1.9, w: 10, h: 6 })
  b.sphere(MAT.fabric, shade(col, 1.03), 0.3, 0, y0 + 0.45, -0.35, { sz: 1.2, w: 8, h: 5 })
  if (!lying)
    for (const [lx, lz] of [
      [-0.22, 0.35],
      [0.22, 0.35],
      [-0.22, -0.65],
      [0.22, -0.65],
    ])
      b.cyl(MAT.fabric, shade(col, 0.95), 0.07, 0.08, 0.95, 6, lx, 0.47, lz)
  // head, ears, horns
  const hz = lying ? 0.8 : 0.85
  const hy = lying ? 0.62 : 1.35
  b.box(MAT.fabric, shade(col, 0.97), 0.3, 0.32, 0.5, 0, hy, hz, { rx: lying ? 0.3 : 0.5 })
  b.box(MAT.fabric, '#2a2420', 0.22, 0.14, 0.12, 0, hy - 0.18, hz + 0.26)
  for (const s of [-1, 1]) {
    b.box(MAT.fabric, col, 0.2, 0.08, 0.12, s * 0.22, hy + 0.08, hz - 0.12)
    b.cyl(MAT.paint, s < 0 ? '#c8102e' : '#1f5fa8', 0.02, 0.035, 0.3, 5, s * 0.12, hy + 0.3, hz - 0.15, { rz: -s * 0.5 })
  }
  b.cyl(MAT.fabric, '#2a2420', 0.02, 0.03, 0.6, 4, 0, y0 - 0.15, -1.0, { rx: 0.4 })
  b.unframe()
}

/** Granite bench. */
export function bench(b: Batch, x: number, z: number, ry: number) {
  b.frame(x, 0, z, ry)
  b.box(MAT.stone, '#8f8a86', 1.9, 0.1, 0.55, 0, 0.46, 0, { uv: 1.5 })
  for (const dx of [-0.7, 0.7]) b.box(MAT.stone, '#7b7672', 0.12, 0.42, 0.45, dx, 0.21, 0, { uv: 1.5 })
  b.unframe()
}

/** Street lamp: pole at the origin, arm reaching `reach` m along +z over the road. */
export function lamp(b: Batch, x: number, z: number, ry: number, reach = 1.6, twin = false) {
  b.frame(x, 0, z, ry)
  b.cyl(MAT.concrete, '#9a958c', 0.24, 0.28, 0.4, 8, 0, 0.2, 0)
  b.cyl(MAT.steel, '#8c9196', 0.06, 0.1, 6.6, 6, 0, 3.5, 0)
  for (const s of twin ? [1, -1] : [1]) {
    b.box(MAT.steel, '#8c9196', 0.06, 0.06, reach + 0.1, 0, 6.6, (s * (reach + 0.1)) / 2)
    b.box(MAT.paint, '#3a3d40', 0.34, 0.1, 0.62, 0, 6.55, s * reach)
    b.box(MAT.bulb, '#ffcf8a', 0.26, 0.03, 0.48, 0, 6.49, s * reach)
  }
  b.box(MAT.paint, '#6f7a62', 0.26, 0.4, 0.14, 0, 2.6, -0.1)
  b.box(MAT.fabric, mix('#e8d9a8', '#f4f1ea', (x * 0.37) % 1), 0.24, 0.34, 0.01, 0, 1.9, 0.105)
  b.unframe()
}

/** Bus shelter with a roof, bench, route board and a lit ad panel; open side toward +z. */
export function busShelter(b: Batch, x: number, z: number, ry: number) {
  b.frame(x, 0, z, ry)
  const W = 4.2
  for (const sx of [-W / 2 + 0.1, W / 2 - 0.1]) b.box(MAT.steel, '#6f777d', 0.08, 2.5, 0.08, sx, 1.25, -0.6)
  for (const sx of [-W / 2 + 0.1, W / 2 - 0.1]) b.box(MAT.steel, '#6f777d', 0.08, 2.4, 0.08, sx, 1.2, 0.5)
  b.box(MAT.paint, '#1f5c3a', W + 0.4, 0.12, 1.7, 0, 2.55, -0.05, { rx: 0.05 })
  b.box(MAT.glass, '#9fb7b2', W - 0.2, 1.6, 0.04, 0, 1.4, -0.66)
  b.box(MAT.steel, '#9aa2a8', W - 0.6, 0.06, 0.4, 0, 0.45, -0.4)
  b.box(MAT.steel, '#5f666b', 0.06, 0.45, 0.3, -1, 0.22, -0.4)
  b.box(MAT.steel, '#5f666b', 0.06, 0.45, 0.3, 1, 0.22, -0.4)
  b.quad(MAT.sign, '#ffffff', 2.0, 0.36, 0, 2.3, 0.86, { uv: signUV('b:busstop') })
  b.box(MAT.lightbox, '#f6f0dc', 1.1, 1.8, 0.12, W / 2 + 0.6, 1.1, -0.5)
  b.unframe()
}

/** A hoarding on two posts: board `w` × w/2.64 with its top at `top`. */
export function hoarding(b: Batch, x: number, z: number, ry: number, key: string, w: number, top: number) {
  b.frame(x, 0, z, ry)
  const h = w / 2.64
  for (const sx of [-w * 0.3, w * 0.3]) b.box(MAT.steel, '#5d6368', 0.22, top - h + 0.1, 0.22, sx, (top - h) / 2, -0.25)
  b.box(MAT.steel, '#4a5055', w + 0.3, h + 0.3, 0.2, 0, top - h / 2, -0.2)
  b.quad(MAT.sign, '#ffffff', w, h, 0, top - h / 2, -0.09, { uv: signUV(key) })
  b.box(MAT.steel, '#4a5055', w, 0.06, 0.7, 0, top - h - 0.25, 0.15)
  for (let i = 0; i < 3; i++) b.box(MAT.bulb, '#fff2d6', 0.18, 0.1, 0.18, -w / 3 + (i * w) / 3, top + 0.25, 0.35)
  b.unframe()
}

/** A rain tree / gulmohar trunk with a brick guard; the canopy is instanced separately. */
export function treeTrunk(b: Batch, x: number, z: number, s: number, guard: boolean, seed: number) {
  b.frame(x, 0, z, seed * 6.28)
  if (guard) {
    for (const [gx, gz, w, d] of [
      [0, 0.68, 1.5, 0.14],
      [0, -0.68, 1.5, 0.14],
      [0.68, 0, 0.14, 1.22],
      [-0.68, 0, 0.14, 1.22],
    ])
      b.box(MAT.brick, '#ffffff', w, 0.32, d, gx, 0.16, gz, { uv: 1.2 })
    b.box(MAT.soil, '#6a5444', 1.3, 0.04, 1.3, 0, 0.18, 0, { uv: 2 })
  }
  const th = 4.2 * s
  b.cyl(MAT.wood, '#5b4a3c', 0.17 * s, 0.3 * s, th, 7, 0, th / 2, 0, { uv: 1.5 })
  b.cyl(MAT.wood, '#4d3f33', 0.28 * s, 0.42 * s, 0.4, 7, 0, 0.3, 0, { uv: 1.5 })
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + seed * 3
    const len = 2.1 * s
    const tilt = 0.85
    b.cyl(MAT.wood, '#5b4a3c', 0.05 * s, 0.11 * s, len, 5, Math.cos(a) * Math.sin(tilt) * len * 0.5, th + Math.cos(tilt) * len * 0.5 - 0.2, Math.sin(a) * Math.sin(tilt) * len * 0.5, {
      rz: -Math.cos(a) * tilt,
      rx: Math.sin(a) * tilt,
      uv: 1.5,
    })
  }
  b.unframe()
}

/** Split AC outdoor unit on a bracket (wall at local z = 0, sticking out along +z). */
export function acUnit(b: Batch, x: number, y: number, z: number, ry: number) {
  b.frame(x, y, z, ry)
  b.box(MAT.paint, '#dcdcd6', 0.78, 0.52, 0.28, 0, 0, 0.2)
  b.cyl(MAT.steel, '#5a5e62', 0.18, 0.18, 0.02, 10, 0.12, 0, 0.345, { rx: Math.PI / 2 })
  b.box(MAT.steel, '#6d7276', 0.04, 0.04, 0.34, -0.3, -0.29, 0.17)
  b.box(MAT.steel, '#6d7276', 0.04, 0.04, 0.34, 0.3, -0.29, 0.17)
  b.unframe()
}

/** Pole-mounted transformer box with a tangle of cables, at the kerb. */
export function transformer(b: Batch, x: number, z: number, ry: number) {
  b.frame(x, 0, z, ry)
  for (const sx of [-0.9, 0.9]) b.cyl(MAT.concrete, '#a7a39b', 0.11, 0.14, 8, 6, sx, 4, 0)
  b.box(MAT.steel, '#6e7a72', 2.1, 0.12, 0.5, 0, 3.6, 0)
  b.box(MAT.paint, '#5d6b63', 0.9, 1.1, 0.7, 0, 4.25, 0)
  for (const sx of [-0.25, 0, 0.25]) b.cyl(MAT.paint, '#8a6a4a', 0.05, 0.05, 0.4, 5, sx, 5.0, 0)
  b.box(MAT.steel, '#4a5055', 1.2, 1.1, 0.04, 0, 0.6, 0.35)
  b.unframe()
}


/** A city bus (body colour with a cream band), nose toward +z. */
export function cityBus(b: Batch, x: number, z: number, ry: number, body: string) {
  b.frame(x, 0, z, ry)
  b.box(MAT.gloss, body, 2.5, 2.3, 11, 0, 1.55, 0)
  b.box(MAT.gloss, '#f2efe6', 2.52, 0.55, 11.02, 0, 2.5, 0)
  b.box(MAT.paint, shade(body, 0.8), 2.4, 0.18, 10.6, 0, 2.86, 0)
  b.box(MAT.glass, '#24323b', 2.54, 0.85, 9.4, 0, 1.95, -0.4)
  b.box(MAT.glass, '#24323b', 2.2, 1.2, 0.05, 0, 2.05, 5.51)
  b.box(MAT.lightbox, '#ffb000', 1.8, 0.28, 0.06, 0, 2.9, 5.52)
  for (const s of [-1, 1]) b.box(MAT.bulb, '#fff4d8', 0.3, 0.16, 0.04, s * 0.9, 0.85, 5.51)
  for (const zz of [-3.6, 3.6]) for (const s of [-1, 1]) b.cyl(MAT.rubber, '#151515', 0.5, 0.5, 0.3, 12, s * 1.1, 0.5, zz, { rz: Math.PI / 2 })
  b.unframe()
}

/**
 * One metro car, length L along local x (centred), floor at y, on the track at (x, z).
 * cab: +1 / -1 puts a driver's cab at that end, 0 none.
 */
export function metroCar(b: Batch, x: number, y: number, z: number, L: number, cab: -1 | 0 | 1, ry = 0) {
  b.frame(x, y, z, ry)
  const W = 2.8
  const purple = '#5b2c8a'
  b.box(MAT.gloss, '#eeeef2', L, 2.6, W, 0, 1.6, 0)
  b.box(MAT.gloss, purple, L + 0.02, 0.55, W + 0.02, 0, 0.6, 0)
  b.box(MAT.gloss, purple, L + 0.02, 0.18, W + 0.02, 0, 2.75, 0)
  // window band (lit at night) and doors
  for (const s of [-1, 1]) {
    b.quad(MAT.glassLit, '#cfe6ff', L - 1.2, 0.95, 0, 1.95, s * (W / 2 + 0.015), { ry: s > 0 ? 0 : Math.PI })
    for (let i = 0; i < 4; i++) {
      const dx = -L / 2 + (L / 4) * (i + 0.5)
      b.quad(MAT.paint, '#6d6a74', 1.3, 2.0, dx, 1.3, s * (W / 2 + 0.02), { ry: s > 0 ? 0 : Math.PI })
      b.quad(MAT.glassLit, '#cfe6ff', 0.5, 0.9, dx - 0.32, 1.9, s * (W / 2 + 0.025), { ry: s > 0 ? 0 : Math.PI })
      b.quad(MAT.glassLit, '#cfe6ff', 0.5, 0.9, dx + 0.32, 1.9, s * (W / 2 + 0.025), { ry: s > 0 ? 0 : Math.PI })
    }
  }
  // roof units, bogies
  for (const dx of [-L / 4, L / 4]) b.box(MAT.paint, '#c9ccd0', 2.6, 0.35, 1.8, dx, 3.05, 0)
  for (const dx of [-L / 2 + 2.6, L / 2 - 2.6]) b.box(MAT.steel, '#2b2d30', 2.4, 0.6, 2.2, dx, 0.05, 0)
  if (cab) {
    const ex = (cab * L) / 2
    b.box(MAT.gloss, purple, 0.6, 2.4, W - 0.1, ex + cab * 0.25, 1.5, 0)
    b.box(MAT.glass, '#1d2630', 0.05, 1.0, W - 0.5, ex + cab * 0.56, 2.0, 0)
    for (const s of [-1, 1]) b.box(MAT.bulb, '#fff6dc', 0.05, 0.18, 0.4, ex + cab * 0.56, 0.9, s * 0.9)
  }
  b.unframe()
}

/** Ornamental park lamp: a short fluted post with a lantern (bulb at y ≈ 3.55). */
export function parkLamp(b: Batch, x: number, z: number) {
  b.frame(x, 0, z, 0)
  b.cyl(MAT.paint, '#2b3a33', 0.16, 0.2, 0.5, 8, 0, 0.25, 0)
  b.cyl(MAT.paint, '#2b3a33', 0.05, 0.07, 3.0, 6, 0, 1.9, 0)
  b.cyl(MAT.paint, '#2b3a33', 0.16, 0.1, 0.12, 6, 0, 3.32, 0)
  b.cyl(MAT.bulb, '#ffe2a8', 0.15, 0.12, 0.42, 6, 0, 3.58, 0)
  b.cyl(MAT.paint, '#2b3a33', 0.04, 0.22, 0.18, 6, 0, 3.88, 0)
  b.unframe()
}

/** Coconut palm: a gently curving ringed trunk and a crown of drooping fronds. */
export function palm(b: Batch, x: number, z: number, h: number, seed: number) {
  b.frame(x, 0, z, seed * 6.28)
  const lean = 0.05 + (seed % 0.1)
  let px = 0
  let py = 0
  const seg = 6
  for (let i = 0; i < seg; i++) {
    const l = h / seg
    const a = lean * (i / seg) * 2
    b.cyl(MAT.wood, '#8a7a66', 0.15 - i * 0.008, 0.19 - i * 0.008, l + 0.05, 6, px + Math.sin(a) * l * 0.5, py + l / 2, 0, { rz: -a, uv: 0.6 })
    px += Math.sin(a) * l
    py += Math.cos(a) * l
  }
  for (let i = 0; i < 9; i++) {
    // each frond: two drooping segments, both faces
    const a = (i / 9) * Math.PI * 2 + seed
    const sx = Math.sin(a)
    const sz = Math.cos(a)
    const wx = sz * 0.28
    const wz = -sx * 0.28
    const pts = [
      [px, py, 0],
      [px + sx * 1.3, py + 0.25, sz * 1.3],
      [px + sx * 2.6, py - 0.9, sz * 2.6],
    ]
    const col = i % 2 ? '#4f7f2e' : '#5f8f34'
    for (let k = 0; k < 2; k++) {
      const [a0, a1] = [pts[k], pts[k + 1]]
      const w0 = k === 0 ? 0.4 : 1
      const w1 = k === 0 ? 1 : 0.15
      const q = [a0[0] - wx * w0, a0[1], a0[2] - wz * w0, a0[0] + wx * w0, a0[1], a0[2] + wz * w0, a1[0] + wx * w1, a1[1], a1[2] + wz * w1, a1[0] - wx * w1, a1[1], a1[2] - wz * w1]
      b.quad4(MAT.leaf, col, q, [0, 1, 0], 1)
      b.quad4(MAT.leaf, shade(col, 0.8), q, [0, -1, 0], 1)
    }
  }
  for (let i = 0; i < 4; i++) b.sphere(MAT.paint, '#7a6a2a', 0.14, px + Math.sin(i * 1.7) * 0.25, py - 0.3, Math.cos(i * 1.7) * 0.25, { w: 5, h: 4 })
  b.unframe()
}

/** A parked car (hatchback / sedan shape), nose toward +z. */
export function parkedCar(b: Batch, x: number, z: number, ry: number, col: string) {
  b.frame(x, 0, z, ry)
  b.box(MAT.gloss, col, 1.7, 0.7, 4.1, 0, 0.62, 0)
  b.box(MAT.gloss, col, 1.55, 0.6, 2.2, 0, 1.25, -0.2)
  b.box(MAT.glass, '#26343d', 1.57, 0.45, 2.0, 0, 1.25, -0.2)
  for (const zz of [-1.3, 1.3]) for (const s of [-1, 1]) b.cyl(MAT.rubber, '#151515', 0.32, 0.32, 0.22, 10, s * 0.78, 0.32, zz, { rz: Math.PI / 2 })
  b.box(MAT.bulb, '#fff4d8', 1.3, 0.12, 0.04, 0, 0.75, 2.06)
  b.box(MAT.paint, '#a01c1c', 1.3, 0.12, 0.04, 0, 0.8, -2.06)
  b.unframe()
}

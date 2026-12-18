/**
 * Home-plot architecture, built as merged Kit parts in PLOT-LOCAL coordinates:
 * x ∈ [-8, 8] (world x = local + -31), z ∈ [-17, 0] (world z = local + -5; z = 0 is the building/gate line
 * facing the street), y up. The owned vehicle parks at local (5.5, -4.6) on the right-hand driveway, which every
 * variant keeps clear (x 3.4..7.6, z -1.5..-7.6). The pedestrian gate / door is at local x = 0.
 */
import * as THREE from 'three'
import { Kit, type Parts, type V3 } from './kit'
import { seatedFigure } from './models'

/* ------------------------------------------------------------------ */
/* small helpers                                                       */
/* ------------------------------------------------------------------ */

/** Axis-aligned box from min/max corners. */
function bx(k: Kit, key: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color?: string) {
  k.box(key, [Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)], [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], color)
}

/** Damp-streak decal on a wall facing +z (or rotated). flip = rising damp (dark at the bottom). */
function stain(k: Kit, x: number, y: number, z: number, w: number, h: number, flip = false, rotY = 0) {
  k.quad('stain', w, h, [x, y, z], [0, rotY, flip ? Math.PI : 0])
}

const rand = (() => {
  let s = 12345
  return (seed?: number) => {
    if (seed !== undefined) s = seed
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
})()

/** Potted plant: pot + a few leafy blobs. */
function plant(k: Kit, x: number, y: number, z: number, s = 1, pot = '#b5643c', leaf = '#3f7a3a') {
  k.cyl('vc', 0.16 * s, 0.12 * s, 0.3 * s, [x, y + 0.15 * s, z], pot, undefined, 10)
  for (let i = 0; i < 4; i++) {
    const a = i * 1.9 + x
    k.sphere('vcSoft', 0.17 * s, [x + Math.cos(a) * 0.1 * s, y + (0.4 + (i % 2) * 0.14) * s, z + Math.sin(a) * 0.1 * s], i % 2 ? leaf : '#4f8d45', undefined, 7)
  }
}

/** A cloth hanging over a rail/line: a thin slab, top at y. */
function cloth(k: Kit, x: number, yTop: number, z: number, w: number, h: number, color: string, rotY = 0) {
  k.box('vcSoft', [w, h, 0.015], [x, yTop - h / 2, z], color, [0.03, rotY, (rand() - 0.5) * 0.06])
}

/** MS railing between x0..x1 along z, bars from y0 to y0+h. */
function railingX(k: Kit, x0: number, x1: number, y0: number, z: number, h: number, step: number, color: string, key = 'vcMetal') {
  const n = Math.max(1, Math.round((x1 - x0) / step))
  for (let i = 0; i <= n; i++) k.box(key, [0.025, h, 0.025], [x0 + ((x1 - x0) * i) / n, y0 + h / 2, z], color)
  k.box(key, [x1 - x0 + 0.05, 0.05, 0.05], [(x0 + x1) / 2, y0 + h, z], color)
  k.box(key, [x1 - x0, 0.03, 0.03], [(x0 + x1) / 2, y0 + 0.1, z], color)
}
function railingZ(k: Kit, x: number, z0: number, z1: number, y0: number, h: number, step: number, color: string, key = 'vcMetal') {
  const n = Math.max(1, Math.round(Math.abs(z1 - z0) / step))
  for (let i = 0; i <= n; i++) k.box(key, [0.025, h, 0.025], [x, y0 + h / 2, z0 + ((z1 - z0) * i) / n], color)
  k.box(key, [0.05, 0.05, Math.abs(z1 - z0) + 0.05], [x, y0 + h, (z0 + z1) / 2], color)
}

/** Gate leaf hinged at (hx, z), extending `w` along x (negative = toward -x), rotated `ang` about the hinge. */
function gateLeaf(k: Kit, hx: number, z: number, w: number, h: number, ang: number, style: 'bars' | 'sheet' | 'slats' | 'wood', color: string) {
  k.push([hx, 0.05, z], [0, ang, 0])
  const sgn = Math.sign(w)
  const L = Math.abs(w)
  const key = style === 'wood' ? 'wood' : 'vcMetal'
  // frame
  k.box('vcMetal', [L, 0.05, 0.05], [(sgn * L) / 2, h, 0], color)
  k.box('vcMetal', [L, 0.05, 0.05], [(sgn * L) / 2, 0.08, 0], color)
  k.box('vcMetal', [0.05, h, 0.05], [sgn * 0.025, h / 2, 0], color)
  k.box('vcMetal', [0.05, h, 0.05], [sgn * (L - 0.025), h / 2, 0], color)
  if (style === 'bars') {
    const n = Math.round(L / 0.12)
    for (let i = 1; i < n; i++) k.box('vcMetal', [0.02, h - 0.1, 0.02], [(sgn * L * i) / n, h / 2, 0], color)
    k.box('vcMetal', [L, 0.035, 0.03], [(sgn * L) / 2, h * 0.55, 0], color)
  } else if (style === 'sheet') {
    k.box('vcMetal', [L - 0.05, h * 0.5, 0.015], [(sgn * L) / 2, h * 0.3, 0], color)
    const n = Math.round(L / 0.14)
    for (let i = 1; i < n; i++) k.box('vcMetal', [0.02, h * 0.45, 0.02], [(sgn * L * i) / n, h * 0.77, 0], color)
  } else {
    const n = Math.round(h / 0.15)
    for (let i = 0; i < n; i++) k.box(key, [L - 0.06, 0.1, 0.03], [(sgn * L) / 2, 0.15 + i * 0.15, 0], style === 'wood' ? undefined : color)
  }
  k.pop()
}

/** A bamboo pole between two points. */
function bamboo(k: Kit, a: V3, b: V3) {
  const c = rand() < 0.5 ? '#b08a4f' : '#9c7a45'
  k.rod('vc', a, b, 0.035, c, 5)
}

/** Bamboo scaffold in front of a face: two rows (z0, z1) of standards from x0..x1, up to height h. */
function scaffold(k: Kit, x0: number, x1: number, z0: number, z1: number, h: number, planks: number[]) {
  const nx = Math.max(1, Math.round((x1 - x0) / 1.6))
  const xs = Array.from({ length: nx + 1 }, (_, i) => x0 + ((x1 - x0) * i) / nx)
  for (const x of xs) for (const z of [z0, z1]) bamboo(k, [x, 0, z], [x + (rand() - 0.5) * 0.06, h + rand() * 0.5, z])
  for (let y = 1.6; y < h; y += 1.6) {
    for (const z of [z0, z1]) bamboo(k, [x0 - 0.3, y + rand() * 0.05, z], [x1 + 0.3, y, z])
    for (const x of xs) bamboo(k, [x, y - 0.05, z0 - 0.15], [x, y - 0.05, z1 + 0.15])
  }
  for (let i = 0; i < nx; i += 2) bamboo(k, [xs[i], 0.2, z1], [xs[i + 1], Math.min(h, 4.6), z1])
  for (const y of planks) k.box('wood', [x1 - x0, 0.05, Math.abs(z1 - z0) + 0.1], [(x0 + x1) / 2, y, (z0 + z1) / 2])
}

/** Frangipani-ish garden tree. */
function tree(k: Kit, x: number, z: number, s = 1, flowers = true) {
  const top: V3 = [x, 2.0 * s, z]
  k.rod('vc', [x, 0, z], top, 0.09 * s, '#6e5a48', 6)
  rand(Math.round(x * 100 + z * 7))
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rand()
    const end: V3 = [x + Math.cos(a) * 1.0 * s, (2.7 + rand() * 0.5) * s, z + Math.sin(a) * 1.0 * s]
    k.rod('vc', top, end, 0.05 * s, '#6e5a48', 5)
    k.sphere('vcSoft', 0.62 * s, end, i % 2 ? '#3d6b34' : '#4a7c3a', [1, 0.7, 1], 8)
    if (flowers)
      for (let f = 0; f < 5; f++)
        k.sphere('vc', 0.06 * s, [end[0] + (rand() - 0.5) * 0.9 * s, end[1] + 0.32 * s, end[2] + (rand() - 0.5) * 0.9 * s], '#fff3d0', undefined, 5)
  }
}

/** Slim palm (areca/foxtail-ish). */
function palm(k: Kit, x: number, z: number, h: number) {
  const top: V3 = [x + 0.15, h, z]
  k.rod('vc', [x, 0, z], [x + 0.05, h * 0.5, z], 0.1, '#8c7b66', 6)
  k.rod('vc', [x + 0.05, h * 0.5, z], top, 0.08, '#8c7b66', 6)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    k.add(
      'vcSoft',
      new THREE.ConeGeometry(0.16, 1.7, 4, 1),
      [top[0] + Math.cos(a) * 0.7, top[1] - 0.15, top[2] + Math.sin(a) * 0.7],
      [Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1],
      [1, 1, 0.25],
      i % 2 ? '#3f7a34' : '#538c3c',
    )
  }
}

function shrub(k: Kit, x: number, z: number, r = 0.45, c = '#3f6f35') {
  k.sphere('vcSoft', r, [x, r * 0.75, z], c, [1.2, 0.85, 1], 8)
}

/** Electric pole at the plot's front-left corner, with street wires; returns the crossarm anchor. */
function pole(k: Kit) {
  const P: V3 = [-7.4, 0, 0.9]
  k.add('concrete', new THREE.CylinderGeometry(0.1, 0.16, 8.6, 6), [P[0], 4.3, P[2]])
  k.box('vcMetal', [1.8, 0.1, 0.1], [P[0], 7.9, P[2]], '#3d3f42')
  k.box('vcMetal', [1.3, 0.08, 0.08], [P[0], 7.3, P[2]], '#3d3f42')
  for (const dx of [-0.75, -0.25, 0.25, 0.75]) k.cyl('vcGloss', 0.04, 0.05, 0.14, [P[0] + dx, 8.02, P[2]], '#d8d4cc', undefined, 6)
  // cable coil and a junction box
  k.add('vc', new THREE.TorusGeometry(0.32, 0.035, 5, 14), [P[0] + 0.1, 5.3, P[2] + 0.12], [0.2, 0.4, 0], undefined, '#111')
  k.add('vc', new THREE.TorusGeometry(0.26, 0.03, 5, 14), [P[0] + 0.08, 5.1, P[2] + 0.1], [0.5, 0.2, 0], undefined, '#151515')
  k.box('vc', [0.3, 0.42, 0.2], [P[0], 2.4, P[2] + 0.17], '#6d746f')
  // street wires along the road (both directions)
  for (const [dx, y, sag] of [[-0.75, 8.0, 0.55], [-0.25, 8.0, 0.6], [0.25, 8.0, 0.5], [0.75, 8.0, 0.65], [-0.5, 7.3, 0.8], [0.5, 7.3, 0.9]] as const) {
    k.wire('vc', [P[0] + dx, y, P[2]], [P[0] + 22, y - 0.2, P[2] + 0.1], sag)
    k.wire('vc', [P[0] + dx, y, P[2]], [P[0] - 14, y - 0.1, P[2]], sag * 0.7)
  }
  return P
}

/** Neighbour boundary walls along the plot sides. */
function sideWalls(k: Kit, color = '#b9b2a5') {
  bx(k, 'plaster', -8.1, -7.9, 0, 1.8, -17, -0.3, color)
  bx(k, 'plaster', 7.9, 8.1, 0, 1.8, -17, -0.3, color)
  bx(k, 'plaster', -8.1, 8.1, 0, 1.8, -17.2, -17, color)
}

/** Windows of the old PG: painted wooden frame, glass, MS grille, a concrete sunshade with a stain below. */
function pgWindow(k: Kit, cx: number, cy: number, w: number, h: number, zf: number, frame = '#3f6b4a') {
  bx(k, 'vc', cx - w / 2 - 0.08, cx + w / 2 + 0.08, cy - h / 2 - 0.08, cy + h / 2 + 0.08, zf, zf + 0.05, frame)
  bx(k, 'glassB', cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2, zf + 0.02, zf + 0.06)
  bx(k, 'vc', cx - 0.03, cx + 0.03, cy - h / 2, cy + h / 2, zf + 0.06, zf + 0.08, frame)
  const n = Math.round(w / 0.13)
  for (let i = 1; i < n; i++) k.box('vcMetal', [0.02, h, 0.02], [cx - w / 2 + (w * i) / n, cy, zf + 0.13], '#2d2f30')
  for (const y of [cy - h / 4, cy + h / 4]) k.box('vcMetal', [w, 0.02, 0.02], [cx, y, zf + 0.13], '#2d2f30')
  // chajja
  bx(k, 'plasterPG', cx - w / 2 - 0.3, cx + w / 2 + 0.3, cy + h / 2 + 0.18, cy + h / 2 + 0.27, zf, zf + 0.55)
  stain(k, cx, cy + h / 2 - 0.2, zf + 0.012, w + 0.5, 1.4)
}

/* ------------------------------------------------------------------ */
/* PG: tired 3-storey paying-guest building                            */
/* ------------------------------------------------------------------ */

export function buildPG(): Parts {
  rand(777)
  const k = new Kit()
  const X0 = -6.4
  const X1 = 2.2
  const ZF = -1.8
  const ZB = -12.5
  const H = 9.0
  const CREAM = '#cdb98e'
  bx(k, 'concrete', -8, 8, -0.02, 0.02, -17, 0)
  sideWalls(k)
  const P = pole(k)
  // main mass + parapet
  bx(k, 'plasterPG', X0, X1, 0, H, ZB, ZF)
  bx(k, 'plasterPG', X0, X1, H, H + 0.9, ZF - 0.2, ZF)
  bx(k, 'plasterPG', X0, X0 + 0.2, H, H + 0.9, ZB, ZF)
  bx(k, 'plasterPG', X1 - 0.2, X1, H, H + 0.9, ZB, ZF)
  bx(k, 'plasterPG', X0, X1, H, H + 0.9, ZB, ZB + 0.2)
  bx(k, 'plaster', X0 - 0.05, X1 + 0.05, H + 0.9, H + 0.98, ZF - 0.25, ZF + 0.06, '#bfae88')
  // plinth band, floor bands
  bx(k, 'plaster', X0 - 0.05, X1 + 0.05, 0, 0.45, ZF - 0.02, ZF + 0.05, '#6f675b')
  for (const y of [3.0, 6.0]) bx(k, 'plaster', X0 - 0.1, X1 + 0.1, y - 0.1, y + 0.12, ZF, ZF + 0.12, CREAM)
  stain(k, -2.1, 0.75, ZF + 0.06, 8.6, 1.1, true)
  stain(k, -2.1, H - 0.9, ZF + 0.012, 8.4, 2.4)
  stain(k, X0 - 0.012, H - 1.0, -7, 10.6, 2.6, false, -Math.PI / 2)
  stain(k, X0 - 0.012, 0.8, -7, 10.6, 1.3, true, -Math.PI / 2)
  stain(k, X0 - 0.012, 5.2, -4.2, 1.4, 3.2, false, -Math.PI / 2)
  // ---- ground floor ----
  bx(k, 'concrete', -0.95, 0.95, 0, 0.2, ZF, ZF + 0.75)
  bx(k, 'concrete', -0.95, 0.95, 0.2, 0.4, ZF, ZF + 0.38)
  bx(k, 'vc', -0.62, 0.62, 0.4, 2.65, ZF, ZF + 0.02, '#16130f')
  bx(k, 'vc', -0.74, 0.74, 2.65, 2.78, ZF, ZF + 0.06, '#5b3f28')
  bx(k, 'vc', -0.74, -0.62, 0.4, 2.65, ZF, ZF + 0.06, '#5b3f28')
  bx(k, 'vc', 0.62, 0.74, 0.4, 2.65, ZF, ZF + 0.06, '#5b3f28')
  for (let i = 0; i < 10; i++) k.box('vcMetal', [0.024, 2.2, 0.024], [-0.55 + i * 0.122, 1.52, ZF + 0.08], '#3e4245')
  for (const y of [0.55, 1.5, 2.5]) k.box('vcMetal', [1.22, 0.03, 0.03], [0, y, ZF + 0.08], '#3e4245')
  pgWindow(k, -3.7, 1.75, 1.6, 1.3, ZF)
  pgWindow(k, 1.4, 1.95, 0.7, 0.9, ZF)
  // electricity meters by the door (one per room) with wires up the wall
  bx(k, 'vc', -2.25, -1.25, 1.2, 2.3, ZF, ZF + 0.08, '#4f5457')
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) bx(k, 'vc', -2.15 + i * 0.32, -1.92 + i * 0.32, 1.35 + j * 0.45, 1.68 + j * 0.45, ZF + 0.08, ZF + 0.13, '#e9e6de')
  for (const dx of [0, 0.07, 0.15]) k.rod('vc', [-1.5 + dx, 2.3, ZF + 0.06], [-1.5 + dx, 8.4, ZF + 0.06], 0.012, '#111', 3)
  // shoe rack, slippers, gas cylinder, a blue plastic chair, bucket plants
  bx(k, 'vc', -1.95, -1.1, 0.0, 0.75, ZF + 0.05, ZF + 0.4, '#6d5238')
  for (let i = 0; i < 6; i++) k.box('vc', [0.11, 0.025, 0.26], [-1.85 + (i % 3) * 0.3 + (rand() - 0.5) * 0.05, i < 3 ? 0.77 : 0.02, ZF + 0.25 + (i < 3 ? 0 : 0.35)], ['#1b5ea8', '#222', '#8a2b2b', '#3a3a3a', '#2c6e49', '#b7832f'][i], [0, (rand() - 0.5) * 0.8, 0])
  k.cyl('vcGloss', 0.17, 0.17, 0.62, [1.1, 0.36, ZF + 0.45], '#b3231d', undefined, 12)
  k.cyl('vcMetal', 0.08, 0.1, 0.1, [1.1, 0.72, ZF + 0.45], '#7a7d80', undefined, 8)
  {
    const cx = -5.0
    const cz = -0.9
    const C = '#2f6fb3'
    k.box('vcGloss', [0.46, 0.04, 0.44], [cx, 0.45, cz], C, [0, 0.4, 0])
    k.box('vcGloss', [0.46, 0.42, 0.04], [cx - 0.08, 0.68, cz - 0.2], C, [-0.15, 0.4, 0])
    for (const [dx, dz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) k.rod('vcGloss', [cx + dx, 0.44, cz + dz], [cx + dx * 1.15, 0, cz + dz * 1.15], 0.022, C, 5)
  }
  for (const [x, z] of [[-2.6, -0.55], [-6.4, -0.55], [2.0, -0.55]] as const) {
    k.cyl('vcGloss', 0.17, 0.14, 0.32, [x, 0.16, z], '#e9e6df', undefined, 10)
    for (let i = 0; i < 3; i++) k.sphere('vcSoft', 0.16, [x + (i - 1) * 0.08, 0.45 + (i % 2) * 0.12, z], '#4a7a35', undefined, 6)
  }
  // ---- upper floors: balconies with MS railings and clothes drying ----
  const CLOTHES = [
    ['#b3261e', '#e8e4da', '#2c3e66', '#d7a21f', '#2f6b3f'],
    ['#9c2a6b', '#e07b2a', '#e8e4da', '#555b66', '#1f5fa8'],
  ]
  ;[3.0, 6.0].forEach((fl, fi) => {
    bx(k, 'plasterPG', -6.1, -0.7, fl - 0.16, fl + 0.06, ZF, -0.72)
    stain(k, -3.4, fl - 0.7, ZF + 0.013, 5.4, 1.4)
    railingX(k, -6.05, -0.75, fl + 0.06, -0.76, 1.0, 0.14, '#4f7d96')
    railingZ(k, -6.05, ZF, -0.76, fl + 0.06, 1.0, 0.16, '#4f7d96')
    railingZ(k, -0.75, ZF, -0.76, fl + 0.06, 1.0, 0.16, '#4f7d96')
    bx(k, 'vc', -2.2, -1.25, fl + 0.06, fl + 2.2, ZF, ZF + 0.04, '#5a3b25')
    pgWindow(k, -4.3, fl + 1.45, 1.5, 1.2, ZF)
    pgWindow(k, 1.0, fl + 1.55, 1.1, 1.2, ZF)
    // clothes over the top rail (outside) and on a line inside
    let x = -5.8
    CLOTHES[fi].forEach((c, i) => {
      const w = [0.55, 0.38, 0.42, 0.7, 0.36][i]
      const h = [0.75, 0.5, 0.9, 0.6, 0.55][i]
      cloth(k, x + w / 2, fl + 1.1, -0.72, w, h, c)
      x += w + 0.25 + rand() * 0.2
    })
    k.wire('vc', [-6.0, fl + 2.1, -1.3], [-0.8, fl + 2.1, -1.3], 0.1, 0.008, '#ddd')
    cloth(k, -4.8, fl + 2.07, -1.3, 0.5, 0.9, fi ? '#e2c044' : '#7a2f8f')
    cloth(k, -3.3, fl + 2.06, -1.3, 0.6, 0.7, fi ? '#3a7d5a' : '#e8e4da')
  })
  // old window AC on the top floor with a drip stain
  bx(k, 'vc', 0.6, 1.4, 6.95, 7.4, ZF, ZF + 0.52, '#d6d1c4')
  bx(k, 'vc', 0.65, 1.35, 7.0, 7.35, ZF + 0.52, ZF + 0.54, '#5b5e60')
  stain(k, 1.0, 6.2, ZF + 0.014, 0.5, 1.6)
  // signboard on the parapet (text added in React)
  bx(k, 'vc', -6.0, 1.8, H + 0.05, H + 1.55, ZF + 0.08, ZF + 0.16, '#efbf2c')
  bx(k, 'vc', -6.05, 1.85, H + 0.0, H + 0.08, ZF + 0.08, ZF + 0.18, '#a8261d')
  bx(k, 'vc', -6.05, 1.85, H + 1.52, H + 1.6, ZF + 0.08, ZF + 0.18, '#a8261d')
  stain(k, -2.1, H + 1.1, ZF + 0.17, 7.8, 0.9)
  for (const x of [-5.2, 1.0]) k.rod('vcMetal', [x, H, ZF - 0.4], [x, H + 1.5, ZF + 0.07], 0.03, '#4a3a2c', 4)
  // ---- roof: stair headroom, black water tank, dish, clothesline ----
  bx(k, 'plasterPG', -1.0, 1.9, H, H + 2.6, -10.5, -7.6)
  bx(k, 'vc', -0.3, 0.6, H, H + 2.1, -7.6, -7.57, '#2e2a25')
  stain(k, 0.45, H + 2.0, -7.585, 2.9, 1.2)
  k.cyl('vcGloss', 0.62, 0.62, 1.15, [0.45, H + 2.6 + 0.6, -9.0], '#1a1a1a', undefined, 18)
  for (const y of [0.3, 0.75]) k.add('vcGloss', new THREE.TorusGeometry(0.625, 0.025, 4, 22), [0.45, H + 2.6 + y, -9.0], [Math.PI / 2, 0, 0], undefined, '#202020')
  k.cyl('vcGloss', 0.22, 0.22, 0.08, [0.45, H + 3.82, -9.0], '#151515', undefined, 12)
  k.rod('vc', [0.95, H + 2.7, -8.7], [1.9, H + 2.0, -8.0], 0.03, '#e6e3dc', 6)
  k.add('vcGloss', new THREE.SphereGeometry(0.4, 12, 6, 0, Math.PI * 2, 0, 0.7), [1.55, H + 1.25, -2.35], [-1.2, 0.3, 0], [1, 0.4, 1], '#e4e1da')
  k.rod('vcMetal', [1.55, H + 0.9, -2.5], [1.55, H + 1.2, -2.35], 0.02, '#777', 4)
  for (const x of [-5.8, -1.6]) k.rod('vcMetal', [x, H, -4.2], [x, H + 1.8, -4.2], 0.025, '#555', 4)
  k.wire('vc', [-5.8, H + 1.75, -4.2], [-1.6, H + 1.75, -4.2], 0.18, 0.008, '#ccc')
  ;['#e8e4da', '#1f5fa8', '#b3261e', '#e8e4da', '#3b3b3b', '#d7a21f'].forEach((c, i) => cloth(k, -5.3 + i * 0.65, H + 1.66 - Math.sin((i / 6) * Math.PI) * 0.15, -4.2, 0.45, 0.55 + (i % 3) * 0.15, c))
  for (const x of [-4.6, -3.2]) plant(k, x, H, -2.4, 0.9, '#d8d4c8')
  // ---- compound wall, gates, tin shed over the parking ----
  const WALL = 'plasterPG2'
  bx(k, WALL, -8, -0.85, 0, 1.1, -0.25, -0.05)
  bx(k, WALL, 0.85, 3.0, 0, 1.1, -0.25, -0.05)
  for (const x of [-0.85, 0.85, 3.05, 7.85]) {
    bx(k, WALL, x - 0.19, x + 0.19, 0, 1.45, -0.34, 0.04)
    bx(k, 'plaster', x - 0.23, x + 0.23, 1.45, 1.53, -0.38, 0.08, '#b5ab98')
  }
  bx(k, 'plaster', -8, -0.85, 1.1, 1.16, -0.3, 0.0, '#b5ab98')
  bx(k, 'plaster', 0.85, 3.0, 1.1, 1.16, -0.3, 0.0, '#b5ab98')
  stain(k, -4.4, 0.45, -0.04, 7.0, 0.9, true)
  gateLeaf(k, -0.66, -0.15, 0.66, 1.2, 0, 'bars', '#2f5e47')
  gateLeaf(k, 0.66, -0.15, -0.66, 1.2, -0.9, 'bars', '#2f5e47')
  gateLeaf(k, 3.25, -0.15, 2.25, 1.3, 1.5, 'sheet', '#2f5e47')
  gateLeaf(k, 7.65, -0.15, -2.25, 1.3, -1.5, 'sheet', '#2f5e47')
  for (const [x, z, h] of [[3.6, -1.0, 2.6], [7.5, -1.0, 2.6], [3.6, -7.0, 2.35], [7.5, -7.0, 2.35]] as const) k.rod('vcMetal', [x, 0, z], [x, h, z], 0.045, '#6b5a4a', 6)
  k.box('tin', [4.6, 0.04, 6.6], [5.55, 2.48, -4.0], '#8e9aa1', [-0.04, 0, 0])
  bx(k, 'concrete', 3.3, 7.8, 0.0, 0.03, -7.4, -0.3)
  // wires from the pole into the building, tangled
  const anchor: V3 = [X0 + 0.05, 8.2, ZF + 0.05]
  for (let i = 0; i < 6; i++) {
    const a: V3 = [P[0] + (i % 4) * 0.4 - 0.6, i < 4 ? 8.0 : 7.3, P[2]]
    const b: V3 = [anchor[0] + i * 0.25, anchor[1] - i * 0.12, anchor[2]]
    k.wire('vc', a, b, 0.4 + i * 0.12)
  }
  k.wire('vc', [P[0] + 0.75, 8.0, P[2]], [-1.5, 8.4, ZF + 0.06], 0.9)
  k.wire('vc', [P[0] - 0.25, 8.0, P[2]], [-1.42, 8.4, ZF + 0.06], 1.1)
  k.add('vc', new THREE.TorusGeometry(0.25, 0.025, 4, 12), [X0 + 0.2, 7.6, ZF + 0.1], [0.3, 0, 0], undefined, '#111')
  return k.build()
}

/* ------------------------------------------------------------------ */
/* Flat: clean 4-storey HSR-style apartment block                      */
/* ------------------------------------------------------------------ */

export function buildFlat(): Parts {
  rand(4242)
  const k = new Kit()
  const X0 = -7.4
  const X1 = 7.6
  const ZF = -2.6
  const ZB = -14.5
  const WHITE = '#eceae4'
  const GREY = '#8d9094'
  const CHAR = '#3a3d40'
  bx(k, 'paver', -8, 8, -0.02, 0.02, -17, 0)
  bx(k, 'grass', -7.9, -6.0, 0.02, 0.04, -2.4, -0.4)
  sideWalls(k, '#c9c4ba')
  pole(k)
  // stilt columns + upper mass
  for (const x of [-7.15, -2.4, 2.6, 7.35])
    for (const z of [-2.85, -8.5, -14.2]) bx(k, 'plaster', x - 0.22, x + 0.22, 0, 3.0, z - 0.22, z + 0.22, WHITE)
  bx(k, 'plaster', X0, X1, 2.85, 15, ZB, ZF, WHITE)
  bx(k, 'plaster', X0 - 0.05, X1 + 0.05, 2.75, 3.05, ZF - 0.05, ZF + 0.08, GREY)
  // stilt ceiling soffit lights
  for (const x of [-5, 0, 5]) k.cyl('glow', 0.12, 0.12, 0.02, [x, 2.74, -5.5], '#fff3d8', undefined, 10)
  // lobby box with glass doors and warm light
  bx(k, 'stone', -2.0, 1.8, 0, 2.85, -12, -6.0)
  bx(k, 'lit', -1.5, 1.3, 0.1, 2.5, -6.0, -5.98, '#f2d6a6')
  bx(k, 'glassClear', -1.5, 1.3, 0.1, 2.5, -5.96, -5.94)
  for (const x of [-1.5, -0.1, 1.3]) bx(k, 'vcMetal', x - 0.03, x + 0.03, 0.1, 2.5, -5.96, -5.9, '#2b2d30')
  bx(k, 'vcGloss', -2.3, 2.1, 2.55, 2.7, -6.0, -4.6, CHAR)
  // facade
  for (let f = 0; f < 4; f++) {
    const y0 = 3.0 + f * 3.0
    bx(k, 'plaster', X0 - 0.06, X1 + 0.06, y0 - 0.06, y0 + 0.08, ZF, ZF + 0.06, GREY)
    for (const [b0, b1] of [[-6.9, -2.4], [1.7, 7.1]] as const) {
      // balcony slab, glass rail, plants, french door + window behind
      bx(k, 'plaster', b0, b1, y0 - 0.02, y0 + 0.16, ZF, ZF + 1.2, WHITE)
      bx(k, 'glassClear', b0 + 0.05, b1 - 0.05, y0 + 0.16, y0 + 1.1, ZF + 1.14, ZF + 1.16)
      bx(k, 'alloy', b0, b1, y0 + 1.1, y0 + 1.15, ZF + 1.12, ZF + 1.18)
      for (const bxx of [b0 + 0.03, b1 - 0.03]) bx(k, 'glassClear', bxx - 0.01, bxx + 0.01, y0 + 0.16, y0 + 1.1, ZF, ZF + 1.15)
      bx(k, 'glassB', b0 + 0.4, b0 + 1.6, y0 + 0.16, y0 + 2.4, ZF, ZF + 0.03)
      bx(k, 'vcMetal', b0 + 0.35, b0 + 1.65, y0 + 2.4, y0 + 2.46, ZF, ZF + 0.05, '#6b6e72')
      bx(k, 'glassB', b0 + 2.1, b1 - 0.4, y0 + 0.9, y0 + 2.3, ZF, ZF + 0.03)
      bx(k, 'vcMetal', b0 + 2.05, b1 - 0.35, y0 + 0.85, y0 + 0.9, ZF, ZF + 0.08, '#6b6e72')
      const n = 3
      for (let i = 0; i < n; i++) plant(k, b0 + 0.6 + i * ((b1 - b0 - 1.2) / (n - 1)), y0 + 0.16, ZF + 0.8, 1.1 + rand() * 0.4)
      k.rod('vc', [b1 - 0.5, y0 + 2.9, ZF + 0.9], [b1 - 0.5, y0 + 2.3, ZF + 0.9], 0.006, '#333', 3)
      plant(k, b1 - 0.5, y0 + 1.95, ZF + 0.9, 0.8, '#d8d2c6', '#5a9a48')
      // AC outdoor unit on the side wall
      bx(k, 'vc', b1 - 0.05, b1 + 0.0, y0 + 0.2, y0 + 0.2, ZF + 0.2, ZF + 0.2)
      bx(k, 'vcGloss', b0 + 0.05, b0 + 0.75, y0 + 1.6, y0 + 2.1, ZF + 0.95, ZF + 1.1, '#e5e3de')
    }
    // centre strip: staircase window with wood cladding
    bx(k, 'wood', -2.0, 1.3, y0 + 0.08, y0 + 3.0, ZF, ZF + 0.08)
    bx(k, 'glassB', -1.2, 0.5, y0 + 0.7, y0 + 2.5, ZF + 0.08, ZF + 0.1)
    // warm lights in some windows
    if (f % 2 === 0) bx(k, 'lit', -6.4, -5.4, y0 + 0.3, y0 + 2.3, ZF + 0.035, ZF + 0.04, '#e9c99a')
    if (f === 1 || f === 3) bx(k, 'lit', 4.2, 6.3, y0 + 1.0, y0 + 2.2, ZF + 0.035, ZF + 0.04, '#e9c99a')
  }
  // charcoal fins
  for (const x of [-2.25, 1.55]) bx(k, 'vcGloss', x - 0.12, x + 0.12, 3.0, 16.0, ZF - 0.0, ZF + 0.5, CHAR)
  // parapet, lift core, solar heaters, tank
  bx(k, 'plaster', X0, X1, 15, 15.9, ZF - 0.2, ZF, WHITE)
  bx(k, 'plaster', X0, X0 + 0.2, 15, 15.9, ZB, ZF, WHITE)
  bx(k, 'plaster', X1 - 0.2, X1, 15, 15.9, ZB, ZF, WHITE)
  bx(k, 'plaster', X0 - 0.06, X1 + 0.06, 15.9, 16.0, ZF - 0.3, ZF + 0.06, GREY)
  bx(k, 'plaster', -1.6, 1.4, 15, 17.8, -11.2, -8.0, WHITE)
  k.cyl('vcGloss', 0.7, 0.7, 1.3, [-0.1, 18.45, -9.6], '#e8e6df', undefined, 16)
  for (const x of [-5.6, -3.8]) {
    k.box('vcGloss', [1.5, 0.05, 1.9], [x, 15.6, -6.0], '#1d2c4a', [-0.55, 0, 0])
    k.cyl('vcGloss', 0.22, 0.22, 1.5, [x, 16.2, -6.9], '#d9d6cf', [0, 0, Math.PI / 2], 10)
    k.rod('vcMetal', [x - 0.6, 15, -5.3], [x - 0.6, 16.0, -6.9], 0.025, '#888', 4)
    k.rod('vcMetal', [x + 0.6, 15, -5.3], [x + 0.6, 16.0, -6.9], 0.025, '#888', 4)
  }
  // compound wall with name board, gates, security cabin
  bx(k, 'stone', -6.6, -1.0, 0, 1.6, -0.3, -0.05)
  bx(k, 'vcGloss', -6.4, -1.2, 0.7, 1.45, -0.05, -0.02, '#2e2d2b')
  bx(k, 'plaster', -8, -6.6, 0, 1.3, -0.25, -0.05, '#d6d1c6')
  bx(k, 'plaster', 0.9, 3.0, 0, 1.3, -0.25, -0.05, '#d6d1c6')
  bx(k, 'plaster', -8, 3.0, 1.3, 1.36, -0.3, 0, GREY)
  for (const x of [-0.9, 0.9, 3.05, 7.85]) {
    bx(k, 'plaster', x - 0.2, x + 0.2, 0, 1.7, -0.35, 0.05, '#d6d1c6')
    bx(k, 'plaster', x - 0.24, x + 0.24, 1.7, 1.78, -0.39, 0.09, GREY)
    k.cyl('glow', 0.07, 0.07, 0.12, [x, 1.86, -0.15], '#fff2d6', undefined, 10)
  }
  gateLeaf(k, -0.7, -0.15, 0.7, 1.3, 0, 'slats', '#2b2d30')
  gateLeaf(k, 0.7, -0.15, -0.7, 1.3, -0.7, 'slats', '#2b2d30')
  gateLeaf(k, 3.25, -0.15, 2.25, 1.4, 1.5, 'slats', '#2b2d30')
  gateLeaf(k, 7.65, -0.15, -2.25, 1.4, -1.5, 'slats', '#2b2d30')
  // cabin
  bx(k, 'plaster', -5.9, -4.3, 0, 2.3, -2.4, -0.9, '#e1ddd3')
  bx(k, 'vcGloss', -6.15, -4.05, 2.3, 2.42, -2.65, -0.65, CHAR)
  bx(k, 'glassB', -5.6, -4.6, 1.0, 1.9, -0.9, -0.87)
  bx(k, 'glassB', -4.3, -4.27, 1.0, 1.9, -2.1, -1.2)
  bx(k, 'vc', -5.7, -4.5, 2.0, 2.2, -0.9, -0.86, '#1e3d2f')
  // the guard on a plastic chair
  k.push([-4.8, 0, -0.55], [0, 0.6, 0])
  k.box('vcGloss', [0.46, 0.04, 0.44], [0, 0.45, 0], '#e9e6df')
  k.box('vcGloss', [0.46, 0.42, 0.04], [0, 0.68, -0.2], '#e9e6df', [-0.15, 0, 0])
  for (const [dx, dz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) k.rod('vcGloss', [dx, 0.44, dz], [dx * 1.15, 0, dz * 1.15], 0.022, '#e9e6df', 5)
  seatedFigure(k, { hip: [0, 0.55, -0.02], grip: [0.18, 0.62, 0.3], foot: [0.14, 0.0, 0.42], shirtKey: 'vc', shirtColor: '#3a4d7a', pants: '#2b3346', lean: -0.08 })
  k.pop()
  // frangipani in the corner, shrubs along the wall
  tree(k, -7.0, -1.5, 0.9)
  for (let x = -3.6; x < -1.4; x += 0.6) shrub(k, x, -0.7, 0.35)
  return k.build()
}

/* ------------------------------------------------------------------ */
/* Apartment: gated society entrance + glass-and-stone tower           */
/* ------------------------------------------------------------------ */

export function buildApartment(): Parts {
  rand(999)
  const k = new Kit()
  const WHITE = '#efede8'
  const BRONZE = '#2b2621'
  bx(k, 'paver', -8, 8, -0.02, 0.02, -17, 0)
  bx(k, 'grass', -7.9, 2.0, 0.02, 0.05, -6.3, -0.35)
  sideWalls(k, '#cfc9bd')
  pole(k)
  // tower
  const TX0 = -7.0
  const TX1 = 5.5
  const TZF = -7.0
  const TZB = -16.3
  const FLOORS = 13
  const FH = 3.1
  const BASE = 4.6
  const TOP = BASE + FLOORS * FH
  bx(k, 'stone', TX0, TX1, 0, BASE, TZB, TZF - 0.6)
  bx(k, 'lit', TX0 + 1.4, TX1 - 1.4, 0.2, BASE - 0.4, TZF - 0.58, TZF - 0.56, '#f0d3a2')
  bx(k, 'glassClear', TX0 + 1.4, TX1 - 1.4, 0.2, BASE - 0.4, TZF - 0.54, TZF - 0.52)
  for (let x = TX0 + 1.4; x <= TX1 - 1.39; x += 1.6) bx(k, 'vcMetal', x - 0.03, x + 0.03, 0.2, BASE - 0.4, TZF - 0.54, TZF - 0.48, '#2b2d30')
  bx(k, 'glassB', TX0 + 0.3, TX1 - 0.3, BASE, TOP, TZB + 0.3, TZF - 0.3)
  for (let f = 0; f <= FLOORS; f++) {
    const y = BASE + f * FH
    bx(k, 'plaster', TX0 + 0.1, TX1 - 0.1, y - 0.22, y + 0.2, TZB + 0.1, TZF - 0.1, WHITE)
    if (f < FLOORS) {
      // projecting balcony with glass rail on the right bay
      bx(k, 'plaster', 1.3, TX1 + 0.2, y - 0.18, y + 0.16, TZF - 0.3, TZF + 1.2, WHITE)
      bx(k, 'glassClear', 1.35, TX1 + 0.15, y + 0.16, y + 1.1, TZF + 1.13, TZF + 1.15)
      bx(k, 'alloy', 1.3, TX1 + 0.2, y + 1.1, y + 1.14, TZF + 1.12, TZF + 1.16)
      if ((f * 7) % 3 === 0) bx(k, 'lit', TX0 + 1.3 + ((f * 5) % 4) * 1.5, TX0 + 2.6 + ((f * 5) % 4) * 1.5, y + 0.5, y + 2.6, TZF - 0.285, TZF - 0.28, '#d9b98c')
      if (f % 4 === 1) plant(k, TX1 - 0.4, y + 0.16, TZF + 0.8, 1.2)
    }
  }
  for (let x = TX0 + 1.6; x < TX1 - 0.5; x += 1.5) bx(k, 'alloy', x - 0.04, x + 0.04, BASE, TOP, TZF - 0.3, TZF - 0.2)
  for (const x of [TX0, TX1 - 1.1]) bx(k, 'stone', x, x + 1.1, BASE, TOP + 1.2, TZF - 1.1, TZF + 0.05)
  bx(k, 'stone', TX0, TX0 + 1.1, BASE, TOP + 1.2, TZB, TZB + 1.1)
  // crown pergola with a light line
  for (let x = TX0 + 0.5; x <= TX1 - 0.4; x += 1.0) bx(k, 'vcGloss', x - 0.06, x + 0.06, TOP + 0.2, TOP + 2.4, TZF - 1.0, TZF - 0.7, WHITE)
  bx(k, 'vcGloss', TX0, TX1, TOP + 2.4, TOP + 2.7, TZF - 1.2, TZF - 0.5, WHITE)
  bx(k, 'glow', TX0 + 0.2, TX1 - 0.2, TOP + 2.36, TOP + 2.4, TZF - 0.5, TZF - 0.48, '#ffe7c0')
  // porte-cochere over the drop-off (the SUV parks under it)
  bx(k, 'vcGloss', 1.6, 7.6, 4.0, 4.35, -7.6, -2.2, WHITE)
  bx(k, 'glow', 1.7, 7.5, 3.98, 4.0, -2.3, -2.25, '#ffe7c0')
  for (const z of [-2.5]) for (const x of [1.9, 7.35]) bx(k, 'stone', x - 0.18, x + 0.18, 0, 4.0, z - 0.18, z + 0.18)
  for (const x of [3.3, 5.0, 6.5]) k.cyl('glow', 0.1, 0.1, 0.02, [x, 3.99, -4.8], '#fff3d8', undefined, 10)
  // entrance portal: stone pillars, bronze beam (name in React), LED underline
  for (const [x, w] of [[-2.0, 0.9], [2.6, 0.6], [7.55, 0.9]] as const) bx(k, 'stone', x - w / 2, x + w / 2, 0, 4.4, -0.8, 0.1)
  bx(k, 'vcGloss', -2.5, 8.0, 4.4, 5.1, -0.9, 0.25, BRONZE)
  bx(k, 'glow', -2.4, 7.9, 4.38, 4.4, 0.18, 0.22, '#ffd79a')
  // boom barrier (closed) across the vehicle lane
  bx(k, 'vcGloss', 2.95, 3.3, 0, 1.0, -1.25, -0.9, '#f2c230')
  bx(k, 'vc', 2.94, 3.31, 0.3, 0.45, -1.26, -0.89, '#111')
  for (let i = 0; i < 8; i++) bx(k, 'vcGloss', 3.3 + i * 0.5, 3.8 + i * 0.5, 0.88, 0.96, -1.1, -1.04, i % 2 ? '#f4f2ee' : '#c8202a')
  // compound wall: stone with a light strip, landscaping behind
  bx(k, 'stone', -8, -2.45, 0, 1.5, -0.4, -0.1)
  bx(k, 'vcGloss', -8, -2.45, 1.5, 1.58, -0.45, -0.05, BRONZE)
  bx(k, 'glow', -8, -2.45, 1.42, 1.45, -0.06, -0.04, '#ffd79a')
  // modern glass security cabin
  bx(k, 'stone', -6.3, -3.7, 0, 0.4, -3.2, -1.2)
  bx(k, 'glass', -6.2, -3.8, 0.4, 2.6, -3.1, -1.3)
  bx(k, 'lit', -6.1, -3.9, 2.55, 2.6, -3.0, -1.4, '#fff1d6')
  bx(k, 'vcGloss', -6.7, -3.3, 2.6, 2.78, -3.6, -0.8, BRONZE)
  bx(k, 'vc', -5.6, -4.4, 0.4, 1.15, -2.2, -1.6, '#3a3430')
  k.push([-5.0, 0.4, -2.6])
  seatedFigure(k, { hip: [0, 0.6, 0], grip: [0.2, 0.85, 0.45], foot: [0.14, 0.0, 0.42], shirtKey: 'vc', shirtColor: '#2e3f6e', pants: '#25293a', lean: 0.05 })
  k.pop()
  // landscaping: palms, shrubs, bollards, path
  palm(k, -6.6, -4.6, 5.2)
  palm(k, -1.2, -5.2, 4.4)
  palm(k, 0.9, -1.3, 3.8)
  for (let x = -7.2; x < 1.8; x += 0.75) shrub(k, x, -0.9 - (Math.abs(x + 3) < 1.2 ? 0 : 0), 0.38, '#3c6e33')
  for (const [x, z] of [[-3.2, -3.4], [-2.4, -4.4], [-4.6, -5.6]] as const) shrub(k, x, z, 0.55, '#4b7d3a')
  bx(k, 'stone', -0.6, 0.8, 0.03, 0.06, -6.4, -0.2)
  for (const z of [-1.8, -3.6, -5.4]) {
    for (const x of [-0.8, 1.0]) {
      k.cyl('vcMetal', 0.06, 0.06, 0.6, [x, 0.3, z], '#2b2d30', undefined, 8)
      k.cyl('glow', 0.055, 0.055, 0.08, [x, 0.55, z], '#ffe3b0', undefined, 8)
    }
  }
  return k.build()
}

/* ------------------------------------------------------------------ */
/* Villa: four build stages                                            */
/* ------------------------------------------------------------------ */

export type VillaStage = 0 | 1 | 2 | 3
export function villaStage(build: number): VillaStage {
  return build < 0.2 ? 0 : build < 0.5 ? 1 : build < 0.85 ? 2 : 3
}

/** Structural grid shared by every stage. */
const GX = [-7.0, -3.4, 0.2, 2.45]
const GZ = [-4.2, -8.8, -13.3]
const GF_Y = 0.45
const FF_Y = 3.8
const RF_Y = 7.2

function villaGround(k: Kit, stage: VillaStage) {
  if (stage < 3) {
    bx(k, 'soil', -8, 8, -0.02, 0.025, -17, 0)
  } else {
    bx(k, 'soil', -8, 8, -0.02, 0.02, -17, -13.6)
    bx(k, 'grass', -8, -0.85, 0.0, 0.05, -13.6, -0.2)
    bx(k, 'paver', 1.0, 8, 0.0, 0.04, -9.0, -0.2)
    bx(k, 'paver', -0.85, 1.0, 0.0, 0.04, -4.0, -0.2)
  }
}

function frame(k: Kit, mat: string, withRoof: boolean, rebarTop: boolean) {
  // plinth beams
  for (const z of GZ) bx(k, mat, -7.15, 2.6, 0.2, GF_Y, z - 0.15, z + 0.15)
  for (const x of GX) bx(k, mat, x - 0.15, x + 0.15, 0.2, GF_Y, -13.45, -4.05)
  // columns (incl. the porch columns at the back)
  const cols: [number, number][] = []
  for (const x of GX) for (const z of GZ) cols.push([x, z])
  cols.push([7.35, -8.8], [7.35, -13.3], [5.0, -13.3])
  for (const [x, z] of cols) {
    bx(k, mat, x - 0.17, x + 0.17, 0, FF_Y, z - 0.17, z + 0.17)
    if (x < 3 || withRoof) bx(k, mat, x - 0.17, x + 0.17, FF_Y, RF_Y, z - 0.17, z + 0.17)
    if (rebarTop && (x < 3 || withRoof))
      for (const [dx, dz] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) k.rod('vcMetal', [x + dx, RF_Y + 0.3, z + dz], [x + dx * 1.3, RF_Y + 1.2, z + dz * 1.3], 0.012, '#6e4128', 3)
  }
  // first-floor slab (cantilevers over the porch) and roof slab
  bx(k, mat, -7.4, 7.6, FF_Y, FF_Y + 0.35, -13.6, -3.3)
  if (withRoof) bx(k, mat, -7.6, 7.8, RF_Y, RF_Y + 0.3, -13.7, -3.0)
}

/** Rough work-site clutter. */
function siteClutter(k: Kit, stage: VillaStage) {
  // sand + aggregate
  k.add('vcSoft', new THREE.ConeGeometry(stage === 2 ? 0.8 : 1.3, stage === 2 ? 0.6 : 1.0, 10), [-1.8, stage === 2 ? 0.3 : 0.5, -1.8], undefined, [1, 1, 0.8], '#c9a86a')
  if (stage < 2) k.add('vcSoft', new THREE.ConeGeometry(0.9, 0.7, 9), [-6.4, 0.35, -15.2], undefined, undefined, '#8b8b86')
  // bricks
  const nb = stage === 2 ? 1 : 3
  for (let i = 0; i < nb; i++) bx(k, 'brick', -7.6 + i * 1.3, -6.5 + i * 1.3, 0, 0.8 - i * 0.15, -2.4, -1.6)
  // cement bags
  for (let i = 0; i < 6; i++) k.box('vc', [0.6, 0.16, 0.4], [-4.6 + (i % 3) * 0.62, 0.08 + Math.floor(i / 3) * 0.16, -2.0], '#d2cec4', [0, (rand() - 0.5) * 0.2, 0])
  // rebar bundle
  for (let i = 0; i < 9; i++) k.rod('vcMetal', [-6.8 + (i % 3) * 0.05, 0.08 + Math.floor(i / 3) * 0.04, -12.2], [-0.8, 0.08 + Math.floor(i / 3) * 0.04, -12.6 + (i % 3) * 0.05], 0.012, '#6e4128', 3)
  // wheelbarrow
  k.push([-3.0, 0, -3.0], [0, 0.6, 0])
  k.add('vcMetal', new THREE.CylinderGeometry(0.45, 0.3, 0.3, 10, 1, true), [0, 0.55, 0], undefined, [1, 1, 1.4], '#4a6b3a')
  k.add('vcMetal', new THREE.TorusGeometry(0.18, 0.05, 5, 12), [0, 0.2, 0.65], [0, Math.PI / 2, 0], undefined, '#151515')
  k.rod('vcMetal', [-0.25, 0.45, -0.3], [-0.3, 0.6, -1.0], 0.02, '#333', 4)
  k.rod('vcMetal', [0.25, 0.45, -0.3], [0.3, 0.6, -1.0], 0.02, '#333', 4)
  k.pop()
  // red-white barricade on stakes along the front (leaving the gates open)
  for (const [x0, x1] of [[-7.9, -1.0], [1.0, 2.6]] as const) {
    for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 1.8))) k.rod('vc', [x, 0, -0.2], [x, 1.1, -0.2], 0.03, '#d8d2c8', 4)
    const n = Math.round((x1 - x0) / 0.5)
    for (let i = 0; i < n; i++) k.box('vc', [(x1 - x0) / n, 0.1, 0.01], [x0 + ((i + 0.5) * (x1 - x0)) / n, 0.95, -0.2], i % 2 ? '#f2efe8' : '#c62828')
  }
}

/** The "COMING SOON" site board (text in React): posts, panel, a little elevation drawing. */
function siteBoard(k: Kit) {
  const X = -4.8
  const Z = -0.6
  for (const dx of [-2.3, 2.3]) k.box('vcMetal', [0.1, 4.6, 0.1], [X + dx, 2.3, Z - 0.08], '#3a3d40')
  bx(k, 'vc', X - 2.6, X + 2.6, 2.0, 4.6, Z - 0.02, Z + 0.06, '#f4f1ea')
  bx(k, 'vc', X - 2.6, X + 2.6, 4.25, 4.6, Z + 0.06, Z + 0.07, '#1f4d37')
  bx(k, 'vc', X - 2.6, X + 2.6, 2.0, 2.12, Z + 0.06, Z + 0.07, '#c8a24a')
  // mini elevation of the finished villa on the right of the board
  const ex = X + 1.25
  const ey = 2.35
  bx(k, 'vc', ex - 0.95, ex + 1.15, ey, ey + 0.05, Z + 0.07, Z + 0.075, '#6a8f4a')
  bx(k, 'vc', ex - 0.9, ex - 0.6, ey + 0.05, ey + 1.25, Z + 0.07, Z + 0.08, '#a8957a')
  bx(k, 'vc', ex - 0.6, ex + 0.4, ey + 0.05, ey + 0.6, Z + 0.07, Z + 0.08, '#f0c987')
  bx(k, 'vc', ex - 0.9, ex + 1.1, ey + 0.6, ey + 0.66, Z + 0.07, Z + 0.085, '#f4f4f0')
  bx(k, 'vc', ex - 0.6, ex + 0.2, ey + 0.66, ey + 1.18, Z + 0.07, Z + 0.08, '#cfe2ea')
  bx(k, 'vc', ex + 0.2, ex + 1.05, ey + 0.66, ey + 1.18, Z + 0.07, Z + 0.08, '#9a6a43')
  bx(k, 'vc', ex - 0.95, ex + 1.15, ey + 1.18, ey + 1.25, Z + 0.07, Z + 0.085, '#f4f4f0')
  bx(k, 'vc', ex - 0.7, ex + 0.1, ey + 1.5, ey + 1.53, Z + 0.07, Z + 0.085, '#3a2e26')
  for (const x of [-0.7, -0.3, 0.1]) bx(k, 'vc', ex + x - 0.02, ex + x + 0.02, ey + 1.25, ey + 1.5, Z + 0.07, Z + 0.085, '#3a2e26')
}

/** Tower crane: static mast (returns the slewing-part parts separately). */
export function buildCrane(): { mast: Parts; jib: Parts; hook: Parts } {
  const Y = '#e7b416'
  const m = new Kit()
  const H = 17
  const s = 0.45
  const C: [number, number][] = [[-s, -s], [s, -s], [s, s], [-s, s]]
  bx(m, 'concrete', -1.2, 1.2, 0, 0.5, -1.2, 1.2)
  for (const [x, z] of C) m.rod('vcMetal', [x, 0.5, z], [x, H, z], 0.05, Y, 5)
  for (let y = 0.5; y < H; y += 1.0)
    for (let i = 0; i < 4; i++) {
      const [ax, az] = C[i]
      const [bx2, bz] = C[(i + 1) % 4]
      m.rod('vcMetal', [ax, y, az], [bx2, y, bz], 0.025, Y, 4)
      m.rod('vcMetal', [ax, y, az], [bx2, y + 1.0, bz], 0.02, Y, 4)
    }
  const j = new Kit()
  // slewing unit + cab
  bx(j, 'vcMetal', -0.7, 0.7, 0, 0.5, -0.7, 0.7, Y)
  bx(j, 'vcGloss', 0.4, 1.3, 0.1, 1.2, 0.3, 1.1, '#e9e6df')
  bx(j, 'glass', 0.45, 1.25, 0.6, 1.1, 1.1, 1.12)
  // jib (+z), counter-jib (-z), apex with ties
  const L = 14
  for (const x of [-0.35, 0.35]) j.rod('vcMetal', [x, 0.5, 0.5], [x, 0.5, L], 0.04, Y, 4)
  j.rod('vcMetal', [0, 1.3, 0.5], [0, 1.0, L], 0.04, Y, 4)
  for (let z = 0.5; z < L; z += 1.0) {
    j.rod('vcMetal', [-0.35, 0.5, z], [0, 1.3 - (z / L) * 0.3, z + 0.5], 0.018, Y, 3)
    j.rod('vcMetal', [0.35, 0.5, z], [0, 1.3 - (z / L) * 0.3, z + 0.5], 0.018, Y, 3)
    j.rod('vcMetal', [-0.35, 0.5, z], [0.35, 0.5, z], 0.018, Y, 3)
  }
  for (const x of [-0.3, 0.3]) j.rod('vcMetal', [x, 0.5, -0.5], [x, 0.5, -5.5], 0.05, Y, 4)
  bx(j, 'concrete', -0.7, 0.7, 0.0, 1.0, -5.6, -4.2)
  j.rod('vcMetal', [0, 0.5, 0], [0, 4.0, 0], 0.07, Y, 5)
  j.rod('vc', [0, 4.0, 0], [0, 1.0, L * 0.7], 0.012, '#222', 3)
  j.rod('vc', [0, 4.0, 0], [0, 0.6, -5.2], 0.012, '#222', 3)
  bx(j, 'glow', -0.08, 0.08, 4.0, 4.15, -0.08, 0.08, '#ff3b2f')
  // trolley + hook line + load (a bundle of rebar)
  const h = new Kit()
  bx(h, 'vcMetal', -0.35, 0.35, 0.3, 0.45, -0.3, 0.3, '#3a3d40')
  h.rod('vc', [0, 0.3, 0], [0, -7.5, 0], 0.012, '#111', 3)
  bx(h, 'vcMetal', -0.15, 0.15, -7.9, -7.5, -0.1, 0.1, '#d6a51c')
  for (const [dx, dz] of [[-0.8, 0], [0.8, 0]]) h.rod('vc', [0, -7.9, 0], [dx, -8.8, dz], 0.008, '#111', 3)
  for (let i = 0; i < 6; i++) h.rod('vcMetal', [-1.4, -8.85 + (i % 2) * 0.05, -0.1 + Math.floor(i / 2) * 0.06], [1.4, -8.85 + (i % 2) * 0.05, -0.1 + Math.floor(i / 2) * 0.06], 0.02, '#6e4128', 3)
  return { mast: m.build(), jib: j.build(), hook: h.build() }
}

/** Concrete mixer: body (static) + drum (spins about its own axis). */
export function buildMixer(): { body: Parts; drum: Parts } {
  const b = new Kit()
  bx(b, 'vcMetal', -0.5, 0.5, 0.45, 0.55, -0.9, 0.9, '#d6a51c')
  for (const x of [-0.55, 0.55]) b.add('vc', new THREE.TorusGeometry(0.28, 0.1, 6, 14), [x, 0.3, 0.2], [0, Math.PI / 2, 0], undefined, '#151515')
  b.rod('vcMetal', [0, 0.5, -0.9], [0, 0.35, -1.6], 0.04, '#d6a51c', 5)
  for (const x of [-0.45, 0.45]) b.rod('vcMetal', [x, 0.55, 0.3], [x, 1.35, 0.1], 0.05, '#d6a51c', 5)
  bx(b, 'vcMetal', -0.4, 0.4, 0.55, 1.0, -0.85, -0.35, '#3a5a8a')
  const d = new Kit()
  // drum: two cones joined, axis along local y (tilted in React)
  d.add('vcGloss', new THREE.CylinderGeometry(0.32, 0.62, 0.6, 14, 1, true), [0, 0.3, 0], undefined, undefined, '#e06a1f')
  d.add('vcGloss', new THREE.CylinderGeometry(0.62, 0.4, 0.5, 14, 1, false), [0, -0.25, 0], undefined, undefined, '#e06a1f')
  for (let i = 0; i < 4; i++) d.box('vcMetal', [0.05, 0.9, 0.06], [Math.cos((i * Math.PI) / 2) * 0.55, 0.05, Math.sin((i * Math.PI) / 2) * 0.55], '#b8551a', [0, -(i * Math.PI) / 2, 0.25])
  return { body: b.build(), drum: d.build() }
}

/** Static villa geometry for a stage (crane, mixer and lights are animated in React). */
export function buildVilla(stage: VillaStage): Parts {
  rand(31337 + stage)
  const k = new Kit()
  villaGround(k, stage)
  sideWalls(k, stage < 3 ? '#b9b2a5' : '#e8e4dc')
  pole(k)
  const WHITE = '#f1efea'
  const CEMENT = '#a8a49b'
  const DARK = '#16171a'

  if (stage === 0) {
    // footings with column starters and rebar, plinth beam lines, a labour shed at the back
    for (const x of GX)
      for (const z of GZ) {
        bx(k, 'concrete', x - 0.35, x + 0.35, 0, 0.35, z - 0.35, z + 0.35)
        bx(k, 'concrete', x - 0.16, x + 0.16, 0.35, 1.2, z - 0.16, z + 0.16)
        for (const [dx, dz] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) k.rod('vcMetal', [x + dx, 1.1, z + dz], [x + dx, 2.5, z + dz], 0.012, '#6e4128', 3)
        for (let r = 0; r < 4; r++) k.add('vcMetal', new THREE.TorusGeometry(0.15, 0.008, 3, 4), [x, 1.4 + r * 0.3, z], [Math.PI / 2, 0, Math.PI / 4], undefined, '#6e4128')
      }
    for (const z of GZ) bx(k, 'concrete', -7.15, 2.6, 0, 0.3, z - 0.14, z + 0.14)
    for (const x of GX) bx(k, 'concrete', x - 0.14, x + 0.14, 0, 0.3, -13.45, -4.05)
    // pegged string lines of the future porch
    for (const [a, b] of [[[2.6, -4.2], [7.4, -4.2]], [[7.4, -4.2], [7.4, -13.3]]] as const) {
      k.rod('vc', [a[0], 0.4, a[1]], [b[0], 0.4, b[1]], 0.006, '#f2f2f2', 3)
    }
    for (const [x, z] of [[7.4, -4.2], [7.4, -13.3]] as const) k.rod('vc', [x, 0, z], [x, 0.5, z], 0.03, '#8a6a44', 4)
    siteClutter(k, 0)
    siteBoard(k)
  }

  if (stage === 1) {
    frame(k, 'concrete', true, true)
    // slab props (bamboo) under the slabs, away from the parked car
    for (let x = -6.6; x <= 2.2; x += 1.1)
      for (let z = -4.6; z >= -13.0; z -= 1.2) bamboo(k, [x, GF_Y, z], [x + (rand() - 0.5) * 0.05, FF_Y, z])
    for (let x = -6.6; x <= 2.2; x += 1.4) for (let z = -4.6; z >= -13.0; z -= 1.6) bamboo(k, [x, FF_Y + 0.35, z], [x, RF_Y, z])
    for (let x = 3.0; x <= 7.2; x += 1.0) bamboo(k, [x, 0, -8.4], [x, FF_Y, -8.4])
    // scaffolding on the front-left and the left side, partly wrapped in green shade net
    scaffold(k, -7.6, 2.2, -2.9, -3.5, 8.6, [3.6, 6.9])
    scaffold(k, -8.0 + 0.3, -7.7 + 0.3, -4.0, -13.0, 0, [])
    for (let z = -4.0; z >= -13.01; z -= 1.8) bamboo(k, [-7.75, 0, z], [-7.75, 8.4, z])
    for (let y = 1.6; y < 8.4; y += 1.6) bamboo(k, [-7.75, y, -3.6], [-7.75, y, -13.2])
    k.quad('net', 6.2, 5.0, [-4.5, 5.6, -2.82])
    k.quad('net', 6.0, 6.0, [-7.82, 4.6, -6.2], [0, -Math.PI / 2, 0])
    siteClutter(k, 1)
    siteBoard(k)
  }

  if (stage === 2) {
    frame(k, 'concrete', true, false)
    // masonry: cement-plastered GF walls, FF right part still bare brick, glazing taped
    bx(k, 'brick', -7.15, -5.4, GF_Y, RF_Y, -4.25, -4.0)
    bx(k, 'plaster', -7.15, 2.6, GF_Y, FF_Y, -13.5, -13.2, CEMENT)
    bx(k, 'plaster', -7.15, -6.9, GF_Y, FF_Y, -13.5, -4.0, CEMENT)
    bx(k, 'plaster', 2.35, 2.6, GF_Y, FF_Y, -13.5, -4.0, CEMENT)
    bx(k, 'glassClear', -5.4, 2.45, GF_Y, FF_Y, -4.1, -4.06)
    for (let x = -5.4; x <= 2.46; x += 1.6) bx(k, 'vcGloss', x - 0.03, x + 0.03, GF_Y, FF_Y, -4.1, -4.02, DARK)
    for (let x = -4.6; x < 2.4; x += 1.6) {
      k.box('vc', [0.03, 2.2, 0.01], [x, 2.1, -4.0], '#f2f2f2', [0, 0, 0.5])
      k.box('vc', [0.03, 2.2, 0.01], [x, 2.1, -4.0], '#f2f2f2', [0, 0, -0.5])
    }
    bx(k, 'plaster', -7.15, 7.6, FF_Y + 0.35, RF_Y, -13.3, -13.0, CEMENT)
    bx(k, 'plaster', -5.4, 1.0, FF_Y + 0.35, FF_Y + 0.9, -3.6, -3.35, CEMENT)
    bx(k, 'glassClear', -5.4, 1.0, FF_Y + 0.9, RF_Y, -3.5, -3.46)
    bx(k, 'brick', 1.0, 7.6, FF_Y + 0.35, RF_Y, -3.6, -3.3)
    for (const x of [2.2, 4.2, 6.2]) bx(k, 'vc', x - 0.55, x + 0.55, FF_Y + 1.0, FF_Y + 2.8, -3.29, -3.27, '#1a1714')
    // pergola posts on the roof (slats come later)
    for (const x of [-6.8, -3.9, -1.0]) for (const z of [-3.6, -8.0]) bx(k, 'vcGloss', x - 0.08, x + 0.08, RF_Y + 0.3, RF_Y + 2.9, z - 0.08, z + 0.08, DARK)
    // remaining scaffold on the left, a ladder, paint drums
    scaffold(k, -7.6, -3.0, -2.9, -3.5, 8.6, [3.6, 6.9])
    for (const [x, z] of [[1.6, -2.3], [1.9, -2.0]] as const) k.cyl('vcGloss', 0.2, 0.2, 0.42, [x, 0.21, z], '#e8e4da', undefined, 12)
    k.rod('vc', [-2.0, 0, -3.0], [-2.0, 3.6, -3.9], 0.03, '#9c7a45', 4)
    k.rod('vc', [-1.5, 0, -3.0], [-1.5, 3.6, -3.9], 0.03, '#9c7a45', 4)
    for (let i = 1; i < 9; i++) k.rod('vc', [-2.0, i * 0.4, -3.0 - i * 0.1], [-1.5, i * 0.4, -3.0 - i * 0.1], 0.02, '#9c7a45', 4)
    k.quad('net', 4.6, 4.0, [-5.3, 6.0, -2.82])
    siteClutter(k, 2)
    siteBoard(k)
  }

  if (stage === 3) {
    // ---- the finished villa ----
    // plinth + front deck
    bx(k, 'stone', -7.3, 2.7, 0, GF_Y, -13.6, -4.0)
    bx(k, 'wood', -5.6, 2.7, GF_Y - 0.08, GF_Y, -4.0, -2.9)
    bx(k, 'stone', -0.6, 1.4, 0, 0.22, -2.9, -2.5)
    // GF: stone feature wall rising both floors, full-height glazing with a warm interior, pivot door
    bx(k, 'stone', -7.3, -5.4, GF_Y, RF_Y + 0.3, -13.4, -3.9)
    bx(k, 'plaster', -5.4, 2.6, GF_Y, FF_Y, -13.4, -10, WHITE)
    bx(k, 'plaster', 2.35, 2.6, GF_Y, FF_Y, -13.4, -4.2, WHITE)
    bx(k, 'lit', -5.3, 2.3, GF_Y, FF_Y, -8.2, -8.15, '#f3d29e')
    bx(k, 'wood', -5.35, 2.35, GF_Y, GF_Y + 0.02, -8.15, -4.1)
    bx(k, 'lit', -5.35, 2.35, FF_Y - 0.03, FF_Y, -8.15, -4.1, '#f7e4c2')
    // interior: sofa, coffee table, pendant lights, an indoor plant
    bx(k, 'vc', -4.6, -1.8, GF_Y, GF_Y + 0.42, -7.7, -6.8, '#cdbfa8')
    bx(k, 'vc', -4.6, -1.8, GF_Y, GF_Y + 0.85, -8.1, -7.7, '#c4b59c')
    bx(k, 'vc', -3.8, -2.6, GF_Y, GF_Y + 0.38, -6.3, -5.6, '#5a4030')
    for (const x of [-3.9, -3.2, -2.5]) {
      k.rod('vc', [x, FF_Y, -5.9], [x, FF_Y - 0.8, -5.9], 0.006, '#222', 3)
      k.sphere('glow', 0.11, [x, FF_Y - 0.88, -5.9], '#ffd9a0', [1, 0.8, 1], 10)
    }
    plant(k, 1.6, GF_Y, -5.2, 2.2, '#2b2b2b')
    bx(k, 'glassClear', -5.4, 2.45, GF_Y, FF_Y, -4.1, -4.06)
    for (const x of [-5.4, -3.8, -2.2, -0.6, 2.45]) bx(k, 'vcGloss', x - 0.03, x + 0.03, GF_Y, FF_Y, -4.1, -4.0, DARK)
    bx(k, 'vcGloss', -5.4, 2.45, FF_Y - 0.05, FF_Y, -4.1, -4.0, DARK)
    bx(k, 'wood', -0.5, 0.9, GF_Y, GF_Y + 3.0, -4.04, -3.96)
    bx(k, 'vcMetal', 0.65, 0.7, GF_Y + 0.9, GF_Y + 2.2, -3.95, -3.9, '#c9a24f')
    // FF slab with soffit lights; car porch underneath
    bx(k, 'plaster', -7.4, 7.6, FF_Y, FF_Y + 0.35, -13.6, -3.3, WHITE)
    bx(k, 'glow', -5.4, 7.5, FF_Y - 0.02, FF_Y, -3.42, -3.36, '#ffd8a0')
    for (const x of [3.8, 5.6]) for (const z of [-4.4, -6.6]) k.cyl('glow', 0.09, 0.09, 0.02, [x, FF_Y - 0.01, z], '#fff1d8', undefined, 10)
    bx(k, 'stone', 2.6, 7.6, 0, FF_Y, -9.0, -8.7)
    for (const [x, z] of [[7.35, -8.8], [7.35, -13.3]] as const) bx(k, 'vcGloss', x - 0.1, x + 0.1, 0, FF_Y, z - 0.1, z + 0.1, DARK)
    // FF: bedroom glazing + glass balcony on the left; timber-slat screen with warm light on the right
    bx(k, 'plaster', -5.4, 7.6, FF_Y + 0.35, RF_Y, -13.3, -9.0, WHITE)
    bx(k, 'lit', -5.3, 1.0, FF_Y + 0.35, RF_Y, -7.0, -6.95, '#f0cf9c')
    bx(k, 'glassClear', -5.4, 1.0, FF_Y + 0.35, RF_Y, -3.62, -3.58)
    for (const x of [-5.4, -3.2, -1.1, 1.0]) bx(k, 'vcGloss', x - 0.03, x + 0.03, FF_Y + 0.35, RF_Y, -3.62, -3.55, DARK)
    bx(k, 'plaster', -5.4, 1.0, FF_Y + 0.35, RF_Y, -7.0, -3.6, WHITE) // room volume behind (sides/ceiling)
    bx(k, 'lit', -5.3, 0.9, FF_Y + 0.36, RF_Y - 0.05, -3.64, -3.63, '#f3d7a8')
    bx(k, 'plaster', -5.4, 1.0, FF_Y + 0.3, FF_Y + 0.42, -3.6, -2.5, WHITE)
    bx(k, 'glassClear', -5.35, 0.95, FF_Y + 0.42, FF_Y + 1.4, -2.54, -2.52)
    bx(k, 'vcGloss', -5.4, 1.0, FF_Y + 1.4, FF_Y + 1.45, -2.56, -2.5, DARK)
    bx(k, 'plaster', 1.0, 7.6, FF_Y + 0.35, RF_Y, -9.0, -3.7, WHITE)
    bx(k, 'lit', 1.1, 7.5, FF_Y + 0.5, RF_Y - 0.15, -3.72, -3.69, '#f2c98e')
    for (let x = 1.15; x < 7.55; x += 0.2) bx(k, 'wood', x - 0.04, x + 0.04, FF_Y + 0.35, RF_Y, -3.55, -3.4)
    bx(k, 'vcGloss', 1.0, 7.6, RF_Y - 0.06, RF_Y, -3.6, -3.35, DARK)
    // roof slab: thin white edge with a concealed light line, glass parapet, pergola, planters
    bx(k, 'plaster', -7.6, 7.8, RF_Y, RF_Y + 0.3, -13.7, -3.0, WHITE)
    bx(k, 'glow', -7.5, 7.7, RF_Y - 0.02, RF_Y, -3.12, -3.06, '#ffd8a0')
    bx(k, 'glassClear', -7.5, 7.7, RF_Y + 0.3, RF_Y + 1.25, -3.08, -3.06)
    bx(k, 'vcGloss', -7.5, 7.7, RF_Y + 1.25, RF_Y + 1.29, -3.1, -3.04, DARK)
    for (const x of [-6.8, -3.9, -1.0]) for (const z of [-3.6, -8.0]) bx(k, 'vcGloss', x - 0.08, x + 0.08, RF_Y + 0.3, RF_Y + 2.9, z - 0.08, z + 0.08, DARK)
    for (const x of [-6.8, -3.9, -1.0]) bx(k, 'vcGloss', x - 0.06, x + 0.06, RF_Y + 2.8, RF_Y + 2.95, -8.2, -3.4, DARK)
    for (let z = -3.5; z >= -8.1; z -= 0.38) bx(k, 'wood', -7.1, -0.7, RF_Y + 2.95, RF_Y + 3.05, z - 0.06, z + 0.06)
    for (const z of [-4.5, -6.5]) {
      bx(k, 'vc', -6.2, -5.4, RF_Y + 0.3, RF_Y + 0.7, z - 0.4, z + 0.4, '#e7e1d6')
      bx(k, 'vc', -6.2, -5.9, RF_Y + 0.7, RF_Y + 1.2, z - 0.4, z + 0.4, '#e7e1d6')
    }
    for (const x of [0.4, 1.8, 3.2]) plant(k, x, RF_Y + 0.3, -3.6, 1.6, '#2b2b2b')
    bx(k, 'plaster', 2.8, 6.4, RF_Y + 0.3, RF_Y + 2.8, -13.2, -10.0, WHITE)
    bx(k, 'glassB', 3.6, 4.8, RF_Y + 0.3, RF_Y + 2.4, -10.0, -9.97)
    // garden: frangipani, palms by the door, shrubs, stepping stones, bollard lights
    tree(k, -5.6, -1.9, 1.05)
    palm(k, -1.4, -3.4, 3.2)
    palm(k, 2.0, -3.2, 2.8)
    for (let x = -7.4; x < -1.4; x += 0.7) shrub(k, x, -0.55, 0.36, '#3d6e34')
    for (let i = 0; i < 5; i++) bx(k, 'stone', -0.55, 0.75, 0.04, 0.08, -0.6 - i * 0.6 - 0.25, -0.6 - i * 0.6 + 0.2)
    for (const z of [-1.0, -2.4]) {
      k.cyl('vcMetal', 0.06, 0.06, 0.55, [-0.85, 0.28, z], DARK, undefined, 8)
      k.cyl('glow', 0.055, 0.055, 0.07, [-0.85, 0.52, z], '#ffe0a8', undefined, 8)
    }
    for (const x of [-6.8, -6.0]) k.cyl('glow', 0.07, 0.07, 0.02, [x, 0.06, -3.8], '#ffe0a8', undefined, 8)
    // compound wall: white render, timber inset, stone pillars, swing gates
    const W = '#f3f1ec'
    bx(k, 'plaster', -8, -0.8, 0, 1.5, -0.25, -0.05, W)
    bx(k, 'plaster', 0.8, 2.0, 0, 1.5, -0.25, -0.05, W)
    for (let y = 0.45; y < 1.35; y += 0.14) bx(k, 'wood', -6.8, -2.2, y, y + 0.1, -0.05, -0.02)
    bx(k, 'stone', -8, 2.0, 1.5, 1.58, -0.3, 0.0)
    bx(k, 'glow', -6.8, -2.2, 0.38, 0.4, -0.04, -0.02, '#ffd79a')
    for (const x of [-0.8, 0.8, 2.1, 7.85]) bx(k, 'stone', x - 0.22, x + 0.22, 0, 1.8, -0.4, 0.05)
    bx(k, 'vcMetal', -1.0, -0.6, 1.05, 1.35, 0.05, 0.07, '#b08d4a') // nameplate (text in React)
    k.cyl('glow', 0.05, 0.05, 0.06, [-0.8, 1.6, 0.08], '#ffe0a8', [Math.PI / 2, 0, 0], 8)
    gateLeaf(k, -0.6, -0.15, 1.2, 1.5, 0, 'wood', DARK)
    gateLeaf(k, 2.3, -0.15, 2.7, 1.5, 1.5, 'slats', '#2b2d30')
    gateLeaf(k, 7.65, -0.15, -2.7, 1.5, -1.5, 'slats', '#2b2d30')
  } else {
    // temporary tin gates during construction
    for (const x of [-0.85, 0.85, 2.1, 7.85]) bx(k, 'vcMetal', x - 0.06, x + 0.06, 0, 1.6, -0.25, -0.13, '#3a3d40')
    gateLeaf(k, 0.8, -0.2, -1.6, 1.5, -1.3, 'sheet', '#6a7a80')
  }
  return k.build()
}

export function treeTotal(parts: Parts) {
  let n = 0
  for (const g of Object.values(parts)) n += g.attributes.position.count / 3
  return Math.round(n)
}

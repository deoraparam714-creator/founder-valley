/**
 * Furniture builders for the Kit. Each works in a local frame: origin on the floor at the piece's
 * centre, front facing +z (use kit.at(pos, rotY, ...) to place it). 1 unit ≈ 0.85 m (founder ≈ 2.05 tall).
 */
import * as THREE from 'three'

/** Seat-top height for chairs, sofas and the cot edge (FounderModel's sitting hips sit ~0.08 above it). */
export const SEAT_Y = 0.52
import type { Kit } from './kit'

/** Steel PG cot, head at −z. Mattress top ≈ 0.55. */
export function cot(k: Kit, sheet: string, opts: { rumpled?: boolean; bare?: boolean } = {}) {
  const L = 1.05
  const Wd = 0.475
  for (const x of [-Wd + 0.03, Wd - 0.03]) for (const z of [-L + 0.03, L - 0.03]) k.span('steelDark', [x - 0.03, 0, z - 0.03], [x + 0.03, 0.46, z + 0.03])
  k.span('steelDark', [-Wd, 0.38, -L], [Wd, 0.44, -L + 0.05])
  k.span('steelDark', [-Wd, 0.38, L - 0.05], [Wd, 0.44, L])
  k.span('steelDark', [-Wd, 0.38, -L], [-Wd + 0.05, 0.44, L])
  k.span('steelDark', [Wd - 0.05, 0.38, -L], [Wd, 0.44, L])
  k.span('steelDark', [-Wd, 0.44, -L], [Wd, 0.78, -L + 0.04]) // head rail
  k.span('mattress', [-Wd + 0.03, 0.44, -L + 0.05], [Wd - 0.03, 0.52, L - 0.04])
  k.span(sheet, [-Wd - 0.01, 0.5, -L + 0.04], [Wd + 0.01, 0.545, L - 0.02])
  k.span(sheet, [-Wd - 0.015, 0.3, -L + 0.04], [-Wd - 0.005, 0.545, L - 0.02]) // sheet drape
  k.span(sheet, [Wd + 0.005, 0.3, -L + 0.04], [Wd + 0.015, 0.545, L - 0.02])
  k.box('pillow', [0, 0.6, -L + 0.27], [0.62, 0.11, 0.34])
  if (opts.rumpled) {
    k.box('blanket', [0.05, 0.58, 0.25], [0.85, 0.07, 1.05], 0.2)
    k.box('blanket', [-0.1, 0.62, 0.1], [0.5, 0.06, 0.5], -0.4)
  } else if (!opts.bare) {
    k.box('blanket', [0, 0.6, L - 0.3], [0.72, 0.11, 0.36])
  } else {
    // folded blanket pushed against the head rail, out of the sleeper's way
    k.box('blanket', [0.22, 0.6, -L + 0.12], [0.4, 0.1, 0.16])
  }
}

/** Wooden double bed, head at −z. Mattress top ≈ 0.6. */
export function bed(k: Kit, w: number, opts: { head?: string; frame?: string } = {}) {
  const L = 1.1
  const hw = w / 2
  const frame = opts.frame ?? 'wood'
  k.span(frame, [-hw, 0.08, -L], [hw, 0.36, L])
  k.span('blackMatte', [-hw + 0.1, 0, -L + 0.1], [hw - 0.1, 0.08, L - 0.1])
  k.span(opts.head ?? 'woodDark', [-hw - 0.05, 0, -L - 0.08], [hw + 0.05, 1.25, -L])
  k.span('mattress', [-hw + 0.04, 0.36, -L + 0.02], [hw - 0.04, 0.56, L - 0.03])
  k.span('sheetB', [-hw + 0.02, 0.54, -L + 0.02], [hw - 0.02, 0.6, L - 0.01])
  for (const s of [-1, 1]) k.box('pillow', [s * hw * 0.48, 0.66, -L + 0.3], [hw * 0.8, 0.14, 0.4])
  k.span('blanket', [-hw - 0.02, 0.4, 0.0], [hw + 0.02, 0.63, L + 0.02])
}

/** Sofa, back at −z, seat top at SEAT_Y. */
export function sofa(k: Kit, w: number, mat = 'sofa', cushion = 'cushion') {
  const hw = w / 2
  const d = 0.48
  k.span('woodDark', [-hw + 0.05, 0, -d + 0.05], [hw - 0.05, 0.1, d - 0.05])
  k.span(mat, [-hw, 0.1, -d], [hw, SEAT_Y - 0.12, d])
  // seat cushions
  const n = Math.max(2, Math.round(w / 1.0))
  const cw = (w - 0.36) / n
  for (let i = 0; i < n; i++) {
    const x0 = -hw + 0.18 + i * cw
    k.span(mat, [x0 + 0.01, SEAT_Y - 0.12, -d + 0.2], [x0 + cw - 0.01, SEAT_Y, d - 0.02])
    k.span(mat, [x0 + 0.01, SEAT_Y, -d + 0.02], [x0 + cw - 0.01, 1.0, -d + 0.24])
  }
  k.span(mat, [-hw, 0.1, -d], [-hw + 0.18, 0.72, d])
  k.span(mat, [hw - 0.18, 0.1, -d], [hw, 0.72, d])
  k.span(mat, [-hw, SEAT_Y - 0.12, -d], [hw, 0.94, -d + 0.08])
  k.box(cushion, [-hw + 0.42, SEAT_Y + 0.2, -d + 0.33], [0.42, 0.38, 0.12], 0.25)
  k.box(cushion, [hw - 0.42, SEAT_Y + 0.2, -d + 0.33], [0.42, 0.38, 0.12], -0.25)
}

export function table(k: Kit, w: number, d: number, h: number, top = 'wood', legs = 'woodDark', t = 0.05) {
  k.span(top, [-w / 2, h - t, -d / 2], [w / 2, h, d / 2])
  const ix = w / 2 - 0.06
  const iz = d / 2 - 0.06
  for (const x of [-ix, ix]) for (const z of [-iz, iz]) k.span(legs, [x - 0.03, 0, z - 0.03], [x + 0.03, h - t, z + 0.03])
}

export function roundTable(k: Kit, r: number, h: number, top = 'wood', base = 'woodDark') {
  k.cyl(top, [0, h - 0.05, 0], r, 0.05, 28)
  k.cyl(base, [0, 0, 0], 0.06, h - 0.05, 10)
  k.cyl(base, [0, 0, 0], 0.32, 0.04, 18)
}

/** Dining chair, seat facing +z (backrest at −z). */
export function chair(k: Kit, mat = 'woodDark', seat = mat) {
  k.span(seat, [-0.24, SEAT_Y - 0.05, -0.22], [0.24, SEAT_Y, 0.22])
  for (const x of [-0.2, 0.2]) for (const z of [-0.18, 0.18]) k.span(mat, [x - 0.025, 0, z - 0.025], [x + 0.025, SEAT_Y - 0.05, z + 0.025])
  k.span(mat, [-0.24, SEAT_Y, -0.24], [0.24, SEAT_Y + 0.55, -0.2])
}

/** Moulded plastic chair (PG staple). */
export function plasticChair(k: Kit, mat = 'plasticRed') {
  k.span(mat, [-0.25, SEAT_Y - 0.04, -0.24], [0.25, SEAT_Y, 0.24])
  for (const x of [-0.22, 0.22]) for (const z of [-0.2, 0.2]) k.rod(mat, [x * 1.1, 0, z * 1.15], [x, SEAT_Y - 0.04, z], 0.028, 6)
  k.span(mat, [-0.25, SEAT_Y, -0.26], [0.25, SEAT_Y + 0.5, -0.22])
  k.span(mat, [-0.27, SEAT_Y + 0.12, -0.24], [-0.24, SEAT_Y + 0.22, 0.2])
  k.span(mat, [0.24, SEAT_Y + 0.12, -0.24], [0.27, SEAT_Y + 0.22, 0.2])
}

export function officeChair(k: Kit) {
  k.span('officeChair', [-0.26, SEAT_Y - 0.08, -0.24], [0.26, SEAT_Y, 0.24])
  k.span('officeChair', [-0.24, SEAT_Y + 0.05, -0.28], [0.24, SEAT_Y + 0.72, -0.2])
  k.cyl('chrome', [0, 0.08, 0], 0.03, SEAT_Y - 0.16, 8)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    k.rod('blackMatte', [0, 0.08, 0], [Math.sin(a) * 0.3, 0.04, Math.cos(a) * 0.3], 0.02, 5)
  }
}

/** Open laptop; the user sits at +z. */
export function laptop(k: Kit, y: number, mat = 'laptop') {
  k.span(mat, [-0.2, y, -0.14], [0.2, y + 0.02, 0.14])
  k.add(mat, BOXG(), [0, y + 0.14, -0.17], [-0.25, 0, 0], [0.4, 0.27, 0.015])
  k.add('screen', BOXG(), [0, y + 0.14, -0.16], [-0.25, 0, 0], [0.37, 0.24, 0.006])
}

export function mug(k: Kit, pos: [number, number, number], mat = 'white') {
  k.cyl(mat, pos, 0.045, 0.1, 10)
}

export function books(k: Kit, pos: [number, number, number], n = 3) {
  const mats = ['book1', 'book2', 'book3', 'paper']
  for (let i = 0; i < n; i++) k.box(mats[i % mats.length], [pos[0], pos[1] + 0.025 + i * 0.05, pos[2]], [0.3 - i * 0.02, 0.045, 0.22], i * 0.2 - 0.2)
}

/** Potted plant: a cluster of leaf blobs. */
export function plant(k: Kit, h: number, pot = 'pot', big = false) {
  const pr = big ? 0.26 : 0.17
  k.cyl(pot, [0, 0, 0], pr * 0.8, pr * 1.6, 14, pr)
  k.cyl('soil', [0, pr * 1.55, 0], pr * 0.95, 0.03, 12)
  k.cyl('plantDark', [0, pr * 1.5, 0], 0.025, h * 0.6, 5)
  const n = big ? 9 : 6
  for (let i = 0; i < n; i++) {
    const a = i * 2.4
    const y = pr * 1.6 + h * (0.35 + (i / n) * 0.6)
    const r = (big ? 0.32 : 0.2) * (1 - (i / n) * 0.4)
    k.sphere(i % 2 ? 'plant' : 'plantDark', [Math.sin(a) * r * 0.8, y, Math.cos(a) * r * 0.8], r, [1, 0.55, 1])
  }
}

export function floorLamp(k: Kit, h = 1.7) {
  k.cyl('blackMatte', [0, 0, 0], 0.18, 0.03, 16)
  k.cyl('blackMatte', [0, 0.03, 0], 0.015, h - 0.25, 6)
  k.cyl('emitShade', [0, h - 0.3, 0], 0.22, 0.32, 16, 0.14)
}

export function pendant(k: Kit, x: number, z: number, ceil: number, y: number, r = 0.2) {
  k.rod('blackMatte', [x, ceil, z], [x, y + 0.2, z], 0.006, 4)
  k.cyl('blackMatte', [x, y + 0.05, z], r, 0.16, 16, r * 0.25)
  k.cyl('emitWarm', [x, y + 0.03, z], r * 0.85, 0.02, 16)
}

/** Kitchen counter along local x, front +z, depth 0.65; returns nothing. */
export function counter(k: Kit, len: number, top: string, body = 'cabinet', h = 0.9) {
  const hl = len / 2
  k.span(body, [-hl, 0.08, -0.32], [hl, h - 0.04, 0.3])
  k.span('blackMatte', [-hl, 0, -0.3], [hl, 0.08, 0.26])
  k.span(top, [-hl - 0.02, h - 0.04, -0.33], [hl + 0.02, h, 0.34])
  const n = Math.max(1, Math.round(len / 0.6))
  for (let i = 0; i <= n; i++) {
    const x = -hl + (i * len) / n
    k.span('blackMatte', [x - 0.004, 0.1, 0.3], [x + 0.004, h - 0.06, 0.305])
  }
  for (let i = 0; i < n; i++) {
    const x = -hl + ((i + 0.5) * len) / n
    k.span('chrome', [x - 0.08, h - 0.14, 0.305], [x + 0.08, h - 0.12, 0.33])
  }
}

export function hob(k: Kit, y: number, burners = 2) {
  k.span('stove', [-0.32, y, -0.2], [0.32, y + 0.05, 0.2])
  for (let i = 0; i < burners; i++) {
    const x = burners === 1 ? 0 : -0.16 + (i * 0.32) / (burners - 1)
    k.cyl('steelDark', [x, y + 0.05, 0], 0.08, 0.02, 12)
    k.cyl('flame', [x, y + 0.055, 0], 0.05, 0.012, 10)
  }
}

export function pressureCooker(k: Kit, pos: [number, number, number]) {
  k.cyl('vessel', pos, 0.13, 0.22, 16)
  k.cyl('vessel', [pos[0], pos[1] + 0.22, pos[2]], 0.11, 0.03, 16)
  k.cyl('black', [pos[0], pos[1] + 0.25, pos[2]], 0.02, 0.06, 6)
  k.span('black', [pos[0] + 0.12, pos[1] + 0.18, pos[2] - 0.02], [pos[0] + 0.38, pos[1] + 0.21, pos[2] + 0.02])
}

export function gasCylinder(k: Kit, pos: [number, number, number]) {
  k.cyl('cylinder', pos, 0.17, 0.55, 16)
  k.sphere('cylinder', [pos[0], pos[1] + 0.55, pos[2]], 0.17, [1, 0.5, 1])
  k.cyl('steelDark', [pos[0], pos[1] + 0.6, pos[2]], 0.05, 0.08, 8)
  k.cyl('black', [pos[0], pos[1] + 0.68, pos[2]], 0.035, 0.05, 8)
}

/** Window frame + grille in a wall along X at z (opening x0..x1, y0..y1). */
export function windowX(k: Kit, z: number, x0: number, x1: number, y0: number, y1: number, frame: string, t = 0.24, grille?: string) {
  const f = 0.06
  k.span(frame, [x0, y0, z - t / 2], [x1, y0 + f, z + t / 2])
  k.span(frame, [x0, y1 - f, z - t / 2], [x1, y1, z + t / 2])
  k.span(frame, [x0, y0, z - t / 2], [x0 + f, y1, z + t / 2])
  k.span(frame, [x1 - f, y0, z - t / 2], [x1, y1, z + t / 2])
  k.span(frame, [(x0 + x1) / 2 - 0.025, y0, z - 0.03], [(x0 + x1) / 2 + 0.025, y1, z + 0.03])
  if (grille) {
    for (let x = x0 + 0.14; x < x1 - 0.08; x += 0.14) k.rod(grille, [x, y0 + f, z + 0.06], [x, y1 - f, z + 0.06], 0.011, 5)
    k.span(grille, [x0, (y0 + y1) / 2 - 0.015, z + 0.045], [x1, (y0 + y1) / 2 + 0.015, z + 0.075])
  }
}

/** Glass curtain wall along X: mullions every `step`, glass panes, optional open panel. */
export function glazingX(k: Kit, z: number, x0: number, x1: number, y1: number, step: number, mullion: string, open?: [number, number]) {
  for (let x = x0; x <= x1 + 1e-3; x += step) k.span(mullion, [x - 0.04, 0, z - 0.06], [x + 0.04, y1, z + 0.06])
  k.span(mullion, [x0, y1 - 0.08, z - 0.06], [x1, y1, z + 0.06])
  k.span(mullion, [x0, 0, z - 0.06], [x1, 0.06, z + 0.06])
  for (let x = x0; x < x1 - 1e-3; x += step) {
    const a = x + 0.04
    const b = Math.min(x1, x + step) - 0.04
    if (open && a >= open[0] - 1e-3 && b <= open[1] + 1e-3) continue
    k.span('glass', [a, 0.06, z - 0.01], [b, y1 - 0.08, z + 0.01])
  }
}

export function railingX(k: Kit, z: number, x0: number, x1: number, h: number, mat = 'steel', glass = false) {
  k.span(mat, [x0, h - 0.04, z - 0.03], [x1, h, z + 0.03])
  if (glass) k.span('glass', [x0, 0, z - 0.01], [x1, h - 0.04, z + 0.01])
  else for (let x = x0; x <= x1 + 1e-3; x += 0.16) k.rod(mat, [x, 0, z], [x, h - 0.04, z], 0.012, 5)
}

export function ceilingFanStatic(k: Kit, ceil: number, x: number, z: number) {
  k.cyl('ceilingFan', [x, ceil - 0.08, z], 0.08, 0.08, 12)
  k.rod('ceilingFan', [x, ceil - 0.08, z], [x, ceil - 0.42, z], 0.018, 6)
}

/** Wall-mounted split AC unit facing +z. */
export function splitAC(k: Kit) {
  k.span('white', [-0.5, 0, -0.12], [0.5, 0.3, 0.1])
  k.span('offWhite', [-0.46, 0.02, 0.1], [0.46, 0.06, 0.12])
}

/** Hanging clothes: a few garments along a line from a to b. */
export function clothesLine(k: Kit, a: [number, number, number], b: [number, number, number], garments: string[]) {
  k.rod('rope', a, b, 0.014, 4)
  const rotY = Math.atan2(-(b[2] - a[2]), b[0] - a[0])
  garments.forEach((m, i) => {
    const t = (i + 1) / (garments.length + 1)
    const p: [number, number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 0.02, a[2] + (b[2] - a[2]) * t]
    const tall = m === 'towel' ? 0.7 : 0.55
    k.box(m, [p[0], p[1] - tall / 2, p[2]], [m === 'towel' ? 0.5 : 0.42, tall, 0.02], rotY)
  })
}

let _box: THREE.BoxGeometry | null = null
function BOXG() {
  return (_box ??= new THREE.BoxGeometry(1, 1, 1))
}

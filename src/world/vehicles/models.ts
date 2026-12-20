/**
 * Vehicle geometry (built once, cached). Every model faces +z with its origin on the ground at the
 * vehicle centre. Driving is on the LEFT in India and cars are right-hand drive: facing +z, the vehicle's
 * right-hand side is -x, so the steering wheel / driver's seat sit at x < 0.
 */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { canvasTex, defineMat, extrudeSide, Kit, paintKey, profileWithArches, tex, wheelParts, type P2, type Parts, type RimStyle, type V3 } from './kit'

export interface WheelDef {
  pos: V3
  /** per-wheel scale of the shared wheel geometry (x = width, y/z = radius) */
  scale?: V3
}

export interface Model {
  parts: Parts
  wheel: Parts
  wheels: WheelDef[]
  wheelR: number
  /** number-plate anchors (for 3D text), local to the vehicle */
  plates: { pos: V3; rot: V3; w: number }[]
  length: number
}

const smooth = (t: number) => {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}

// Instanced traffic paint: white base, tinted per instance.
defineMat('paintInst', {
  make: () => new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.35, roughness: 0.32 }),
  env: 0.9,
})
defineMat('shirt', { make: () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }) })
defineMat('helmet', { make: () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, metalness: 0.1 }), env: 0.6 })
// Painted / printed surfaces (canvas textures, built on first use in the browser).
defineMat('busBoard', { make: () => new THREE.MeshBasicMaterial({ map: busBoardTex(), toneMapped: false }), noShadow: true })
defineMat('truckSide', { make: () => new THREE.MeshStandardMaterial({ map: truckSideTex(), roughness: 0.62, metalness: 0.05 }), env: 0.25 })
defineMat('truckBack', { make: () => new THREE.MeshStandardMaterial({ map: truckBackTex(), roughness: 0.62, metalness: 0.05 }), env: 0.25 })

/** Remap a plane's v coordinates to the band [v0, v1] of its texture (several labels share one canvas). */
function uvRows(g: THREE.BufferGeometry, v0: number, v1: number) {
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + (v1 - v0) * uv.getY(i))
  return g
}

const DARK = '#141416'
const TRIM = '#1d1e21'
const HEAD = '#fff4dc'
const DRL = '#eaf4ff'
const TAIL = '#ff2414'
const AMBER = '#ffa01c'

/* ------------------------------------------------------------------ */
/* Cars                                                                */
/* ------------------------------------------------------------------ */

interface CarSpec {
  L: number
  W: number
  wheelR: number
  wheelW: number
  axleF: number
  axleR: number
  bottomY: number
  archR: number
  body: P2[]
  glass: P2[]
  roof: P2[]
  beltY: number
  roofY: number
  glassHalfW: number
  glassTop: number
  rim: RimStyle
}

function carShell(k: Kit, s: CarSpec, paint: string, roofKey = paint, roofColor?: string) {
  const hw = s.W / 2
  const bodyTaper = (y: number, z: number) => {
    const ez = Math.abs(z) / (s.L / 2)
    let f = 1 - 0.09 * smooth((ez - 0.78) / 0.22)
    f *= 1 - 0.06 * smooth((y - (s.beltY - 0.16)) / 0.2)
    if (y < s.bottomY + 0.1) f *= 0.97
    return f
  }
  const glassTaper = (y: number) => (1 - (1 - s.glassTop) * smooth((y - s.beltY) / (s.roofY - s.beltY))) * 1
  const arches = [
    { z: s.axleF, y: s.wheelR, r: s.archR },
    { z: s.axleR, y: s.wheelR, r: s.archR },
  ]
  k.add(paint, extrudeSide(profileWithArches(s.body, s.bottomY, arches), s.W, { bevel: 0.11, seg: 3, taper: bodyTaper, crease: 0.7 }))
  const gw = s.glassHalfW * 2
  k.add('glass', extrudeSide(s.glass, gw, { bevel: 0.04, seg: 2, taper: (y) => glassTaper(y), crease: 0.5 }))
  k.add(roofKey, extrudeSide(s.roof, gw + 0.025, { bevel: 0.025, seg: 2, taper: (y) => glassTaper(y), crease: 0.6 }), undefined, undefined, undefined, roofColor)
  // dark wheel-well liners so the arches don't show the sky
  for (const z of [s.axleF, s.axleR])
    k.add('vcDouble', new THREE.CylinderGeometry(s.archR - 0.01, s.archR - 0.01, s.W * 0.82, 16, 1, true, 0, Math.PI), [0, s.wheelR, z], [0, 0, Math.PI / 2], undefined, '#0b0b0c')
  // underbody
  k.box('vc', [s.W * 0.9, 0.06, s.L * 0.8], [0, s.bottomY + 0.04, 0], '#0e0e0f')
  return {
    bodyHalf: (y: number, z: number) => hw * bodyTaper(y, z),
    glassHalf: (y: number) => s.glassHalfW * glassTaper(y),
  }
}

function carInterior(k: Kit, s: CarSpec, opts: { dashZ: number; frontSeatZ: number; rearSeatZ: number; seatY: number }) {
  const w = s.glassHalfW * 1.9
  k.box('vc', [w, 0.16, 0.45], [0, s.beltY - 0.04, opts.dashZ], '#151517')
  // RHD: steering wheel on the right (x < 0)
  k.add('vc', new THREE.TorusGeometry(0.16, 0.022, 6, 18), [-0.4, s.beltY + 0.08, opts.dashZ - 0.28], [-0.45, 0, 0], undefined, '#0d0d0e')
  for (const x of [-0.4, 0.4]) {
    k.box('vc', [0.5, 0.62, 0.12], [x, opts.seatY + 0.36, opts.frontSeatZ - 0.22], '#2a2622', [-0.18, 0, 0])
    k.box('vc', [0.5, 0.14, 0.5], [x, opts.seatY, opts.frontSeatZ + 0.05], '#2a2622')
  }
  k.box('vc', [w * 0.95, 0.55, 0.14], [0, opts.seatY + 0.33, opts.rearSeatZ], '#2a2622', [-0.2, 0, 0])
}

function carWheels(s: CarSpec, rimKey = 'alloy') {
  const x = s.W / 2 - s.wheelW / 2 - 0.05
  return {
    wheel: wheelParts(s.wheelR, s.wheelW, s.rim, rimKey),
    wheels: [
      { pos: [x, s.wheelR, s.axleF] as V3 },
      { pos: [-x, s.wheelR, s.axleF] as V3 },
      { pos: [x, s.wheelR, s.axleR] as V3 },
      { pos: [-x, s.wheelR, s.axleR] as V3 },
    ],
  }
}

const LUX: CarSpec = {
  L: 5.0,
  W: 1.9,
  wheelR: 0.36,
  wheelW: 0.27,
  axleF: 1.52,
  axleR: -1.48,
  bottomY: 0.2,
  archR: 0.43,
  body: [
    [2.38, 0.2], [2.49, 0.32], [2.53, 0.47], [2.52, 0.62], [2.45, 0.71], [2.25, 0.77], [1.8, 0.815], [1.2, 0.855],
    [0.85, 0.885], [0.55, 0.905], [-0.6, 0.935], [-1.45, 0.955], [-1.7, 0.975], [-2.2, 0.985], [-2.42, 0.95],
    [-2.52, 0.83], [-2.54, 0.62], [-2.5, 0.42], [-2.4, 0.2],
  ],
  glass: [[0.97, 0.85], [0.08, 1.35], [-0.2, 1.425], [-0.95, 1.43], [-1.3, 1.31], [-1.78, 0.96], [-1.6, 0.88], [0.8, 0.86]],
  roof: [[0.16, 1.315], [0.08, 1.362], [-0.2, 1.438], [-0.95, 1.444], [-1.3, 1.322], [-1.36, 1.29], [-0.95, 1.395], [-0.2, 1.39], [0.06, 1.322]],
  beltY: 0.9,
  roofY: 1.43,
  glassHalfW: 0.8,
  glassTop: 0.82,
  rim: 'multi',
}

const SUV: CarSpec = {
  L: 4.3,
  W: 1.8,
  wheelR: 0.38,
  wheelW: 0.25,
  axleF: 1.3,
  axleR: -1.3,
  bottomY: 0.3,
  archR: 0.46,
  body: [
    [2.06, 0.3], [2.15, 0.44], [2.18, 0.66], [2.17, 0.86], [2.1, 0.95], [1.8, 1.0], [1.2, 1.04], [0.95, 1.07],
    [0.6, 1.08], [-1.0, 1.1], [-1.85, 1.12], [-2.06, 1.1], [-2.16, 1.0], [-2.18, 0.7], [-2.16, 0.45], [-2.08, 0.3],
  ],
  glass: [[1.0, 1.04], [0.05, 1.57], [-0.25, 1.61], [-1.6, 1.6], [-1.9, 1.54], [-2.1, 1.12], [-1.95, 1.05], [0.8, 1.05]],
  roof: [[0.12, 1.53], [0.05, 1.578], [-0.25, 1.623], [-1.6, 1.613], [-1.9, 1.553], [-1.94, 1.5], [-1.6, 1.56], [-0.25, 1.57], [0.02, 1.53]],
  beltY: 1.08,
  roofY: 1.61,
  glassHalfW: 0.76,
  glassTop: 0.86,
  rim: 'alloy5',
}

const HATCH: CarSpec = {
  L: 3.8,
  W: 1.68,
  wheelR: 0.3,
  wheelW: 0.2,
  axleF: 1.22,
  axleR: -1.2,
  bottomY: 0.2,
  archR: 0.36,
  body: [
    [1.82, 0.22], [1.9, 0.34], [1.92, 0.55], [1.86, 0.69], [1.6, 0.76], [1.1, 0.82], [0.78, 0.86], [0.5, 0.875],
    [-1.5, 0.92], [-1.82, 0.93], [-1.9, 0.85], [-1.92, 0.55], [-1.88, 0.36], [-1.8, 0.22],
  ],
  glass: [[0.86, 0.83], [0.05, 1.36], [-0.2, 1.4], [-1.45, 1.4], [-1.86, 0.98], [-1.75, 0.9], [0.7, 0.83]],
  roof: [[0.15, 1.31], [0.05, 1.365], [-0.2, 1.41], [-1.45, 1.41], [-1.56, 1.31]],
  beltY: 0.87,
  roofY: 1.4,
  glassHalfW: 0.7,
  glassTop: 0.84,
  rim: 'steel',
}

function mirrorPair(k: Kit, paint: string, x: number, y: number, z: number) {
  for (const sx of [-1, 1]) {
    k.box(paint, [0.09, 0.11, 0.19], [sx * x, y, z], undefined, [0, sx * 0.15, 0])
    k.box('glow', [0.012, 0.018, 0.12], [sx * (x + 0.04), y - 0.035, z + 0.01], AMBER)
    k.box('vc', [0.06, 0.03, 0.06], [sx * (x - 0.07), y - 0.04, z + 0.02], DARK)
  }
}

export function luxuryModel(o: { paint?: string } = {}): Model {
  const s = LUX
  const k = new Kit()
  const paint = o.paint ?? paintKey('#0f2142', { metal: 0.6, rough: 0.26 })
  const { bodyHalf, glassHalf } = carShell(k, s, paint)
  carInterior(k, s, { dashZ: 0.62, frontSeatZ: -0.3, rearSeatZ: -1.38, seatY: 0.45 })
  // --- front: tall chrome grille with horizontal slats (no badge) ---
  k.box('chrome', [0.76, 0.32, 0.05], [0, 0.5, 2.515])
  k.box('vc', [0.66, 0.25, 0.05], [0, 0.5, 2.53], '#08080a')
  for (const y of [0.42, 0.47, 0.52, 0.57]) k.box('chrome', [0.64, 0.016, 0.03], [0, y, 2.555])
  // headlamps: dark housing, projector, LED eyebrow
  for (const sx of [-1, 1]) {
    k.box('vc', [0.46, 0.09, 0.2], [sx * 0.6, 0.665, 2.42], '#0b0c10', [0.55, sx * 0.12, 0])
    k.box('glow', [0.4, 0.02, 0.05], [sx * 0.6, 0.712, 2.445], DRL, [0.55, sx * 0.12, 0])
    k.box('glow', [0.02, 0.07, 0.05], [sx * 0.8, 0.672, 2.43], DRL, [0.55, 0, 0])
    k.sphere('glow', 0.04, [sx * 0.52, 0.655, 2.45], HEAD, [1, 1, 0.5], 10)
    k.sphere('glow', 0.04, [sx * 0.66, 0.655, 2.44], HEAD, [1, 1, 0.5], 10)
    // lower intakes with chrome blades
    k.box('vc', [0.36, 0.11, 0.05], [sx * 0.6, 0.33, 2.47], '#08080a')
    k.box('chrome', [0.34, 0.014, 0.02], [sx * 0.6, 0.33, 2.5])
    k.box('chrome', [0.012, 0.012, 1.2], [sx * (bodyHalf(0.3, 1.2) + 0.004), 0.3, 0.02])
  }
  k.box('vc', [1.3, 0.05, 0.05], [0, 0.22, 2.42], '#0b0b0c')
  // --- sides ---
  for (const sx of [-1, 1]) {
    const bx = (y: number, z: number) => sx * (bodyHalf(y, z) + 0.003)
    // door shut lines
    for (const z of [0.86, -0.42]) k.box('vc', [0.008, 0.58, 0.008], [bx(0.6, z), 0.6, z], '#05060a')
    k.box('vc', [0.008, 0.42, 0.008], [bx(0.68, -1.02), 0.68, -1.02], '#05060a')
    // shoulder crease catches a highlight
    k.box(paint, [0.012, 0.012, 3.6], [bx(0.79, 0) + sx * 0.002, 0.79, 0.1])
    // chrome window line + door handles + sill
    k.box('chrome', [0.014, 0.018, 2.6], [sx * (glassHalf(s.beltY) + 0.01), s.beltY - 0.005, -0.42])
    for (const z of [0.08, -1.02]) k.box('chrome', [0.016, 0.028, 0.15], [bx(0.8, z), 0.8, z])
    k.box('chrome', [0.012, 0.02, 2.5], [bx(0.31, 0), 0.31, 0.02])
    // black B-pillar
    k.box('vc', [0.02, 0.4, 0.1], [sx * glassHalf(1.14), 1.14, -0.43], '#07080a', [0, 0, sx * 0.26])
    // side LED repeater in the fender
    k.box('glow', [0.006, 0.014, 0.1], [bx(0.72, 1.9), 0.72, 1.9], AMBER)
  }
  mirrorPair(k, paint, 1.0, 0.98, 0.7)
  // --- rear: full-width LED strip, tail clusters, diffuser, twin exhausts ---
  k.box('glow', [1.2, 0.022, 0.03], [0, 0.9, -2.47], TAIL)
  for (const sx of [-1, 1]) {
    k.box('vc', [0.44, 0.12, 0.06], [sx * 0.62, 0.86, -2.49], '#200406')
    k.box('glow', [0.4, 0.03, 0.03], [sx * 0.62, 0.885, -2.52], TAIL)
    k.box('glow', [0.36, 0.02, 0.03], [sx * 0.62, 0.84, -2.52], '#b01008')
    k.cyl('chrome', 0.05, 0.05, 0.12, [sx * 0.52, 0.27, -2.47], undefined, [Math.PI / 2, 0, 0], 14)
    k.cyl('vc', 0.038, 0.038, 0.122, [sx * 0.52, 0.27, -2.47], '#050505', [Math.PI / 2, 0, 0], 12)
  }
  k.box('chrome', [1.1, 0.016, 0.02], [0, 0.66, -2.545])
  k.box('vc', [1.5, 0.12, 0.06], [0, 0.29, -2.44], '#0b0b0c')
  k.box('vc', [0.54, 0.14, 0.02], [0, 0.55, -2.548], '#f4f4f0')
  k.box('vc', [0.5, 0.13, 0.02], [0, 0.33, 2.52], '#f4f4f0')
  const w = carWheels(s, 'alloy')
  return {
    parts: k.build(),
    ...w,
    wheelR: s.wheelR,
    plates: [
      { pos: [0, 0.55, -2.56], rot: [0, Math.PI, 0], w: 0.5 },
      { pos: [0, 0.33, 2.532], rot: [0, 0, 0], w: 0.46 },
    ],
    length: s.L,
  }
}

export function suvModel(o: { paint?: string } = {}): Model {
  const s = SUV
  const k = new Kit()
  const paint = o.paint ?? paintKey('#e8eaeb', { metal: 0.25, rough: 0.3 })
  // contrast black "floating" roof
  const { bodyHalf, glassHalf } = carShell(k, s, paint, 'vcGloss', '#0c0d0f')
  carInterior(k, s, { dashZ: 0.62, frontSeatZ: -0.3, rearSeatZ: -1.3, seatY: 0.6 })
  // black cladding: arch flares + sill strips
  for (const sx of [-1, 1]) {
    for (const z of [s.axleF, s.axleR]) {
      k.add('vc', new THREE.TorusGeometry(s.archR + 0.015, 0.05, 4, 16, Math.PI), [sx * (bodyHalf(0.6, z) - 0.015), s.wheelR, z], [0, Math.PI / 2, 0], [1, 1, 0.7], TRIM)
    }
    k.box('vc', [0.05, 0.16, 1.66], [sx * (bodyHalf(0.42, 0) + 0.005), 0.42, 0], TRIM)
    for (const z of [0.82, -0.4]) k.box('vc', [0.008, 0.62, 0.008], [sx * (bodyHalf(0.78, z) + 0.003), 0.78, z], '#202226')
    k.box('vc', [0.008, 0.5, 0.008], [sx * (bodyHalf(0.84, -0.86) + 0.003), 0.84, -0.86], '#202226')
    for (const z of [0.1, -0.95]) k.box('alloy', [0.016, 0.03, 0.15], [sx * (bodyHalf(0.95, z) + 0.006), 0.95, z])
    // roof rails
    k.box('alloy', [0.045, 0.045, 1.6], [sx * 0.6, 1.66, -0.85])
    for (const z of [-0.1, -1.6]) k.box('vc', [0.05, 0.06, 0.1], [sx * 0.6, 1.63, z], TRIM)
    k.box('vc', [0.02, 0.46, 0.1], [sx * (glassHalf(1.33) - 0.0), 1.33, -0.4], '#07080a', [0, 0, sx * 0.2])
    k.box('vc', [0.02, 0.4, 0.1], [sx * (glassHalf(1.33) - 0.0), 1.33, -1.25], '#07080a', [0, 0, sx * 0.2])
    k.box('alloy', [0.012, 0.016, 2.6], [sx * (glassHalf(s.beltY) + 0.01), s.beltY + 0.01, -0.5])
  }
  mirrorPair(k, paint, 0.95, 1.1, 0.72)
  // front: big dark grille, slim LED DRL at the bonnet line, lamps low in the bumper, silver skid plate
  k.box('vc', [1.0, 0.3, 0.05], [0, 0.66, 2.17], '#0a0a0c')
  for (const y of [0.56, 0.62, 0.68, 0.74]) k.box('vcMetal', [0.94, 0.014, 0.02], [0, y, 2.195], '#3a3c40')
  k.box('chrome', [1.04, 0.025, 0.03], [0, 0.83, 2.172])
  for (const sx of [-1, 1]) {
    k.box('vc', [0.42, 0.07, 0.1], [sx * 0.6, 0.9, 2.12], '#0b0c10', [0.5, sx * 0.15, 0])
    k.box('glow', [0.4, 0.024, 0.04], [sx * 0.6, 0.925, 2.165], DRL, [0.5, sx * 0.15, 0])
    k.box('vc', [0.24, 0.13, 0.06], [sx * 0.68, 0.55, 2.165], '#0b0c10')
    k.sphere('glow', 0.04, [sx * 0.63, 0.55, 2.19], HEAD, [1, 1, 0.5], 10)
    k.sphere('glow', 0.04, [sx * 0.74, 0.55, 2.188], HEAD, [1, 1, 0.5], 10)
    k.box('glow', [0.1, 0.025, 0.03], [sx * 0.68, 0.47, 2.18], AMBER)
    // tail lamps
    k.box('vc', [0.3, 0.17, 0.06], [sx * 0.68, 0.92, -2.15], '#200406')
    k.box('glow', [0.26, 0.03, 0.03], [sx * 0.68, 0.96, -2.18], TAIL)
    k.box('glow', [0.03, 0.12, 0.03], [sx * 0.81, 0.91, -2.17], TAIL)
  }
  k.box('alloy', [1.05, 0.08, 0.08], [0, 0.34, 2.1])
  k.box('vc', [1.7, 0.16, 0.08], [0, 0.42, 2.12], TRIM)
  k.box('alloy', [0.9, 0.07, 0.07], [0, 0.35, -2.12])
  k.box('vc', [1.7, 0.16, 0.08], [0, 0.42, -2.14], TRIM)
  k.box('glow', [0.9, 0.02, 0.02], [0, 0.99, -2.17], '#c01208')
  k.box('vcGloss', [1.3, 0.04, 0.16], [0, 1.6, -1.94], '#0c0d0f') // spoiler lip
  k.box('vc', [0.5, 0.13, 0.02], [0, 0.62, -2.185], '#f4f4f0')
  k.box('vc', [0.5, 0.13, 0.02], [0, 0.5, 2.185], '#f4f4f0')
  const w = carWheels(s, 'alloy')
  return {
    parts: k.build(),
    ...w,
    wheelR: s.wheelR,
    plates: [
      { pos: [0, 0.62, -2.197], rot: [0, Math.PI, 0], w: 0.46 },
      { pos: [0, 0.5, 2.197], rot: [0, 0, 0], w: 0.46 },
    ],
    length: s.L,
  }
}

/** Generic small hatchback for traffic and rentals (paint tinted per instance by default). */
export function hatchModel(o: { paint?: string } = {}): Model {
  const s = HATCH
  const k = new Kit()
  const paint = o.paint ?? 'paintInst'
  const { bodyHalf } = carShell(k, s, paint)
  carInterior(k, s, { dashZ: 0.55, frontSeatZ: -0.25, rearSeatZ: -1.1, seatY: 0.42 })
  for (const sx of [-1, 1]) {
    k.box('vc', [0.3, 0.13, 0.08], [sx * 0.56, 0.66, 1.86], '#15161a')
    k.sphere('glow', 0.05, [sx * 0.56, 0.66, 1.89], HEAD, [1.6, 1, 0.5], 10)
    k.box('glow', [0.06, 0.03, 0.03], [sx * 0.69, 0.63, 1.87], AMBER)
    k.box('glow', [0.13, 0.26, 0.04], [sx * 0.7, 0.72, -1.905], TAIL)
    for (const z of [0.78, -0.4]) k.box('vc', [0.008, 0.56, 0.008], [sx * (bodyHalf(0.6, z) + 0.003), 0.6, z], '#1a1b1e')
    k.box('vc', [0.04, 0.08, 3.1], [sx * (bodyHalf(0.28, 0) + 0.01), 0.27, 0], TRIM)
  }
  mirrorPair(k, paint, 0.88, 0.92, 0.66)
  k.box('vc', [0.7, 0.14, 0.05], [0, 0.55, 1.92], '#0c0c0e')
  k.box('vc', [1.6, 0.16, 0.08], [0, 0.32, 1.9], TRIM)
  k.box('vc', [1.6, 0.16, 0.08], [0, 0.32, -1.9], TRIM)
  k.box('vc', [0.46, 0.12, 0.02], [0, 0.4, 1.95], '#f4f4f0')
  k.box('vc', [0.46, 0.12, 0.02], [0, 0.52, -1.935], '#f4f4f0')
  const w = carWheels(s, 'alloy')
  return {
    parts: k.build(),
    ...w,
    wheelR: s.wheelR,
    plates: [
      { pos: [0, 0.52, -1.947], rot: [0, Math.PI, 0], w: 0.46 },
      { pos: [0, 0.4, 1.962], rot: [0, 0, 0], w: 0.46 },
    ],
    length: s.L,
  }
}

/* ------------------------------------------------------------------ */
/* Seated figures                                                      */
/* ------------------------------------------------------------------ */

/**
 * Simple seated figure (person ≈2.05 tall) with hips at `hip`, hands on bars at `grip` (±x), feet at `foot`.
 * Shirt goes under `shirtKey` (instance-tinted in traffic), helmet optional.
 */
export function seatedFigure(
  k: Kit,
  o: { hip: V3; grip: V3; foot: V3; shirtKey: string; shirtColor?: string; skin?: string; pants?: string; helmet?: string | null; lean?: number },
) {
  const [hx, hy, hz] = o.hip
  const lean = o.lean ?? 0.12
  const skin = o.skin ?? '#8a5a3c'
  const pants = o.pants ?? '#2b3346'
  const sh: V3 = [hx, hy + 0.6, hz + 0.6 * Math.sin(lean)]
  // torso
  k.add(o.shirtKey, new THREE.CapsuleGeometry(0.17, 0.36, 3, 10), [hx, hy + 0.3, hz + 0.3 * Math.sin(lean)], [lean, 0, 0], [1.1, 1, 0.75], o.shirtColor ?? '#ffffff')
  // neck + head
  k.cyl('vc', 0.055, 0.06, 0.12, [sh[0], sh[1] + 0.1, sh[2]], skin, undefined, 8)
  if (o.helmet) {
    k.sphere(o.helmet === 'inst' ? 'helmet' : 'vcGloss', 0.155, [sh[0], sh[1] + 0.28, sh[2] - 0.01], o.helmet === 'inst' ? '#ffffff' : o.helmet, [1, 1, 1.12], 14)
    k.sphere('glass', 0.15, [sh[0], sh[1] + 0.25, sh[2] + 0.03], undefined, [0.9, 0.55, 1.0], 10)
  } else {
    k.sphere('vc', 0.12, [sh[0], sh[1] + 0.26, sh[2]], skin, [0.92, 1.08, 1], 12)
    k.sphere('vc', 0.125, [sh[0], sh[1] + 0.31, sh[2] - 0.02], '#16120f', [0.95, 0.7, 1], 10)
  }
  for (const sx of [-1, 1]) {
    // arms: shoulder → elbow → grip
    const s0: V3 = [sh[0] + sx * 0.2, sh[1] - 0.04, sh[2]]
    const g: V3 = [o.grip[0] * sx, o.grip[1], o.grip[2]]
    const el: V3 = [(s0[0] + g[0]) / 2 + sx * 0.06, (s0[1] + g[1]) / 2 - 0.06, (s0[2] + g[2]) / 2 - 0.04]
    k.rod(o.shirtKey, s0, el, 0.055, o.shirtColor ?? '#ffffff', 6)
    k.rod('vc', el, g, 0.045, skin, 6)
    k.sphere('vc', 0.045, g, skin, undefined, 6)
    // legs: hip → knee → foot
    const h: V3 = [hx + sx * 0.1, hy, hz]
    const f: V3 = [o.foot[0] * sx, o.foot[1], o.foot[2]]
    const kn: V3 = [hx + sx * 0.15, Math.max(hy, f[1] + 0.45), (hz + f[2]) / 2 + 0.22]
    k.rod('vc', h, kn, 0.08, pants, 6)
    k.rod('vc', kn, [f[0], f[1] + 0.06, f[2]], 0.06, pants, 6)
    k.box('vc', [0.1, 0.08, 0.24], [f[0], f[1] + 0.03, f[2] + 0.06], '#1b1714')
  }
}

/* ------------------------------------------------------------------ */
/* Two-wheelers                                                        */
/* ------------------------------------------------------------------ */

/** Second-hand scooter: faded matte paint, a scratch, a helmet hanging off the mirror. */
export function scooterModel(o: { paint: string; worn?: boolean; helmet?: boolean; rider?: boolean } = { paint: 'scooter' }): Model {
  const k = new Kit()
  const paint = o.paint
  const r = 0.23
  const zr = -0.55
  const zf = 0.62
  // rear body with the wheel arch cut out
  const rear = profileWithArches(
    [[0.02, 0.3], [0.0, 0.42], [-0.12, 0.62], [-0.2, 0.71], [-0.5, 0.74], [-0.8, 0.72], [-0.93, 0.65], [-0.97, 0.55], [-0.93, 0.42], [-0.84, 0.3]],
    0.3,
    [{ z: zr, y: r, r: 0.285 }],
  )
  k.add(paint, extrudeSide(rear, 0.44, { bevel: 0.1, seg: 3, taper: (y, z) => 1 - 0.18 * smooth((-z - 0.7) / 0.27) - 0.1 * smooth((y - 0.6) / 0.14) }))
  // seat
  k.add('vcGloss', extrudeSide([[-0.1, 0.7], [-0.17, 0.79], [-0.5, 0.83], [-0.82, 0.81], [-0.92, 0.74], [-0.86, 0.69]], 0.36, { bevel: 0.06, seg: 2 }), undefined, undefined, undefined, '#1c1a18')
  // floorboard + mat
  k.box('vc', [0.34, 0.07, 0.42], [0, 0.3, 0.17], '#2a2a2b')
  k.box('vc', [0.28, 0.01, 0.36], [0, 0.34, 0.17], '#171717')
  // leg shield / front body
  k.add(paint, extrudeSide([[0.16, 0.27], [0.4, 0.29], [0.49, 0.5], [0.53, 0.8], [0.51, 1.0], [0.43, 1.03], [0.37, 0.82], [0.3, 0.5], [0.19, 0.36]], 0.5, { bevel: 0.07, seg: 3, taper: (y) => 1 - 0.25 * smooth((y - 0.7) / 0.3) }))
  // inner panel (glove box side)
  k.box('vc', [0.38, 0.5, 0.03], [0, 0.66, 0.335], '#2b2b2c', [-0.22, 0, 0])
  // front fender over the wheel
  k.add(paint, new THREE.CylinderGeometry(r + 0.05, r + 0.05, 0.15, 14, 1, true, 0.35, 2.1), [0, r, zf], [0, 0, Math.PI / 2])
  // fork + steering column
  for (const sx of [-1, 1]) k.rod('vcMetal', [sx * 0.06, r, zf], [sx * 0.05, 0.6, 0.52], 0.024, '#3a3b3e')
  k.rod('vc', [0, 0.86, 0.5], [0, 1.02, 0.46], 0.04, '#1a1a1a')
  // handlebar cowl, headlamp, grips, mirrors
  k.add(paint, new RoundedBoxGeometry(0.44, 0.14, 0.24, 2, 0.05), [0, 1.06, 0.48])
  k.sphere('glow', 0.1, [0, 1.06, 0.6], HEAD, [0.9, 0.5, 0.3], 12)
  k.add('chrome', new THREE.TorusGeometry(0.09, 0.012, 5, 18), [0, 1.06, 0.6], undefined, [1, 0.55, 1])
  k.box('vc', [0.3, 0.05, 0.1], [0, 1.15, 0.43], '#121212') // speedo pod
  k.box('glow', [0.1, 0.03, 0.005], [0, 1.15, 0.38], '#c8e6ff', [0.6, 0, 0])
  for (const sx of [-1, 1]) {
    k.rod('vcMetal', [sx * 0.2, 1.07, 0.45], [sx * 0.34, 1.08, 0.42], 0.016, '#4a4c50')
    k.cyl('vc', 0.024, 0.024, 0.12, [sx * 0.37, 1.08, 0.42], '#141414', [0, 0, Math.PI / 2], 8)
    k.rod('vcMetal', [sx * 0.2, 1.11, 0.46], [sx * 0.27, 1.3, 0.44], 0.009, '#2a2a2c', 4)
    k.sphere('vcMetal', 0.055, [sx * 0.28, 1.33, 0.44], '#202022', [1.2, 0.8, 0.35], 8)
    k.box('glow', [0.05, 0.03, 0.03], [sx * 0.23, 1.06, 0.58], AMBER)
  }
  // rear: tail lamp, plate, grab rail
  k.box('glow', [0.18, 0.05, 0.03], [0, 0.6, -0.965], TAIL)
  k.box('glow', [0.04, 0.03, 0.02], [0.13, 0.6, -0.95], AMBER)
  k.box('glow', [0.04, 0.03, 0.02], [-0.13, 0.6, -0.95], AMBER)
  k.box('vc', [0.22, 0.11, 0.012], [0, 0.45, -0.94], '#f2f0e8', [-0.25, 0, 0])
  k.rod('vcMetal', [0.15, 0.78, -0.62], [0.12, 0.8, -0.9], 0.016, '#2a2a2c')
  k.rod('vcMetal', [-0.15, 0.78, -0.62], [-0.12, 0.8, -0.9], 0.016, '#2a2a2c')
  k.rod('vcMetal', [0.12, 0.8, -0.9], [-0.12, 0.8, -0.9], 0.016, '#2a2a2c')
  // engine / CVT casing on the left (+x), muffler on the right (-x)
  k.add('alloy', new RoundedBoxGeometry(0.1, 0.17, 0.52, 2, 0.04), [0.19, 0.3, -0.38])
  k.cyl('vc', 0.065, 0.065, 0.44, [-0.17, 0.27, -0.62], '#1b1b1c', [Math.PI / 2 - 0.08, 0, 0], 10)
  k.add('chrome', new THREE.CylinderGeometry(0.07, 0.07, 0.24, 10, 1, true, Math.PI * 1.1, Math.PI * 0.8), [-0.17, 0.27, -0.6], [Math.PI / 2 - 0.08, 0, 0])
  // centre stand
  k.rod('vcMetal', [0.1, 0.24, -0.1], [0.12, 0.02, -0.2], 0.014, '#1d1d1e')
  k.rod('vcMetal', [-0.1, 0.24, -0.1], [-0.12, 0.02, -0.2], 0.014, '#1d1d1e')
  if (o.worn) {
    // a long scratch and scuffs on the right panel, a faded patch
    k.box('vc', [0.004, 0.007, 0.26], [-0.222, 0.56, -0.45], '#cbbcab', [0.12, 0, 0])
    k.box('vc', [0.004, 0.005, 0.12], [-0.222, 0.53, -0.62], '#cbbcab', [-0.2, 0, 0])
    k.box('vc', [0.004, 0.005, 0.08], [-0.222, 0.6, -0.3], '#b7a898', [0.3, 0, 0])
    k.box('vc', [0.003, 0.05, 0.03], [0.255, 0.75, 0.44], '#6b6b6b') // chipped leg-shield edge
  }
  if (o.helmet) {
    // half-face helmet hanging from the left mirror stalk
    k.rod('vc', [0.24, 1.18, 0.45], [0.3, 0.98, 0.44], 0.006, '#111', 3)
    k.add('vcGloss', new THREE.SphereGeometry(0.15, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.6), [0.3, 0.88, 0.44], [0.3, 0, 0.5], [1, 0.95, 1.12], '#d8d2c4')
    k.sphere('glass', 0.13, [0.33, 0.86, 0.5], undefined, [0.8, 0.5, 0.6], 8)
    k.box('vc', [0.01, 0.06, 0.12], [0.44, 0.86, 0.44], '#3a3a3a', [0, 0, 0.5])
  }
  if (o.rider) riderFigure(k, 'scooter')
  const wheel = wheelParts(r, 0.13, 'scooter', 'alloy')
  return {
    parts: k.build(),
    wheel,
    wheels: [{ pos: [0, r, zf] }, { pos: [0, r, zr] }],
    wheelR: r,
    plates: [{ pos: [0, 0.452, -0.948], rot: [-0.25, Math.PI, 0], w: 0.2 }],
    length: 1.8,
  }
}

/** Classic cruiser motorcycle: round headlamp, teardrop tank, chrome exhaust, wire wheels. */
export function bikeModel(o: { paint?: string; rider?: boolean } = {}): Model {
  const k = new Kit()
  const paint = o.paint ?? paintKey('#5a0d14', { metal: 0.35, rough: 0.22 })
  const r = 0.34
  const zf = 0.78
  const zr = -0.68
  const FR = '#0e0e10'
  // frame
  const head: V3 = [0, 1.02, 0.55]
  k.rod('vcGloss', head, [0, 0.95, -0.22], 0.032, FR)
  k.rod('vcGloss', [0, 0.95, -0.22], [0, 0.8, -0.72], 0.026, FR)
  k.rod('vcGloss', [0, 0.98, 0.52], [0, 0.32, 0.3], 0.03, FR)
  for (const sx of [-1, 1]) {
    k.rod('vcGloss', [sx * 0.07, 0.32, 0.3], [sx * 0.07, 0.26, -0.18], 0.022, FR)
    k.rod('vcGloss', [sx * 0.07, 0.26, -0.18], [sx * 0.08, r, zr], 0.02, FR)
    k.rod('vcGloss', [sx * 0.07, 0.88, -0.28], [sx * 0.08, r, zr], 0.018, FR)
    // forks (chrome) with rubber gaiters
    k.rod('chrome', [sx * 0.085, r, zf], [sx * 0.085, 1.1, 0.53], 0.024)
    k.rod('vc', [sx * 0.085, 0.62, 0.68], [sx * 0.085, 0.78, 0.64], 0.034, '#151515')
    // rear shocks
    k.rod('chrome', [sx * 0.11, 0.38, -0.66], [sx * 0.11, 0.86, -0.44], 0.018)
    k.rod('vc', [sx * 0.11, 0.6, -0.56], [sx * 0.11, 0.78, -0.48], 0.03, '#202020')
    // crash guard loop
    k.rod('chrome', [sx * 0.07, 0.34, 0.33], [sx * 0.25, 0.42, 0.38], 0.016)
    k.rod('chrome', [sx * 0.25, 0.42, 0.38], [sx * 0.25, 0.72, 0.36], 0.016)
    k.rod('chrome', [sx * 0.25, 0.72, 0.36], [sx * 0.05, 0.9, 0.42], 0.016)
    // side toolbox panels
    k.add(paint, new RoundedBoxGeometry(0.08, 0.2, 0.26, 2, 0.03), [sx * 0.13, 0.66, -0.3])
    // tank knee pads
    k.box('vc', [0.02, 0.09, 0.14], [sx * 0.165, 0.95, 0.12], '#1c1c1c', [0, sx * 0.25, 0])
    // gold pinstripe flash on the tank (no badge)
    k.sphere('vcMetal', 0.06, [sx * 0.168, 1.0, 0.22], '#caa24f', [0.08, 0.5, 1.5], 10)
    // mirrors
    k.rod('chrome', [sx * 0.26, 1.19, 0.48], [sx * 0.3, 1.38, 0.46], 0.008)
    k.add('chrome', new THREE.CylinderGeometry(0.055, 0.055, 0.02, 14), [sx * 0.3, 1.4, 0.46], [Math.PI / 2, 0, 0])
    k.box('vc', [0.03, 0.03, 0.03], [sx * 0.2, 1.1, 0.7], '#151515')
    k.box('glow', [0.05, 0.035, 0.03], [sx * 0.2, 1.1, 0.72], AMBER)
  }
  // teardrop tank
  k.sphere(paint, 0.2, [0, 1.0, 0.2], undefined, [0.85, 0.62, 1.75], 18)
  k.cyl('chrome', 0.04, 0.045, 0.03, [0, 1.125, 0.28], undefined, undefined, 12)
  // engine: crankcase, finned barrel, chrome covers
  k.add('alloy', new RoundedBoxGeometry(0.22, 0.26, 0.34, 2, 0.05), [0, 0.42, 0.08])
  k.cyl('alloy', 0.075, 0.075, 0.28, [0, 0.68, 0.18], undefined, [-0.2, 0, 0], 12)
  for (let i = 0; i < 7; i++) k.add('darkAlloy', new RoundedBoxGeometry(0.22, 0.016, 0.2, 1, 0.006), [0, 0.58 + i * 0.033, 0.16 + i * 0.007], [-0.2, 0, 0])
  k.add('alloy', new RoundedBoxGeometry(0.2, 0.08, 0.2, 1, 0.03), [0, 0.83, 0.21], [-0.2, 0, 0])
  k.cyl('chrome', 0.11, 0.11, 0.04, [0.12, 0.42, 0.05], undefined, [0, 0, Math.PI / 2], 18)
  k.cyl('chrome', 0.07, 0.07, 0.04, [-0.12, 0.45, 0.14], undefined, [0, 0, Math.PI / 2], 14)
  k.add('alloy', new RoundedBoxGeometry(0.16, 0.2, 0.22, 2, 0.04), [0.02, 0.42, -0.16])
  // chrome exhaust on the right (-x): header pipe, long silencer, peashooter tip
  k.rod('chrome', [-0.04, 0.72, 0.32], [-0.12, 0.42, 0.4], 0.028, undefined, 8)
  k.rod('chrome', [-0.12, 0.42, 0.4], [-0.16, 0.3, 0.18], 0.028, undefined, 8)
  k.rod('chrome', [-0.16, 0.3, 0.18], [-0.17, 0.33, -0.2], 0.03, undefined, 8)
  k.cyl('chrome', 0.055, 0.05, 0.6, [-0.18, 0.37, -0.5], undefined, [Math.PI / 2 - 0.1, 0, 0], 14)
  k.add('chrome', new THREE.ConeGeometry(0.052, 0.16, 14, 1, true), [-0.18, 0.4, -0.86], [-Math.PI / 2 - 0.1, 0, 0])
  k.cyl('vc', 0.03, 0.03, 0.01, [-0.18, 0.41, -0.94], '#0a0a0a', [Math.PI / 2 - 0.1, 0, 0], 10)
  // chain guard
  k.box('vcGloss', [0.03, 0.08, 0.52], [0.12, 0.36, -0.42], FR, [-0.05, 0, 0])
  // fenders
  k.add(paint, new THREE.CylinderGeometry(r + 0.05, r + 0.05, 0.13, 16, 1, true, 0.3, 2.3), [0, r, zf], [0, 0, Math.PI / 2])
  k.add(paint, new THREE.CylinderGeometry(r + 0.06, r + 0.06, 0.17, 16, 1, true, 1.5, 2.4), [0, r, zr], [0, 0, Math.PI / 2])
  // long brown seat
  k.add('vc', extrudeSide([[0.02, 0.9], [-0.06, 0.97], [-0.3, 0.97], [-0.58, 0.99], [-0.7, 0.95], [-0.62, 0.89]], 0.3, { bevel: 0.06, seg: 2 }), undefined, undefined, undefined, '#4a2c1c')
  // headlamp: chrome bucket, glowing lens, pilot lamps; speedo
  k.cyl('chrome', 0.115, 0.1, 0.14, [0, 1.12, 0.68], undefined, [Math.PI / 2, 0, 0], 18)
  k.cyl('glow', 0.1, 0.1, 0.01, [0, 1.12, 0.755], HEAD, [Math.PI / 2, 0, 0], 18)
  k.add('chrome', new THREE.TorusGeometry(0.108, 0.012, 6, 20), [0, 1.12, 0.752])
  for (const sx of [-1, 1]) k.sphere('glow', 0.022, [sx * 0.1, 1.19, 0.68], '#ffe8b0', undefined, 8)
  k.cyl('chrome', 0.055, 0.055, 0.05, [0, 1.24, 0.56], undefined, [-0.6, 0, 0], 14)
  k.cyl('glow', 0.045, 0.045, 0.005, [0, 1.262, 0.548], '#e8f2e0', [-0.6, 0, 0], 14)
  // handlebar
  k.rod('chrome', [-0.18, 1.2, 0.5], [0.18, 1.2, 0.5], 0.016)
  for (const sx of [-1, 1]) {
    k.rod('chrome', [sx * 0.18, 1.2, 0.5], [sx * 0.33, 1.22, 0.44], 0.016)
    k.cyl('vc', 0.026, 0.026, 0.12, [sx * 0.38, 1.22, 0.43], '#111', [0, 0, Math.PI / 2], 8)
  }
  // tail lamp + plate
  k.box('vc', [0.12, 0.07, 0.06], [0, 0.73, -0.99], '#151515')
  k.box('glow', [0.1, 0.05, 0.02], [0, 0.73, -1.02], TAIL)
  k.box('vc', [0.22, 0.12, 0.012], [0, 0.6, -1.0], '#f2f0e8', [-0.1, 0, 0])
  // centre stand
  k.rod('vcMetal', [0.1, 0.28, -0.12], [0.12, 0.02, -0.2], 0.014, '#1d1d1e')
  k.rod('vcMetal', [-0.1, 0.28, -0.12], [-0.12, 0.02, -0.2], 0.014, '#1d1d1e')
  if (o.rider) riderFigure(k, 'bike')
  const wheel = wheelParts(r, 0.11, 'spoke', 'chrome')
  return {
    parts: k.build(),
    wheel,
    wheels: [{ pos: [0, r, zf], scale: [0.85, 1, 1] }, { pos: [0, r, zr], scale: [1.1, 1, 1] }],
    wheelR: r,
    plates: [{ pos: [0, 0.6, -1.008], rot: [-0.1, Math.PI, 0], w: 0.2 }],
    length: 2.2,
  }
}

/* ------------------------------------------------------------------ */
/* Traffic: auto-rickshaw, city bus                                    */
/* ------------------------------------------------------------------ */

/** Bengaluru auto: same look as Props.tsx AutoRickshaw, authored in its +x frame and turned to face +z. */
export function autoModel(o: { driver?: boolean } = {}): Model {
  const k = new Kit()
  k.push([0, 0, 0], [0, -Math.PI / 2, 0])
  const rb = (w: number, h: number, d: number, rad: number) => new RoundedBoxGeometry(w, h, d, 2, rad)
  k.add('vcGloss', rb(2.5, 0.55, 1.32, 0.12), [-0.1, 0.68, 0], undefined, undefined, '#2f8f4e')
  k.add('vcGloss', rb(1.1, 0.75, 1.36, 0.12), [-0.75, 1.1, 0], undefined, undefined, '#287a43')
  k.box('vc', [0.55, 0.12, 1.15], [-0.75, 1.5, 0], '#3a2b2b')
  k.add('vcGloss', rb(0.6, 1.05, 0.95, 0.16), [1.05, 1.0, 0], undefined, undefined, '#f5c518')
  k.sphere('glow', 0.09, [1.38, 1.05, 0], HEAD, undefined, 10)
  k.box('glow', [0.04, 0.06, 0.1], [-1.36, 0.75, 0.5], TAIL)
  k.box('glow', [0.04, 0.06, 0.1], [-1.36, 0.75, -0.5], TAIL)
  k.box('glassClear', [0.04, 0.72, 1.0], [0.92, 1.85, 0], undefined, [0, 0, -0.12])
  for (const [px, pz] of [[0.82, 0.6], [0.82, -0.6], [-1.25, 0.62], [-1.25, -0.62]]) k.cyl('vc', 0.035, 0.035, 1.1, [px, 1.62, pz], '#1b1820', undefined, 6)
  k.add('vcGloss', rb(2.3, 0.2, 1.46, 0.09), [-0.2, 2.2, 0], undefined, undefined, '#f5c518')
  k.box('vc', [0.06, 0.95, 1.36], [-1.3, 1.7, 0], '#1b1820')
  // handlebar, driver's bench
  k.rod('vcMetal', [0.62, 1.32, 0.3], [0.62, 1.32, -0.3], 0.02, '#202020')
  k.box('vc', [0.42, 0.1, 0.5], [0.32, 1.0, 0], '#2b2420')
  k.pop()
  if (o.driver ?? true) riderFigure(k, 'auto')
  const wheel = wheelParts(0.32, 0.2, 'steel', 'alloy')
  return {
    parts: k.build(),
    wheel,
    wheels: [{ pos: [0, 0.32, 1.08] }, { pos: [0.7, 0.32, -0.8] }, { pos: [-0.7, 0.32, -0.8] }],
    wheelR: 0.32,
    plates: [{ pos: [0, 0.6, -1.39], rot: [0, Math.PI, 0], w: 0.3 }],
    length: 2.8,
  }
}

/** Green-and-cream city bus (fictional city livery). Door on the left (+x) since India drives on the left. */
export function busModel(): Model {
  const k = new Kit()
  const L = 10.4
  const W = 2.5
  const r = 0.5
  const zf = 3.0
  const zr = -2.7
  const top: P2[] = [[5.15, 0.36], [5.2, 0.6], [5.22, 1.25], [5.18, 2.75], [5.05, 3.04], [4.7, 3.12], [-4.9, 3.12], [-5.15, 3.0], [-5.2, 2.6], [-5.2, 0.6], [-5.15, 0.36]]
  const arches = [{ z: zf, y: r, r: 0.62 }, { z: zr, y: r, r: 0.62 }]
  const CREAM = '#efe6cf'
  const GREEN = '#2e7a48'
  k.add('vcGloss', extrudeSide(profileWithArches(top, 0.36, arches), W, { bevel: 0.14, seg: 3 }), undefined, undefined, undefined, CREAM)
  const low: P2[] = [[5.17, 0.355], [5.225, 0.6], [5.235, 1.22], [-5.215, 1.22], [-5.215, 0.6], [-5.16, 0.355]]
  k.add('vcGloss', extrudeSide(profileWithArches(low, 0.355, arches.map((a) => ({ ...a, r: a.r - 0.01 }))), W + 0.02, { bevel: 0.14, seg: 3 }), undefined, undefined, undefined, GREEN)
  k.box('vcGloss', [W + 0.03, 0.1, L - 0.2], [0, 1.3, 0], '#d9932e') // orange waist stripe
  k.box('vc', [W - 0.3, 0.06, L - 0.6], [0, 3.15, 0], '#cfcfc6')
  // side windows with cream pillars
  for (const sx of [-1, 1]) {
    k.box('glass', [0.02, 1.05, 8.6], [sx * (W / 2 + 0.005), 2.0, -0.55])
    for (let i = 0; i <= 8; i++) k.box('vcGloss', [0.03, 1.05, 0.1], [sx * (W / 2 + 0.012), 2.0, -4.85 + i * 1.08], CREAM)
    k.box('vc', [0.02, 0.05, 8.6], [sx * (W / 2 + 0.014), 1.48, -0.55], '#2a2a2a')
    // mirror stalks
    k.rod('vc', [sx * 1.15, 2.6, 5.1], [sx * 1.45, 2.4, 5.35], 0.025, '#151515')
    k.box('vc', [0.08, 0.35, 0.18], [sx * 1.47, 2.2, 5.36], '#151515')
  }
  // doors on the left (+x): front and middle
  for (const z of [4.1, -0.9]) {
    k.box('glass', [0.03, 2.2, 0.95], [W / 2 + 0.01, 1.55, z])
    k.box('vc', [0.035, 0.05, 0.95], [W / 2 + 0.012, 1.55, z], '#2a2a2a')
    k.box('vc', [0.035, 2.2, 0.03], [W / 2 + 0.012, 1.55, z], '#2a2a2a')
  }
  // windscreen, destination boards (amber LED text), lamps, bumpers
  k.box('glass', [2.2, 1.4, 0.03], [0, 2.05, 5.21], undefined, [-0.04, 0, 0])
  k.box('vc', [2.0, 0.34, 0.05], [0, 2.9, 5.17], '#0b0b0b')
  k.box('vc', [1.8, 0.3, 0.05], [0.62, 2.9, -5.18], '#0b0b0b')
  k.box('vc', [0.05, 0.28, 1.6], [W / 2 + 0.02, 2.82, 3.6], '#0b0b0b')
  k.add('busBoard', uvRows(new THREE.PlaneGeometry(1.9, 0.28), 0.5, 1), [0, 2.9, 5.2])
  k.add('busBoard', uvRows(new THREE.PlaneGeometry(1.52, 0.24), 0.5, 1), [W / 2 + 0.05, 2.82, 3.6], [0, Math.PI / 2, 0])
  k.add('busBoard', uvRows(new THREE.PlaneGeometry(1.7, 0.26), 0, 0.5), [0.62, 2.9, -5.21], [0, Math.PI, 0])
  // the driver's cockpit (seen through the windscreen and from the cockpit camera)
  k.box('vc', [W - 0.2, 0.5, 0.6], [0, 1.25, 4.85], '#1d1f22')
  k.add('vc', new THREE.TorusGeometry(0.24, 0.025, 6, 20), [-0.72, 1.62, 4.6], [-1.0, 0, 0], undefined, '#0d0d0e')
  for (const sx of [-1, 1]) {
    k.cyl('glow', 0.11, 0.11, 0.04, [sx * 0.92, 0.82, 5.21], HEAD, [Math.PI / 2, 0, 0], 12)
    k.cyl('glow', 0.07, 0.07, 0.04, [sx * 0.65, 0.82, 5.21], '#ffe3a6', [Math.PI / 2, 0, 0], 10)
    k.box('glow', [0.14, 0.08, 0.03], [sx * 1.05, 1.02, 5.2], AMBER)
    k.box('glow', [0.18, 0.3, 0.03], [sx * 1.0, 0.9, -5.22], TAIL)
  }
  k.box('vc', [W, 0.24, 0.12], [0, 0.5, 5.25], '#1a1a1a')
  k.box('vc', [W, 0.24, 0.12], [0, 0.5, -5.25], '#1a1a1a')
  k.box('vc', [0.5, 0.12, 0.02], [0, 0.66, 5.32], '#f2c230')
  k.box('vc', [0.5, 0.12, 0.02], [0, 0.66, -5.32], '#f2c230')
  // rear engine grille
  for (let i = 0; i < 5; i++) k.box('vc', [1.6, 0.03, 0.03], [0, 1.6 + i * 0.12, -5.22], '#2a3a2e')
  const wheel = wheelParts(r, 0.32, 'steel', 'alloy')
  const x = W / 2 - 0.2
  return {
    parts: k.build(),
    wheel,
    wheels: [{ pos: [x, r, zf] }, { pos: [-x, r, zf] }, { pos: [x, r, zr] }, { pos: [-x, r, zr] }],
    wheelR: r,
    plates: [],
    length: L,
  }
}

/* ------------------------------------------------------------------ */
/* Printed textures: bus destination boards, truck art                 */
/* ------------------------------------------------------------------ */

/** Amber LED destination text on black. Top half: route + destination (front, side). Bottom half: route (rear). */
function busBoardTex() {
  return tex('busBoard', () => {
    const t = canvasTex(512, 128, (c) => {
      c.fillStyle = '#050505'
      c.fillRect(0, 0, 512, 128)
      c.fillStyle = '#ffb13b'
      c.textBaseline = 'middle'
      c.textAlign = 'center'
      c.font = 'bold 40px "JetBrains Mono", monospace'
      c.fillText('201  KORAMANGALA', 256, 33)
      c.font = 'bold 46px "JetBrains Mono", monospace'
      c.fillText('201', 256, 96)
      // LED dot grid
      c.fillStyle = 'rgba(0,0,0,0.55)'
      for (let x = 0; x < 512; x += 4) c.fillRect(x, 0, 1, 128)
      for (let y = 0; y < 128; y += 4) c.fillRect(0, y, 512, 1)
    }, 41)
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
    return t
  })
}

/** Hand-painted truck body side: bands of triangles, flower panels, dots. */
function truckSideTex() {
  return tex('truckSide', () =>
    canvasTex(512, 192, (c, r) => {
      const W = 512
      const H = 192
      c.fillStyle = '#1f5fb0'
      c.fillRect(0, 0, W, H)
      // top band: red with yellow sawtooth
      c.fillStyle = '#c4161c'
      c.fillRect(0, 0, W, 30)
      c.fillStyle = '#ffcf26'
      for (let x = 0; x < W; x += 16) {
        c.beginPath()
        c.moveTo(x, 30)
        c.lineTo(x + 8, 14)
        c.lineTo(x + 16, 30)
        c.fill()
      }
      // panels
      const cols = ['#11865a', '#f08a1c', '#1f5fb0', '#b3176e']
      const n = 6
      const pw = W / n
      for (let i = 0; i < n; i++) {
        const x = i * pw
        c.fillStyle = cols[i % cols.length]
        c.fillRect(x + 4, 36, pw - 8, 112)
        c.strokeStyle = '#fff4d6'
        c.lineWidth = 3
        c.strokeRect(x + 9, 41, pw - 18, 102)
        // a flower: petals round a centre
        const cx = x + pw / 2
        const cy = 92
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + r() * 0.1
          c.fillStyle = k % 2 ? '#ffe066' : '#ffffff'
          c.beginPath()
          c.ellipse(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15, 11, 6, a, 0, Math.PI * 2)
          c.fill()
        }
        c.fillStyle = '#c4161c'
        c.beginPath()
        c.arc(cx, cy, 8, 0, Math.PI * 2)
        c.fill()
        // corner leaves
        c.fillStyle = 'rgba(255,255,255,0.75)'
        for (const [lx, ly] of [[x + 18, 52], [x + pw - 18, 52], [x + 18, 132], [x + pw - 18, 132]]) {
          c.beginPath()
          c.ellipse(lx, ly, 6, 3, Math.PI / 4, 0, Math.PI * 2)
          c.fill()
        }
      }
      // bottom band: dark green with white dots
      c.fillStyle = '#0f3d2a'
      c.fillRect(0, 152, W, 40)
      c.fillStyle = '#ffffff'
      for (let x = 8; x < W; x += 16) {
        c.beginPath()
        c.arc(x, 166, 3.2, 0, Math.PI * 2)
        c.fill()
      }
      c.fillStyle = '#ffcf26'
      c.fillRect(0, 178, W, 6)
      // weathering
      c.globalAlpha = 0.08
      for (let i = 0; i < 900; i++) {
        c.fillStyle = r() < 0.5 ? '#000' : '#fff'
        c.fillRect(r() * W, r() * H, 2, 2)
      }
      c.globalAlpha = 1
    }, 43),
  )
}

/** The tailboard: HORN OK PLEASE, of course. */
function truckBackTex() {
  return tex('truckBack', () =>
    canvasTex(256, 256, (c, r) => {
      c.fillStyle = '#ffcf26'
      c.fillRect(0, 0, 256, 256)
      // border of red triangles
      c.fillStyle = '#c4161c'
      for (let x = 0; x < 256; x += 16) {
        c.beginPath()
        c.moveTo(x, 0)
        c.lineTo(x + 8, 12)
        c.lineTo(x + 16, 0)
        c.fill()
        c.beginPath()
        c.moveTo(x, 256)
        c.lineTo(x + 8, 244)
        c.lineTo(x + 16, 256)
        c.fill()
      }
      // lotus at the top
      c.fillStyle = '#e0457b'
      for (let k = -2; k <= 2; k++) {
        c.beginPath()
        c.ellipse(128 + k * 13, 46 + Math.abs(k) * 4, 8, 20, k * 0.35, 0, Math.PI * 2)
        c.fill()
      }
      c.fillStyle = '#11865a'
      c.fillRect(88, 66, 80, 5)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillStyle = '#1b1530'
      c.font = '900 46px "Fraunces", Georgia, serif'
      c.fillText('HORN', 128, 104)
      c.fillStyle = '#c4161c'
      c.font = '900 40px "Fraunces", Georgia, serif'
      c.fillText('OK', 128, 146)
      c.fillStyle = '#1b1530'
      c.font = '900 40px "Fraunces", Georgia, serif'
      c.fillText('PLEASE', 128, 186)
      c.fillStyle = '#1f5fb0'
      c.font = 'bold 15px "Inter", sans-serif'
      c.fillText('USE DIPPER AT NIGHT', 128, 222)
      c.globalAlpha = 0.07
      for (let i = 0; i < 600; i++) {
        c.fillStyle = r() < 0.5 ? '#000' : '#fff'
        c.fillRect(r() * 256, r() * 256, 2, 2)
      }
      c.globalAlpha = 1
    }, 47),
  )
}

/* ------------------------------------------------------------------ */
/* Goods truck                                                         */
/* ------------------------------------------------------------------ */

/**
 * A classic Indian goods truck: blunt cab with a painted crown over the roof, high hand-painted body sides,
 * HORN OK PLEASE on the tailboard, twin rear wheels, mudflaps, tassels. Right-hand drive (driver at x < 0).
 * Cab paint defaults to the instance-tinted traffic paint.
 */
export function truckModel(o: { paint?: string; load?: boolean } = {}): Model {
  const k = new Kit()
  const paint = o.paint ?? 'paintInst'
  const r = 0.5
  const zf = 2.6
  const zr = -1.85
  const CHASSIS = '#17181a'
  const RED = '#c4161c'
  const YEL = '#ffcf26'
  // --- chassis rails, cross members, fuel tank, battery box, spare wheel
  for (const sx of [-1, 1]) k.box('vc', [0.14, 0.24, 7.1], [sx * 0.46, 0.78, -0.15], CHASSIS)
  for (const z of [3.2, 1.6, -0.2, -2.0, -3.4]) k.box('vc', [0.92, 0.14, 0.12], [0, 0.78, z], CHASSIS)
  k.add('vcMetal', new RoundedBoxGeometry(0.42, 0.46, 1.0, 2, 0.08), [0.86, 0.82, 1.0], undefined, undefined, '#a8adb2')
  k.box('vc', [0.36, 0.3, 0.5], [-0.88, 0.82, 1.0], '#202226')
  k.cyl('vc', 0.42, 0.42, 0.24, [0, 0.62, -3.0], '#161616', [0, 0, Math.PI / 2], 14)
  // side under-run guards (yellow/black)
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 5; i++) k.box('vcGloss', [0.03, 0.1, 0.42], [sx * 1.12, 0.72, 1.45 - i * 0.48 - 0.24], i % 2 ? '#141414' : YEL)
  }
  // --- cab (blunt nose, raked windscreen), painted
  const cab: P2[] = [[3.78, 0.95], [3.8, 1.6], [3.66, 1.82], [3.44, 2.72], [3.3, 2.86], [2.02, 2.9], [1.96, 2.7], [1.95, 0.95]]
  k.add(paint, extrudeSide(cab, 2.2, { bevel: 0.08, seg: 2, crease: 0.55 }))
  // front: grille with slats, round twin headlamps, indicators, bumper with hazard stripes
  k.box('vc', [1.3, 0.5, 0.06], [0, 1.32, 3.8], '#0c0c0d')
  for (let i = 0; i < 5; i++) k.box('chrome', [1.26, 0.03, 0.03], [0, 1.14 + i * 0.09, 3.83])
  for (const sx of [-1, 1]) {
    for (const x of [0.8, 0.98]) {
      k.cyl('chrome', 0.1, 0.1, 0.05, [sx * x, 1.33, 3.79], undefined, [Math.PI / 2, 0, 0], 14)
      k.cyl('glow', 0.08, 0.08, 0.02, [sx * x, 1.33, 3.82], HEAD, [Math.PI / 2, 0, 0], 14)
    }
    k.box('glow', [0.14, 0.07, 0.03], [sx * 0.88, 1.55, 3.79], AMBER)
    // mirror arms and long mirrors
    k.rod('vcMetal', [sx * 1.08, 2.5, 3.3], [sx * 1.42, 2.55, 3.45], 0.025, '#202020')
    k.rod('vcMetal', [sx * 1.08, 1.95, 3.3], [sx * 1.42, 2.05, 3.45], 0.025, '#202020')
    k.box('vc', [0.08, 0.55, 0.2], [sx * 1.44, 2.28, 3.46], '#151515')
    k.box('glass', [0.01, 0.5, 0.16], [sx * 1.44, 2.28, 3.35])
    // door: window, shut lines, handle, step
    k.box('glass', [0.02, 0.62, 0.9], [sx * 1.105, 2.3, 2.78])
    k.box('vc', [0.01, 1.75, 0.01], [sx * 1.103, 1.85, 3.3], '#101010')
    k.box('vc', [0.01, 1.75, 0.01], [sx * 1.103, 1.85, 2.15], '#101010')
    k.box('chrome', [0.03, 0.04, 0.16], [sx * 1.115, 1.78, 2.4])
    k.box('vcMetal', [0.3, 0.05, 0.42], [sx * 1.05, 0.95, 2.75], '#3a3c40')
    // front mudguards over the steer wheels
    k.add('vc', new THREE.CylinderGeometry(r + 0.08, r + 0.08, 0.34, 14, 1, true, Math.PI * 0.05, Math.PI * 0.9), [sx * 0.98, r, zf], [0, 0, Math.PI / 2], undefined, '#141414')
  }
  // windscreen (two panes, centre pillar) + sun visor
  for (const sx of [-1, 1]) k.box('glass', [0.98, 0.82, 0.03], [sx * 0.52, 2.27, 3.56], undefined, [-0.24, 0, 0])
  k.box(paint, [0.07, 0.86, 0.06], [0, 2.27, 3.57], undefined, [-0.24, 0, 0])
  k.box('vcGloss', [2.24, 0.12, 0.34], [0, 2.86, 3.42], '#1d1d1f')
  k.box('vcGloss', [2.36, 0.3, 0.3], [0, 0.86, 3.88], RED)
  for (let i = 0; i < 10; i++) k.box('vcGloss', [0.1, 0.3, 0.02], [-1.08 + i * 0.24, 0.86, 4.04], i % 2 ? '#141414' : YEL, [0, 0, 0.6])
  k.box('vc', [0.5, 0.12, 0.02], [0, 1.0, 4.04], '#f4f4f0') // plate
  // cab interior (for the cockpit camera): dash + big steering wheel on the right
  k.box('vc', [2.0, 0.36, 0.4], [0, 1.85, 3.35], '#1a1b1e')
  k.add('vc', new THREE.TorusGeometry(0.22, 0.025, 6, 18), [-0.55, 2.02, 3.12], [-0.9, 0, 0], undefined, '#0d0d0e')
  // the crown: a painted box riding over the cab roof, part of the load body
  k.box('vcGloss', [2.36, 0.62, 1.55], [0, 3.22, 2.62], YEL)
  k.add('truckSide', new THREE.PlaneGeometry(2.3, 0.56), [0, 3.22, 3.405])
  k.box('vcGloss', [2.4, 0.06, 1.6], [0, 3.55, 2.62], RED)
  // tassels hanging off the crown and bumper
  const TAS = ['#c4161c', '#ffcf26', '#11865a', '#1f5fb0', '#f08a1c', '#b3176e']
  for (let i = 0; i < 12; i++) k.box('vcSoft', [0.05, 0.22, 0.02], [-1.1 + i * 0.2, 2.86, 3.42], TAS[i % TAS.length], [0, 0, (i % 3) * 0.08 - 0.08])
  // --- load body: floor, high painted sides, headboard, tailboard
  const z0 = -3.8
  const z1 = 1.82
  const bl = z1 - z0
  const bz = (z0 + z1) / 2
  k.box('vc', [2.42, 0.16, bl], [0, 1.18, bz], '#3b2a1e')
  for (const sx of [-1, 1]) {
    k.box('vcGloss', [0.08, 1.95, bl], [sx * 1.17, 2.2, bz], '#20406f')
    k.add('truckSide', new THREE.PlaneGeometry(bl - 0.1, 1.84), [sx * 1.215, 2.22, bz], [0, sx * Math.PI / 2, 0])
    // top rail and posts
    k.box('vcGloss', [0.12, 0.08, bl + 0.04], [sx * 1.18, 3.2, bz], RED)
    for (let i = 0; i <= 4; i++) k.box('vcGloss', [0.03, 1.95, 0.06], [sx * 1.225, 2.2, z0 + 0.06 + (i * (bl - 0.12)) / 4], YEL)
  }
  k.box('vcGloss', [2.42, 1.95, 0.08], [0, 2.2, z1 - 0.04], '#20406f')
  // tailboard with HORN OK PLEASE, hinges, lamps and a reflective checker strip
  k.box('vcGloss', [2.42, 1.95, 0.08], [0, 2.2, z0 + 0.04], '#20406f')
  k.add('truckBack', new THREE.PlaneGeometry(1.9, 1.62), [0, 2.24, z0 - 0.005], [0, Math.PI, 0])
  for (const sx of [-1, 1]) {
    k.box('vcGloss', [0.24, 1.95, 0.02], [sx * 1.08, 2.2, z0 - 0.006], RED)
    k.box('glow', [0.16, 0.1, 0.03], [sx * 0.95, 0.92, z0 - 0.03], TAIL)
    k.box('glow', [0.1, 0.08, 0.03], [sx * 0.72, 0.92, z0 - 0.03], AMBER)
    // mudflaps behind the rear wheels
    k.box('vc', [0.5, 0.55, 0.02], [sx * 0.85, 0.42, zr - 0.72], '#121212')
    k.box('vcGloss', [0.4, 0.05, 0.022], [sx * 0.85, 0.55, zr - 0.72], '#d9d9d9')
    // rear mudguards
    k.box('vc', [0.62, 0.05, 1.2], [sx * 0.85, 1.06, zr], '#141414')
  }
  for (let i = 0; i < 12; i++) k.box('vcGloss', [0.18, 0.1, 0.02], [-0.99 + i * 0.18, 0.78, z0 - 0.03], i % 2 ? '#e8e8e8' : RED)
  k.box('vc', [2.3, 0.12, 0.14], [0, 0.72, z0 + 0.05], CHASSIS)
  k.box('vc', [0.5, 0.12, 0.02], [0, 1.28, z0 - 0.01], '#f2c230') // plate (yellow: commercial)
  if (o.load ?? true) {
    // a load of sacks and crates peeking over the sides
    const SACK = ['#d8c8a4', '#cdb98d', '#e2d4b4']
    for (let i = 0; i < 8; i++) {
      const x = ((i % 2) - 0.5) * 1.1
      const z = z0 + 0.9 + Math.floor(i / 2) * 1.2
      k.sphere('vcSoft', 0.5, [x, 1.65 + (i % 3) * 0.05, z], SACK[i % 3], [1.05, 0.6, 1.25], 10)
    }
    k.box('vc', [0.9, 0.7, 0.9], [0.35, 2.35, z0 + 1.6], '#a07446', [0, 0.2, 0])
    k.box('vc', [0.8, 0.6, 0.8], [-0.4, 2.3, z0 + 3.4], '#b2834f', [0, -0.15, 0])
  }
  const wheel = wheelParts(r, 0.28, 'steel', 'vcGloss')
  return {
    parts: k.build(),
    wheel,
    wheels: [
      { pos: [0.98, r, zf] },
      { pos: [-0.98, r, zf] },
      { pos: [0.98, r, zr] },
      { pos: [-0.98, r, zr] },
      { pos: [0.69, r, zr] },
      { pos: [-0.69, r, zr] },
    ],
    wheelR: r,
    plates: [
      { pos: [0, 1.0, 4.052], rot: [0, 0, 0], w: 0.46 },
      { pos: [0, 1.28, z0 - 0.025], rot: [0, Math.PI, 0], w: 0.46 },
    ],
    length: 7.6,
  }
}

/* ------------------------------------------------------------------ */
/* Riders and drivers (traffic draws them as separate instances)       */
/* ------------------------------------------------------------------ */

export type RiderKind = 'scooter' | 'bike' | 'auto' | 'car'

/** Add a seated rider / driver for a vehicle type into a Kit (vehicle-local; 'car' is at the origin, scale 0.8). */
function riderFigure(k: Kit, kind: RiderKind) {
  if (kind === 'scooter') seatedFigure(k, { hip: [0, 0.9, -0.36], grip: [0.37, 1.08, 0.42], foot: [0.12, 0.34, 0.18], shirtKey: 'shirt', helmet: 'inst', lean: 0.18 })
  else if (kind === 'bike') seatedFigure(k, { hip: [0, 1.02, -0.24], grip: [0.38, 1.22, 0.43], foot: [0.22, 0.42, 0.24], shirtKey: 'shirt', helmet: 'inst', lean: 0.32 })
  else if (kind === 'auto')
    seatedFigure(k, { hip: [0, 1.12, 0.3], grip: [0.3, 1.32, 0.62], foot: [0.12, 0.98, 0.75], shirtKey: 'vc', shirtColor: '#b39a63', pants: '#4a4234', lean: 0.1 })
  else {
    k.push([0, 0, 0], [0, 0, 0], [0.8, 0.8, 0.8])
    seatedFigure(k, { hip: [0, 0, 0], grip: [0.18, 0.5, 0.72], foot: [0.12, -0.45, 1.05], shirtKey: 'shirt', lean: -0.15 })
    k.pop()
  }
}

const riderCache: Partial<Record<RiderKind, Parts>> = {}
/** Seated people for traffic, built once: shirts ('shirt') and helmets ('helmet') take per-instance tints. */
export function riderParts(kind: RiderKind): Parts {
  let p = riderCache[kind]
  if (!p) {
    const k = new Kit()
    riderFigure(k, kind)
    p = riderCache[kind] = k.build()
  }
  return p
}

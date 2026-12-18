/**
 * Procedural founder body + outfits. Builds a list of parts (geometry in joint-local space + material key)
 * per (origin, tier); the result is cached so every instance shares the same geometry.
 *
 * Units: 1 unit ~ 0.85 m. Model stands ~2.05 tall, origin at the feet, facing +z. The character's LEFT is +x.
 */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { OriginId } from '../../game/types'
import type { Tier } from '../../game/life'
import { dome, loft, merge, mirrorX, ring, RingTable, smoothRings, surfacePatch, tube, xf, type Ring } from './geometry'

/* ------------------------------------------------------------------ skeleton */

export const J = {
  hips: 0,
  spine: 1,
  chest: 2,
  neck: 3,
  head: 4,
  clavL: 5,
  armL: 6,
  foreL: 7,
  handL: 8,
  clavR: 9,
  armR: 10,
  foreR: 11,
  handR: 12,
  thighL: 13,
  shinL: 14,
  footL: 15,
  thighR: 16,
  shinR: 17,
  footR: 18,
} as const
export const NJ = 19
export const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 0, 16, 17]
export const OFFSET: [number, number, number][] = [
  [0, 1.04, 0], // hips (animated)
  [0, 0.1, 0], // spine
  [0, 0.24, 0], // chest
  [0, 0.33, -0.005], // neck
  [0, 0.085, 0.012], // head
  [0.02, 0.248, -0.01], // clavL
  [0.172, 0, 0], // armL (shoulder)
  [0, -0.36, 0], // foreL (elbow)
  [0, -0.285, 0], // handL (wrist)
  [-0.02, 0.248, -0.01],
  [-0.172, 0, 0],
  [0, -0.36, 0],
  [0, -0.285, 0],
  [0.092, -0.03, 0], // thighL (hip)
  [0, -0.46, 0], // shinL (knee)
  [0, -0.46, 0], // footL (ankle)
  [-0.092, -0.03, 0],
  [0, -0.46, 0],
  [0, -0.46, 0],
]
export const LEG = { thigh: 0.46, shin: 0.46, ankle: 0.09, hipDrop: 0.03 }
/** joint offsets in hips space */
const SPINE_Y = 0.1
const CHEST_Y = 0.34
const NECK: [number, number, number] = [0, 0.67, -0.005]
const HEAD_IN_NECK: [number, number, number] = [0, 0.085, 0.012]

/* ------------------------------------------------------------------ outfits */

type Top = 'hoodie' | 'tee' | 'shirt' | 'blazer' | 'suit'
type Pants = 'track' | 'jeans' | 'chinos' | 'trousers'
type Shoes = 'slippers' | 'sneakers' | 'leather' | 'smart' | 'oxford'
type Bag = 'backpackOld' | 'backpack' | 'messenger' | null

interface OutfitSpec {
  top: Top
  topColor: string
  inner?: string // tee under blazer / shirt under suit
  pants: Pants
  pantsColor: string
  shoes: Shoes
  shoeColor: string
  soleColor: string
  bag: Bag
  bagColor: string
  accent: string
  wrist: null | 'smartwatch' | 'watch'
  cap: boolean
  headphones: boolean
  belt: string | null
}

export function outfitFor(origin: OriginId, tier: Tier): OutfitSpec {
  const student = origin === 'student'
  switch (tier) {
    case 0:
      return {
        top: 'hoodie',
        topColor: student ? '#7b7873' : '#5d636b',
        pants: 'track',
        pantsColor: '#2c2f36',
        shoes: 'slippers',
        shoeColor: '#2f5d9e',
        soleColor: '#d9d6cf',
        bag: 'backpackOld',
        bagColor: student ? '#5b3b36' : '#3a3d42',
        accent: student ? '#b98a3c' : '#4f8f88',
        wrist: null,
        cap: student,
        headphones: !student,
        belt: null,
      }
    case 1:
      return {
        top: 'tee',
        topColor: student ? '#b8873a' : '#2c3d5a',
        pants: 'jeans',
        pantsColor: '#41597e',
        shoes: 'sneakers',
        shoeColor: '#e6e3dc',
        soleColor: '#f1efe9',
        bag: 'backpack',
        bagColor: student ? '#26384f' : '#2a2c31',
        accent: student ? '#d0583f' : '#3cae9f',
        wrist: null,
        cap: student,
        headphones: !student,
        belt: null,
      }
    case 2:
      return {
        top: 'shirt',
        topColor: student ? '#a9c0d8' : '#e9eaee',
        pants: 'chinos',
        pantsColor: student ? '#a08a66' : '#2f3a4f',
        shoes: 'leather',
        shoeColor: '#5a3420',
        soleColor: '#2a1a12',
        bag: 'messenger',
        bagColor: '#6b4a30',
        accent: '#c9a46a',
        wrist: null,
        cap: false,
        headphones: !student,
        belt: '#4a2c1a',
      }
    case 3:
      return {
        top: 'blazer',
        topColor: student ? '#22304a' : '#2b2d33',
        inner: student ? '#f1f0ec' : '#1c1c1f',
        pants: 'jeans',
        pantsColor: '#1f2737',
        shoes: 'smart',
        shoeColor: '#f2f1ee',
        soleColor: '#ffffff',
        bag: null,
        bagColor: '#000000',
        accent: '#9aa4b4',
        wrist: 'smartwatch',
        cap: false,
        headphones: false,
        belt: '#1a1a1a',
      }
    default:
      return {
        top: 'suit',
        topColor: student ? '#1d2436' : '#2c2f35',
        inner: '#f5f5f3',
        pants: 'trousers',
        pantsColor: student ? '#1d2436' : '#2c2f35',
        shoes: 'oxford',
        shoeColor: '#141212',
        soleColor: '#0c0a0a',
        bag: null,
        bagColor: '#000000',
        accent: '#d8d8d8',
        wrist: 'watch',
        cap: false,
        headphones: false,
        belt: '#111111',
      }
  }
}

/* ------------------------------------------------------------------ materials */

export type TexKind = 'fleece' | 'weave' | 'denim' | 'rib' | 'none' | 'skin' | 'hair'
export interface MatDef {
  color: string
  rough: number
  metal?: number
  tex?: TexKind
  bump?: number
  /** per-instance material (skin/face/stubble/bags/tip) */
  inst?: 'skin' | 'face' | 'stubble' | 'bags' | 'tip'
  emissive?: string
  emissiveMap?: 'phone0' | 'phone' | 'laptop' | 'watch'
  transparent?: boolean
  opacity?: number
  side?: 'double'
}

export interface Part {
  joint: number
  geom: THREE.BufferGeometry
  mat: string
  shadow?: boolean
  /** dynamic handles: 'fp' hidden in first person, 'hair' (morph), 'lidL'/'lidR', 'bags', 'stubble', props... */
  tag?: string
}

export interface Template {
  parts: Part[]
  mats: Record<string, MatDef>
  /** resting messiness / stubble for this outfit (0..1) */
  messBase: number
  stubbleBase: number
}

/* ------------------------------------------------------------------ anatomy */

const N_TORSO = 2.4

// torso, hips space (y up, a = front)
const TORSO: Ring[] = [
  ring(-0.15, 0.07, 0.045, 0.055, 0),
  ring(-0.12, 0.13, 0.075, 0.09, 0),
  ring(-0.07, 0.163, 0.088, 0.112, -0.005),
  ring(0.0, 0.168, 0.094, 0.108, 0),
  ring(0.08, 0.158, 0.094, 0.094, 0),
  ring(0.17, 0.147, 0.094, 0.084, 0.005),
  ring(0.27, 0.152, 0.1, 0.085, 0.005),
  ring(0.37, 0.163, 0.11, 0.09, 0.005),
  ring(0.46, 0.174, 0.117, 0.098, 0),
  ring(0.54, 0.186, 0.11, 0.104, -0.005),
  ring(0.595, 0.198, 0.092, 0.096, -0.01),
  ring(0.628, 0.165, 0.078, 0.085, -0.012),
  ring(0.652, 0.118, 0.066, 0.072, -0.011),
  ring(0.675, 0.082, 0.06, 0.064, -0.01),
  ring(0.69, 0.06, 0.05, 0.055, -0.01),
]

const UPPER_ARM: Ring[] = [
  ring(0.0, 0.05, 0.052, 0.052),
  ring(-0.05, 0.051, 0.053, 0.05),
  ring(-0.14, 0.045, 0.049, 0.045),
  ring(-0.26, 0.041, 0.043, 0.042),
  ring(-0.36, 0.038, 0.038, 0.04),
]
const FOREARM: Ring[] = [
  ring(0.02, 0.04, 0.042, 0.042),
  ring(-0.05, 0.043, 0.046, 0.044),
  ring(-0.16, 0.035, 0.038, 0.036),
  ring(-0.25, 0.022, 0.03, 0.029),
  ring(-0.285, 0.021, 0.028, 0.027),
]
const THIGH: Ring[] = [
  ring(0.02, 0.078, 0.07, 0.085, -0.01),
  ring(-0.06, 0.086, 0.086, 0.094, 0.0),
  ring(-0.2, 0.086, 0.09, 0.085, 0.005),
  ring(-0.33, 0.072, 0.074, 0.07),
  ring(-0.44, 0.06, 0.06, 0.058),
  ring(-0.49, 0.056, 0.056, 0.056),
]
const SHIN: Ring[] = [
  ring(0.04, 0.056, 0.058, 0.058),
  ring(-0.02, 0.058, 0.058, 0.062),
  ring(-0.11, 0.056, 0.05, 0.072, -0.004),
  ring(-0.21, 0.051, 0.045, 0.064, -0.005),
  ring(-0.33, 0.041, 0.04, 0.045),
  ring(-0.42, 0.034, 0.035, 0.035),
  ring(-0.47, 0.033, 0.035, 0.035),
]

const HS = 0.93 // head vertical scale (head ~ 1/7.5 of height)
const HEAD: Ring[] = [
  ring(-0.036, 0.02, 0.018, 0.02, 0.074),
  ring(-0.028, 0.048, 0.034, 0.03, 0.069),
  ring(-0.009, 0.07, 0.05, 0.053, 0.054),
  ring(0.015, 0.083, 0.068, 0.073, 0.034),
  ring(0.045, 0.088, 0.086, 0.09, 0.018),
  ring(0.085, 0.091, 0.098, 0.1, 0.01),
  ring(0.125, 0.093, 0.101, 0.108, 0.006),
  ring(0.165, 0.093, 0.097, 0.112, 0),
  ring(0.2, 0.087, 0.087, 0.11, -0.005),
  ring(0.225, 0.071, 0.07, 0.095, -0.01),
  ring(0.242, 0.045, 0.045, 0.066, -0.015),
  ring(0.25, 0.012, 0.012, 0.02, -0.018),
].map((r) => ({ ...r, s: r.s * HS }))
const HEAD_T = new RingTable(HEAD, 2.2)
export const EYE_S = 0.125 * HS
export const EYE_X = 0.0325
/** z of the eyeball centre in head space */
export const eyeCenterZ = () => HEAD_T.front(EYE_X, EYE_S) - 0.0105
/** mouth position in head space */
export const mouthPos = () => [0, 0.04, HEAD_T.front(0, 0.04) + 0.01] as const
/** eye height in the standing rest pose */
/** uniform scale of the head joint (slightly heroic head size) */
export const HEAD_K = 1.05
export const EYE_Y = OFFSET[0][1] + NECK[1] + HEAD_IN_NECK[1] + EYE_S * HEAD_K

/** rings between s0..s1 (interpolated ends) */
function clip(rings: Ring[], s0: number, s1: number): Ring[] {
  const t = new RingTable(rings)
  const out = [t.at(s0)]
  for (const r of t.rings) if (r.s > s0 + 1e-4 && r.s < s1 - 1e-4) out.push(r)
  out.push(t.at(s1))
  return out
}
const inflateRings = (rings: Ring[], d: number, dz = d): Ring[] => rings.map((r) => ({ ...r, rx: r.rx + d, a: r.a + dz, b: r.b + dz }))

/* ------------------------------------------------------------------ builder */

const templates = new Map<string, Template>()

export function getTemplate(origin: OriginId, tier: Tier): Template {
  const key = `${origin}-${tier}`
  let t = templates.get(key)
  if (!t) {
    t = buildTemplate(origin, tier)
    templates.set(key, t)
  }
  return t
}

function buildTemplate(origin: OriginId, tier: Tier): Template {
  const o = outfitFor(origin, tier)
  const parts: Part[] = []
  const mats: Record<string, MatDef> = {
    skin: { color: '#a8683a', rough: 0.55, tex: 'skin', inst: 'skin' },
    face: { color: '#b07447', rough: 0.52, tex: 'skin', inst: 'face' },
    lips: { color: '#7d4a3c', rough: 0.45 },
    eyeWhite: { color: '#e6ddd2', rough: 0.2 },
    iris: { color: '#21130b', rough: 0.15 },
    brow: { color: '#151110', rough: 0.8 },
    hair: { color: '#161210', rough: 0.55, tex: 'hair', bump: 0.6 },
    stubble: { color: '#1b1511', rough: 0.9, inst: 'stubble', transparent: true, opacity: 0.3 },
    bags: { color: '#3b2228', rough: 0.9, inst: 'bags', transparent: true, opacity: 0 },
    mouthLine: { color: '#3a1d17', rough: 0.9 },
  }
  const add = (joint: number, geom: THREE.BufferGeometry, mat: string, shadow = false, tag?: string) => parts.push({ joint, geom, mat, shadow, tag })
  const def = (key: string, m: MatDef) => {
    mats[key] = m
    return key
  }

  // ---------------------------------------------------- materials for this outfit
  const topTex: TexKind = o.top === 'hoodie' || o.top === 'tee' ? 'fleece' : 'weave'
  const TOP = def('top', { color: o.topColor, rough: o.top === 'hoodie' ? 0.95 : o.top === 'suit' ? 0.7 : 0.82, tex: topTex, bump: 0.4 })
  const INNER = o.inner ? def('inner', { color: o.inner, rough: 0.8, tex: 'weave' }) : TOP
  const PANTS = def('pants', {
    color: o.pantsColor,
    rough: o.pants === 'track' ? 0.75 : 0.88,
    tex: o.pants === 'jeans' ? 'denim' : o.pants === 'track' ? 'fleece' : 'weave',
    bump: 0.5,
  })
  const RIB = def('rib', { color: shade(o.topColor, 0.9), rough: 0.95, tex: 'rib', bump: 0.5 })
  const SHOE = def('shoe', {
    color: o.shoeColor,
    rough: o.shoes === 'oxford' ? 0.28 : o.shoes === 'leather' ? 0.4 : o.shoes === 'slippers' ? 0.6 : 0.65,
    tex: o.shoes === 'sneakers' || o.shoes === 'smart' ? 'weave' : 'none',
  })
  const SOLE = def('sole', { color: o.soleColor, rough: 0.7 })
  const ACC = def('accent', { color: o.accent, rough: 0.6 })
  const SOCK = def('sock', { color: o.shoes === 'oxford' || o.shoes === 'leather' ? '#1b1b1e' : '#e8e6e0', rough: 0.95, tex: 'rib' })
  const DARK = def('dark', { color: '#18191c', rough: 0.5 })
  const METAL = def('metal', { color: '#c9c9c9', rough: 0.25, metal: 1 })
  const BTN = def('button', { color: o.top === 'shirt' ? '#ecebe6' : '#151515', rough: 0.35 })

  /* ---------------------------------------------------- torso + garments */
  const segs: [number, number, number][] = [
    [J.hips, -0.15, 0.15],
    [J.spine, 0.07, 0.41],
    [J.chest, 0.33, 0.7],
  ]
  const jointY = [0, SPINE_Y, CHEST_Y]
  /** loft a garment over the torso between s0..s1 (hips space), split into the three trunk joints */
  const trunk = (s0: number, s1: number, inflate: number, mat: string, opts: { capTop?: boolean; capBottom?: boolean; shadow?: boolean; seg?: number } = {}) => {
    segs.forEach(([joint, a, b], k) => {
      const lo = Math.max(a, s0)
      const hi = Math.min(b, s1)
      if (hi - lo < 0.01) return
      const rs = smoothRings(clip(TORSO, lo, hi), 2)
      const g = loft(inflateRings(rs, inflate), {
        seg: opts.seg ?? 22,
        n: N_TORSO,
        capStart: opts.capBottom && lo === s0,
        capEnd: opts.capTop && hi === s1,
      })
      xf(g, 0, -jointY[k], 0)
      add(joint, g, mat, opts.shadow ?? true)
    })
  }
  const toLocal = (joint: number, g: THREE.BufferGeometry) => xf(g, 0, -(joint === J.hips ? 0 : joint === J.spine ? SPINE_Y : CHEST_Y), 0)

  const waist = 0.085
  const tucked = o.top === 'shirt'
  const jacket = o.top === 'blazer' || o.top === 'suit'
  // pelvis in trousers
  trunk(-0.15, waist + 0.03, 0.012, PANTS, { capBottom: true })
  // top garment
  let topInfl = 0.012
  let hem = -0.05
  if (o.top === 'hoodie') {
    topInfl = 0.03
    hem = -0.03
  } else if (o.top === 'tee') {
    topInfl = 0.014
    hem = -0.06
  } else if (tucked) {
    topInfl = 0.013
    hem = waist + 0.005
  } else if (jacket) {
    topInfl = 0.026
    hem = o.top === 'suit' ? -0.13 : -0.11
  }
  trunk(hem, 0.69, topInfl, TOP, { capBottom: false })
  // hem underside: a slightly smaller inner skirt so looking up the hem isn't hollow
  trunk(hem, hem + 0.06, topInfl - 0.006, jacket ? INNER : TOP, { shadow: false, seg: 18 })
  const topT = new RingTable(inflateRings(TORSO, topInfl), N_TORSO)

  if (o.top === 'hoodie') {
    // ribbed waistband
    trunk(hem, hem + 0.05, topInfl + 0.003, RIB, { shadow: false })
    // kangaroo pocket
    const pk = surfacePatch(topT, 0.1, 0.27, (s) => -0.13 + (s - 0.1) * 0.25, (s) => 0.13 - (s - 0.1) * 0.25, 0.004, { rows: 5, cols: 8, lift: (u) => 0.004 * Math.sin(u * Math.PI) })
    add(J.spine, toLocal(J.spine, pk), TOP)
    // pocket edge shadows (darker slits)
    for (const sx of [-1, 1]) {
      const sl = surfacePatch(topT, 0.12, 0.24, (s) => sx * (0.13 - (s - 0.1) * 0.25) - 0.006, (s) => sx * (0.13 - (s - 0.1) * 0.25) + 0.004, 0.0075, { rows: 4, cols: 1 })
      add(J.spine, toLocal(J.spine, sl), def('seam', { color: shade(o.topColor, 0.55), rough: 1 }))
    }
    // hood bunched behind the neck
    const hood = new THREE.TorusGeometry(0.085, 0.042, 8, 18, Math.PI * 1.25)
    xf(hood, 0, 0, 0, Math.PI / 2, 0, Math.PI * 0.125 + Math.PI)
    xf(hood, 0, 0.665 - CHEST_Y, -0.045, -0.35, 0, 0, 1.25, 1, 1.05)
    add(J.chest, hood, TOP, true, 'fp')
    // drawstrings with aglets
    for (const sx of [-1, 1]) {
      const zf = topT.front(sx * 0.035, 0.6)
      const ds = tube(
        [
          [sx * 0.03, 0.665, topT.front(sx * 0.03, 0.66) + 0.01],
          [sx * 0.034, 0.6, zf + 0.008],
          [sx * 0.037, 0.5, topT.front(sx * 0.037, 0.5) + 0.008],
        ],
        0.0035,
        8,
        5,
      )
      add(J.chest, toLocal(J.chest, ds), def('string', { color: '#d8d4cc', rough: 0.9 }))
      const ag = new THREE.CylinderGeometry(0.005, 0.005, 0.02, 6)
      xf(ag, sx * 0.037, 0.49 - CHEST_Y, topT.front(sx * 0.037, 0.49) + 0.008)
      add(J.chest, ag, METAL)
    }
  }
  if (o.top === 'tee') {
    // crew-neck collar rib
    const col = new THREE.TorusGeometry(0.075, 0.009, 6, 20)
    xf(col, 0, 0.675 - CHEST_Y, -0.006, Math.PI / 2 - 0.25, 0, 0, 1, 1.08, 1)
    add(J.chest, col, RIB)
    // hem stitch line
    trunk(hem, hem + 0.012, topInfl + 0.0015, def('seam', { color: shade(o.topColor, 0.75), rough: 1 }), { shadow: false, seg: 18 })
  }
  if (tucked) {
    // placket + buttons
    const pl = surfacePatch(topT, waist, 0.64, () => -0.012, () => 0.012, 0.0015, { rows: 10, cols: 2 })
    add(J.spine, toLocal(J.spine, pl), TOP)
    for (let s = 0.14; s < 0.62; s += 0.085) {
      const b = new THREE.CylinderGeometry(0.0055, 0.0055, 0.003, 8)
      const joint = s < 0.34 ? J.spine : J.chest
      xf(b, 0, s - (joint === J.spine ? SPINE_Y : CHEST_Y), topT.front(0, s) + 0.0035, Math.PI / 2)
      add(joint, b, BTN)
    }
    shirtCollar(add, INNER === TOP ? TOP : INNER, topT, false)
    // chest pocket
    const pk = surfacePatch(topT, 0.42, 0.5, () => 0.05, () => 0.105, 0.002, { rows: 2, cols: 3 })
    add(J.chest, toLocal(J.chest, pk), TOP)
  }
  if (jacket) {
    const INN = INNER
    // V opening showing the inner tee/shirt
    const vTop = 0.655
    const vBot = o.top === 'suit' ? 0.24 : 0.2
    const vx = (s: number) => 0.078 * Math.pow(Math.max(0, (s - vBot) / (vTop - vBot)), 0.85)
    const sh = surfacePatch(topT, vBot, vTop, (s) => -vx(s) - 0.004, (s) => vx(s) + 0.004, 0.004, { rows: 10, cols: 4 })
    const shGeo = sh.clone()
    add(J.chest, toLocal(J.chest, sh), INN)
    void shGeo
    // lapels: strips along the V edges, raised at the outer edge, notch near the top
    const LAP = def('lapel', { color: shade(o.topColor, 1.08), rough: 0.6, tex: 'weave' })
    for (const sx of [-1, 1]) {
      const w = (s: number) => {
        const t = (s - vBot) / (vTop - vBot)
        return 0.012 + 0.05 * Math.min(1, t * 1.6) - (t > 0.78 ? (t - 0.78) * 0.12 : 0)
      }
      const inner = (s: number) => sx * (vx(s) + 0.002)
      const outer = (s: number) => sx * (vx(s) + 0.002 + w(s))
      const lp = surfacePatch(topT, vBot, vTop - 0.01, sx > 0 ? inner : outer, sx > 0 ? outer : inner, 0.008, {
        rows: 10,
        cols: 3,
        lift: (u) => 0.004 * (sx > 0 ? 1 - u : u),
      })
      add(J.chest, toLocal(J.chest, lp), LAP, false)
    }
    // buttons
    for (const s of o.top === 'suit' ? [0.2, 0.11] : [0.17]) {
      const b = new THREE.CylinderGeometry(0.009, 0.009, 0.004, 10)
      xf(b, 0, s - SPINE_Y, topT.front(0, s) + 0.003, Math.PI / 2)
      add(J.spine, b, BTN)
    }
    // pocket flaps
    for (const sx of [-1, 1]) {
      const fl = surfacePatch(topT, -0.005, 0.02, () => sx * 0.07, () => sx * 0.155, 0.003, { rows: 1, cols: 4 })
      add(J.hips, fl, LAP)
    }
    // breast pocket square (suit)
    if (o.top === 'suit') {
      const ps = surfacePatch(topT, 0.475, 0.5, () => 0.085, () => 0.125, 0.004, { rows: 1, cols: 3, lift: (u) => 0.002 * Math.sin(u * 3) })
      add(J.chest, toLocal(J.chest, ps), def('square', { color: '#e9e6df', rough: 0.6 }))
      shirtCollar(add, INN, topT, true)
    } else {
      // crisp tee neckline under the blazer
      const col = new THREE.TorusGeometry(0.073, 0.007, 6, 20)
      xf(col, 0, 0.676 - CHEST_Y, -0.004, Math.PI / 2 - 0.25, 0, 0, 1, 1.05, 1)
      add(J.chest, col, INN)
    }
    // back vent seam
    const vent = surfacePatch(topT, hem, 0.05, () => -0.003, () => 0.003, 0.0012, { rows: 2, cols: 1, back: true })
    add(J.hips, vent, def('seam', { color: shade(o.topColor, 0.6), rough: 1 }))
  }
  // belt
  if (o.belt && (tucked || o.top === 'suit')) {
    trunk(waist - 0.012, waist + 0.016, 0.017, def('belt', { color: o.belt, rough: 0.45 }), { shadow: false, seg: 20 })
    const buckle = new RoundedBoxGeometry(0.04, 0.03, 0.008, 2, 0.004)
    xf(buckle, 0, waist + 0.002, new RingTable(inflateRings(TORSO, 0.017), N_TORSO).front(0, waist) + 0.003)
    add(J.hips, buckle, METAL)
  }

  /* ---------------------------------------------------- neck & head */
  const neck = loft(
    smoothRings([ring(-0.07, 0.068, 0.062, 0.066, -0.002), ring(0.0, 0.062, 0.057, 0.062, 0.004), ring(0.07, 0.059, 0.054, 0.06, 0.01), ring(0.12, 0.056, 0.048, 0.058, 0.006)], 2),
    { seg: 14 },
  )
  add(J.neck, neck, 'face', true)

  buildHead(add, o, origin, tier)

  /* ---------------------------------------------------- arms */
  const longSleeve = o.top !== 'tee'
  const sleeveInfl = o.top === 'hoodie' ? 0.022 : jacket ? 0.02 : 0.011
  for (const side of [1, -1]) {
    const ua = side > 0 ? J.armL : J.armR
    const fa = side > 0 ? J.foreL : J.foreR
    const hd = side > 0 ? J.handL : J.handR
    const uaRings = dome(smoothRings(UPPER_ARM, 2), 0.03, 3, true)
    const faRings = smoothRings(FOREARM, 2)
    if (longSleeve) {
      add(ua, loft(inflateRings(uaRings, sleeveInfl), { seg: 14, capStart: true, capEnd: true }), TOP, true)
      const sl = faRings.map((r, i) => ({ ...r, rx: Math.max(r.rx + sleeveInfl, 0.04 + sleeveInfl * 0.6 - i * 0.0008), a: Math.max(r.a + sleeveInfl, 0.04), b: Math.max(r.b + sleeveInfl, 0.04) }))
      const cuffS = o.top === 'hoodie' ? -0.245 : -0.255
      const sleeve = clip(sl, cuffS, 0.04).reverse()
      add(fa, loft(sleeve, { seg: 14 }), TOP, true)
      // forearm skin under the cuff (only the wrist shows)
      add(fa, loft(clip(faRings, -0.29, -0.18).reverse(), { seg: 10, capEnd: true }), 'skin', false)
      // cuff
      const cuffR = clip(sl, cuffS - 0.03, cuffS + 0.02).reverse()
      const cuffMat = o.top === 'hoodie' ? RIB : jacket ? INNER : TOP
      add(fa, loft(inflateRings(cuffR, o.top === 'hoodie' ? -0.008 : jacket ? -0.006 : -0.002), { seg: 12 }), cuffMat, false)
    } else {
      add(ua, loft(uaRings, { seg: 14, capStart: true, capEnd: true }), 'skin', true)
      add(fa, loft(dome(faRings, 0.02, 2, true), { seg: 12, capEnd: true }), 'skin', true)
      // short sleeve over the upper arm
      const sv = clip(uaRings, -0.14, 0.035).reverse()
      add(ua, loft(inflateRings(sv, 0.008), { seg: 14, capStart: true }), TOP, true)
      add(ua, loft(inflateRings(clip(uaRings, -0.14, -0.13).reverse(), 0.0092), { seg: 14 }), def('seam', { color: shade(o.topColor, 0.75), rough: 1 }), false)
    }
    // hand
    add(hd, side > 0 ? handGeom() : mirrorX(handGeom()), 'skin', true)
  }
  // wrist wear (left wrist)
  if (o.wrist) {
    const strap = loft(inflateRings(clip(FOREARM, -0.245, -0.225).reverse(), 0.006), { seg: 14 })
    add(J.foreL, strap, def('strap', { color: o.wrist === 'watch' ? '#2a1c14' : '#111214', rough: 0.6 }))
    if (o.wrist === 'watch') {
      const face = new THREE.CylinderGeometry(0.019, 0.019, 0.008, 18)
      xf(face, 0.026, -0.235, 0, 0, 0, Math.PI / 2)
      add(J.foreL, face, METAL)
      const dial = new THREE.CircleGeometry(0.015, 18)
      xf(dial, 0.0305, -0.235, 0, 0, Math.PI / 2, 0)
      add(J.foreL, dial, def('dial', { color: '#20304a', rough: 0.2 }))
    } else {
      const face = new RoundedBoxGeometry(0.012, 0.034, 0.03, 2, 0.005)
      xf(face, 0.024, -0.235, 0)
      add(J.foreL, face, DARK)
      const scr = new THREE.PlaneGeometry(0.024, 0.02)
      xf(scr, 0.0302, -0.235, 0, 0, Math.PI / 2, 0)
      add(J.foreL, scr, def('watchScreen', { color: '#0a0d12', rough: 0.2, emissive: '#3d8bff', emissiveMap: 'watch' }))
    }
  }

  /* ---------------------------------------------------- legs */
  const pantsInfl = o.pants === 'track' ? 0.03 : o.pants === 'jeans' ? 0.012 : 0.017
  for (const side of [1, -1]) {
    const th = side > 0 ? J.thighL : J.thighR
    const sn = side > 0 ? J.shinL : J.shinR
    const ft = side > 0 ? J.footL : J.footR
    const tRings = dome(smoothRings(THIGH, 2), 0.04, 3, true)
    add(th, loft(inflateRings(tRings, pantsInfl), { seg: 16, capStart: true }), PANTS, true)
    // shin: trousers fall fairly straight from the knee
    const hemS = o.pants === 'track' ? -0.43 : o.pants === 'trousers' ? -0.455 : -0.445
    const straight = o.pants === 'track' ? 0.075 : o.pants === 'jeans' ? 0.064 : 0.068
    const sRings = smoothRings(SHIN, 2)
      .filter((r) => r.s > hemS)
      .map((r) => {
        const t = Math.min(1, Math.max(0, -r.s / 0.45))
        const want = straight - t * (o.pants === 'jeans' ? 0.01 : 0.006)
        return { ...r, rx: Math.max(r.rx + 0.006, want), a: Math.max(r.a + 0.006, want), b: Math.max(r.b + 0.006, want * 1.05), off: r.off * 0.3 }
      })
    const last = sRings[sRings.length - 1]
    sRings.push({ ...last, s: hemS })
    add(sn, loft(sRings, { seg: 16 }), PANTS, true)
    if (o.pants === 'track') {
      // elastic cuff + side stripe
      add(sn, loft([ring(hemS + 0.04, 0.05, 0.05, 0.05), ring(hemS, 0.044, 0.044, 0.044)], { seg: 14 }), PANTS, false)
      const stripeMat = def('stripe', { color: '#9a9ca3', rough: 0.8 })
      const thT = new RingTable(inflateRings(tRings, pantsInfl))
      const ptsT: [number, number, number][] = []
      for (let y = -0.04; y >= -0.46; y -= 0.06) {
        const r = thT.at(y)
        ptsT.push([side * (r.rx + r.ox + 0.001), y, r.off])
      }
      add(th, tube(ptsT, 0.0055, 10, 4).scale(0.5, 1, 1), stripeMat)
      const shT = new RingTable(sRings)
      const ptsS: [number, number, number][] = []
      for (let y = 0.0; y >= hemS + 0.05; y -= 0.06) {
        const r = shT.at(y)
        ptsS.push([side * (r.rx + r.ox + 0.001), y, r.off])
      }
      add(sn, tube(ptsS, 0.0055, 10, 4).scale(0.5, 1, 1), stripeMat)
    }
    if (o.pants === 'trousers' || o.pants === 'chinos') {
      // front crease
      const cr = new THREE.PlaneGeometry(0.004, 0.4)
      xf(cr, 0, -0.24, straight + 0.0008)
      add(sn, cr, def('crease', { color: shade(o.pantsColor, 1.25), rough: 0.9 }))
    }
    // ankle (skin or sock) below the hem
    const ankleMat = o.shoes === 'slippers' ? 'skin' : SOCK
    add(sn, loft(clip(smoothRings(SHIN, 2), -0.475, -0.33).reverse(), { seg: 12 }), ankleMat, false)
    // footwear
    buildFoot(add, o, ft, side, SHOE, SOLE, ACC)
  }

  /* ---------------------------------------------------- accessories */
  if (o.bag === 'backpack' || o.bag === 'backpackOld') {
    const old = o.bag === 'backpackOld'
    const BAG = def('bag', { color: o.bagColor, rough: 0.85, tex: 'weave', bump: 0.6 })
    const backZ = topT.back(0, 0.42)
    const body = new RoundedBoxGeometry(0.34, old ? 0.42 : 0.44, old ? 0.13 : 0.15, 3, 0.05)
    xf(body, 0, 0.4 - CHEST_Y, backZ - (old ? 0.07 : 0.08), old ? 0.06 : 0.03, 0, old ? 0.03 : 0)
    add(J.chest, body, BAG, true)
    const pocket = new RoundedBoxGeometry(0.24, 0.17, 0.05, 2, 0.02)
    xf(pocket, 0, 0.3 - CHEST_Y, backZ - (old ? 0.145 : 0.165), old ? 0.06 : 0.03, 0, 0)
    add(J.chest, pocket, old ? BAG : ACC)
    const zip = tube(
      [
        [-0.15, 0.36, backZ - 0.11],
        [0, 0.63, backZ - 0.11],
        [0.15, 0.36, backZ - 0.11],
      ],
      0.004,
      12,
      4,
    )
    add(J.chest, toLocal(J.chest, zip), DARK)
    // shoulder straps: over the shoulder, down the chest front, under the arm
    for (const sx of [-1, 1]) {
      const pts: [number, number, number][] = [
        [sx * 0.1, 0.56, backZ - 0.04],
        [sx * 0.105, 0.64, topT.back(sx * 0.105, 0.64) + 0.03],
        [sx * 0.11, 0.66, 0.0],
        [sx * 0.115, 0.6, topT.front(sx * 0.115, 0.6) + 0.008],
        [sx * 0.125, 0.48, topT.front(sx * 0.125, 0.48) + 0.008],
        [sx * 0.15, 0.38, topT.front(sx * 0.15, 0.38) + 0.002],
        [sx * 0.17, 0.32, 0.0],
        [sx * 0.14, 0.24, backZ - 0.03],
      ]
      const st = tube(pts, 0.011, 20, 5)
      xf(st, 0, 0, 0, 0, 0, 0, 1, 1, 1)
      st.scale(1.3, 1, 0.55)
      add(J.chest, toLocal(J.chest, st), old ? DARK : BAG)
    }
  }
  if (o.bag === 'messenger') {
    const BAG = def('bag', { color: o.bagColor, rough: 0.55 })
    const bag = new RoundedBoxGeometry(0.3, 0.24, 0.07, 3, 0.02)
    xf(bag, 0.16, -0.02, -0.12, 0.05, -0.55, 0)
    add(J.hips, bag, BAG, true)
    const flap = new RoundedBoxGeometry(0.3, 0.15, 0.012, 2, 0.005)
    xf(flap, 0.18, 0.02, -0.155, 0.05, -0.55, 0)
    add(J.hips, flap, def('bagDark', { color: shade(o.bagColor, 0.7), rough: 0.5 }))
    // diagonal strap: right shoulder -> across chest -> left hip, and back
    const ptsF: [number, number, number][] = []
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      const x = -0.13 + t * 0.3
      const s = 0.645 - t * 0.48
      ptsF.push([x, s, topT.front(x, s) + 0.006])
    }
    ptsF.push([0.19, 0.12, 0.0])
    const stF = tube([[-0.14, 0.64, -0.06], ...ptsF], 0.008, 24, 5)
    stF.scale(1, 1, 1)
    add(J.chest, toLocal(J.chest, stF), def('strapM', { color: '#2b2420', rough: 0.7 }))
    const ptsB: [number, number, number][] = []
    for (let i = 0; i <= 6; i++) {
      const t = i / 6
      const x = -0.13 + t * 0.29
      const s = 0.64 - t * 0.5
      ptsB.push([x, s, topT.back(x, s) - 0.006])
    }
    add(J.chest, toLocal(J.chest, tube(ptsB, 0.008, 18, 5)), 'strapM')
  }
  if (o.headphones) {
    const HP = def('headphones', { color: '#1c1e22', rough: 0.45 })
    const band = new THREE.TorusGeometry(0.1, 0.009, 6, 20, Math.PI * 1.1)
    xf(band, 0, 0, 0, Math.PI / 2, 0, -Math.PI * 0.05)
    xf(band, 0, 0.665 - CHEST_Y, -0.01, -0.5, Math.PI, 0)
    add(J.chest, band, HP, false, 'fp')
    for (const sx of [-1, 1]) {
      const cup = new THREE.CylinderGeometry(0.04, 0.042, 0.03, 16)
      xf(cup, sx * 0.1, 0.64 - CHEST_Y, topT.front(sx * 0.1, 0.63) - 0.01, 0.9, 0, sx * 0.5)
      add(J.chest, cup, HP, false, 'fp')
      const pad = new THREE.TorusGeometry(0.034, 0.008, 6, 14)
      xf(pad, sx * 0.105, 0.65 - CHEST_Y, topT.front(sx * 0.1, 0.63) + 0.002, 0.9 - Math.PI / 2, 0, sx * 0.5)
      add(J.chest, pad, ACC, false, 'fp')
    }
  }
  if (o.cap) {
    const CAP = def('cap', { color: o.accent, rough: 0.85, tex: 'weave' })
    // worn backwards: six-panel crown + brim over the nape, adjuster strap over the forehead
    const crown = new THREE.SphereGeometry(1, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)
    const top = HEAD_T.at(0.15)
    xf(crown, 0, 0.145 * HS, top.off - 0.004, -0.12, 0, 0, top.rx + 0.016, 0.105, (top.a + top.b) / 2 + 0.016)
    add(J.head, crown, CAP, true, 'fp')
    const brim = new THREE.CylinderGeometry(0.08, 0.08, 0.006, 20, 1, false, -Math.PI / 2, Math.PI)
    xf(brim, 0, 0, 0.0, 0, 0, 0, 1, 1, 0.9)
    xf(brim, 0, 0.142 * HS, -0.085, 0.22, Math.PI, 0)
    add(J.head, brim, CAP, false, 'fp')
    const button = new THREE.SphereGeometry(0.009, 8, 6)
    xf(button, 0, 0.145 * HS + 0.104, top.off - 0.016)
    add(J.head, button, CAP, false, 'fp')
    const strap = new THREE.TorusGeometry(0.032, 0.005, 4, 10, Math.PI)
    xf(strap, 0, 0.17 * HS, top.off + top.a + 0.012, -0.2, 0, 0)
    add(J.head, strap, DARK, false, 'fp')
  }

  const messBase = tier === 0 ? 0.45 : tier === 1 ? 0.2 : tier === 2 ? 0.08 : 0
  const stubbleBase = origin === 'techy' ? (tier >= 3 ? 0.35 : 0.5) : tier === 0 ? 0.3 : 0.12
  void Math
  return { parts, mats, messBase, stubbleBase }
}

/* ------------------------------------------------------------------ pieces */

type Add = (joint: number, geom: THREE.BufferGeometry, mat: string, shadow?: boolean, tag?: string) => void

function shirtCollar(add: Add, mat: string, t: RingTable, open: boolean) {
  // band around the neck base
  const band = loft(
    [ring(0.645, 0.08, 0.074, 0.076, -0.008), ring(0.7, 0.07, 0.066, 0.07, -0.006)],
    {
      seg: 22,
      perturb: (p, ang) => {
        // open at the front
        const f = Math.sin(ang)
        if (f > 0.93) p.z -= 0.012
      },
    },
  )
  xf(band, 0, -CHEST_Y, 0)
  add(J.chest, band, mat, false, 'fp')
  // collar points
  for (const sx of [-1, 1]) {
    const pt = new THREE.BufferGeometry()
    const z0 = t.front(sx * 0.03, 0.62) + 0.006
    const verts = open
      ? [sx * 0.045, 0.685, z0 - 0.018, sx * 0.088, 0.632, t.front(sx * 0.088, 0.632) + 0.01, sx * 0.05, 0.6, t.front(sx * 0.05, 0.6) + 0.011]
      : [sx * 0.04, 0.69, z0 - 0.015, sx * 0.075, 0.615, t.front(sx * 0.075, 0.615) + 0.008, sx * 0.012, 0.6, t.front(sx * 0.012, 0.6) + 0.008]
    pt.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3))
    pt.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2))
    pt.setIndex(sx > 0 ? [0, 2, 1] : [0, 1, 2])
    pt.computeVertexNormals()
    if (pt.getAttribute('normal').getZ(0) < 0) {
      pt.setIndex(sx > 0 ? [0, 1, 2] : [0, 2, 1])
      pt.computeVertexNormals()
    }
    xf(pt, 0, -CHEST_Y, 0)
    add(J.chest, pt, mat)
  }
  // open collar: a little skin triangle at the throat
  if (open) {
    const sk = new THREE.BufferGeometry()
    sk.setAttribute('position', new THREE.Float32BufferAttribute([-0.03, 0.68, t.front(0, 0.66) - 0.005, 0.03, 0.68, t.front(0, 0.66) - 0.005, 0, 0.6, t.front(0, 0.6) + 0.003], 3))
    sk.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2))
    sk.setIndex([0, 2, 1])
    sk.computeVertexNormals()
    if (sk.getAttribute('normal').getZ(0) < 0) {
      sk.setIndex([0, 1, 2])
      sk.computeVertexNormals()
    }
    xf(sk, 0, -CHEST_Y, 0)
    add(J.chest, sk, 'face')
  }
}

let handCache: THREE.BufferGeometry | null = null
/** Left hand (at +x), palm facing -x, fingers down; origin at the wrist. */
function handGeom() {
  if (handCache) return handCache
  const palm = loft(
    smoothRings([ring(0.01, 0.017, 0.026, 0.026), ring(-0.03, 0.019, 0.036, 0.036, 0, -0.002), ring(-0.07, 0.017, 0.042, 0.042, 0.002, -0.003), ring(-0.095, 0.014, 0.04, 0.04, 0.002, -0.006)], 2),
    { seg: 14, capStart: true, capEnd: true },
  )
  const parts: THREE.BufferGeometry[] = [palm]
  const fingers: [number, number][] = [
    [0.027, 0.058],
    [0.009, 0.066],
    [-0.009, 0.062],
    [-0.026, 0.05],
  ]
  for (const [z, len] of fingers) {
    const f = new THREE.CapsuleGeometry(0.0088, len, 3, 8)
    xf(f, 0, -len / 2, 0)
    xf(f, -0.008, -0.09, z, 0, 0, -0.55)
    parts.push(f)
  }
  const thumb = new THREE.CapsuleGeometry(0.0105, 0.042, 3, 8)
  xf(thumb, 0, -0.021, 0)
  xf(thumb, -0.01, -0.03, 0.034, -0.55, 0, -0.35)
  parts.push(thumb)
  handCache = merge(parts)
  return handCache
}

function buildFoot(add: Add, o: OutfitSpec, joint: number, side: number, SHOE: string, SOLE: string, ACC: string) {
  // foot-local: ankle at origin, sole at y = -0.09, heel z -0.07, toe z +0.23
  const shoeRings = (scale: number, low: number) =>
    smoothRings(
      [
        ring(-0.075, 0.03 * scale, 0.05, 0.035, -0.045),
        ring(-0.05, 0.042 * scale, 0.07, 0.042, -0.045),
        ring(0.02, 0.047 * scale, 0.06 * low, 0.042, -0.046),
        ring(0.1, 0.05 * scale, 0.04 * low, 0.042, -0.05),
        ring(0.17, 0.047 * scale, 0.028 * low, 0.038, -0.053),
        ring(0.215, 0.032 * scale, 0.018 * low, 0.03, -0.058),
        ring(0.235, 0.012 * scale, 0.008, 0.012, -0.062),
      ],
      2,
    )
  const flip = (g: THREE.BufferGeometry) => (side > 0 ? g : mirrorX(g))
  if (o.shoes === 'slippers') {
    // bare foot + thin rubber sole + V strap
    const foot = loft(
      smoothRings(
        [
          ring(-0.065, 0.025, 0.03, 0.03, -0.055),
          ring(-0.04, 0.036, 0.05, 0.03, -0.05),
          ring(0.04, 0.042, 0.035, 0.03, -0.055),
          ring(0.13, 0.046, 0.022, 0.022, -0.062),
          ring(0.2, 0.044, 0.016, 0.016, -0.066),
          ring(0.225, 0.03, 0.012, 0.012, -0.068),
        ],
        2,
      ),
      { axis: 'z', seg: 12, capStart: true, capEnd: true, n: 2.4 },
    )
    add(joint, flip(foot), 'skin', true)
    const sole = loft(
      [ring(-0.08, 0.042, 0.007, 0.007, -0.083), ring(0.0, 0.05, 0.007, 0.007, -0.083), ring(0.15, 0.056, 0.007, 0.007, -0.083), ring(0.245, 0.04, 0.007, 0.007, -0.083)],
      { axis: 'z', seg: 14, capStart: true, capEnd: true, n: 4 },
    )
    add(joint, flip(sole), SOLE, true)
    const top = loft(
      [ring(-0.08, 0.043, 0.002, 0.002, -0.0745), ring(0.0, 0.051, 0.002, 0.002, -0.0745), ring(0.15, 0.057, 0.002, 0.002, -0.0745), ring(0.245, 0.041, 0.002, 0.002, -0.0745)],
      { axis: 'z', seg: 14, capStart: true, capEnd: true, n: 4 },
    )
    add(joint, flip(top), SHOE)
    for (const sx of [-1, 1]) {
      const st = tube(
        [
          [0, -0.06, 0.15],
          [sx * 0.025, -0.045, 0.1],
          [sx * 0.045, -0.06, 0.04],
          [sx * 0.048, -0.075, 0.02],
        ],
        0.006,
        8,
        5,
      )
      add(joint, st, SHOE)
    }
    return
  }
  const slim = o.shoes === 'oxford' || o.shoes === 'leather'
  const upper = loft(shoeRings(slim ? 1.0 : 1.12, slim ? 0.85 : 1.05), { axis: 'z', seg: 16, capStart: true, capEnd: true, n: 2.3 })
  add(joint, flip(upper), SHOE, true)
  const soleH = slim ? 0.012 : 0.026
  const sw = slim ? 1.02 : 1.18
  const sole = loft(
    [
      ring(-0.085, 0.034 * sw, soleH / 2, soleH / 2, -0.09 + soleH / 2),
      ring(-0.06, 0.044 * sw, soleH / 2, soleH / 2, -0.09 + soleH / 2),
      ring(0.05, 0.05 * sw, soleH / 2, soleH / 2, -0.09 + soleH / 2),
      ring(0.17, 0.051 * sw, soleH / 2, soleH / 2, -0.09 + soleH / 2),
      ring(0.225, 0.037 * sw, soleH / 2, soleH / 2, -0.088 + soleH / 2),
      ring(0.248, 0.014 * sw, soleH / 2, soleH / 2, -0.086 + soleH / 2),
    ],
    { axis: 'z', seg: 16, capStart: true, capEnd: true, n: 3.5 },
  )
  add(joint, flip(sole), SOLE, true)
  // laces / tongue / swoosh-free accent
  if (!slim) {
    for (let i = 0; i < 4; i++) {
      const l = new THREE.BoxGeometry(0.05, 0.004, 0.006)
      xf(l, 0, -0.004 - i * 0.008, 0.03 + i * 0.024, -0.5)
      add(joint, l, o.shoes === 'smart' ? SHOE : SOLE)
    }
    const stripe = loft([ring(-0.06, 0.0, 0.0, 0.0, 0)], {})
    void stripe
    const heelTab = new RoundedBoxGeometry(0.03, 0.04, 0.012, 2, 0.004)
    xf(heelTab, 0, -0.03, -0.083)
    add(joint, heelTab, ACC)
    // side accent panel
    for (const sx of [-1, 1]) {
      const p = new THREE.PlaneGeometry(0.1, 0.018)
      xf(p, sx * 0.0565, -0.058, 0.06, 0, sx * Math.PI / 2, sx * 0.25)
      add(joint, p, ACC)
    }
  } else {
    // welt line + heel block
    const heel = new RoundedBoxGeometry(0.07, 0.02, 0.06, 2, 0.006)
    xf(heel, 0, -0.08, -0.05)
    add(joint, heel, SOLE)
    const lace = new THREE.BoxGeometry(0.03, 0.003, 0.04)
    xf(lace, 0, -0.012, 0.045, -0.45)
    add(joint, lace, SOLE)
  }
}

/** Head, face, hair, stubble. */
function buildHead(add: Add, o: OutfitSpec, origin: OriginId, tier: Tier) {
  // skull + face
  const head = loft(smoothRings(HEAD, 3), { seg: 28, n: 2.2, capStart: true, capEnd: true })
  add(J.head, head, 'face', true, 'fp')

  const fz = (x: number, s: number) => HEAD_T.front(x, s)
  // eyes
  const ex = EYE_X
  for (const sx of [-1, 1]) {
    const cz = eyeCenterZ()
    const eye = new THREE.SphereGeometry(0.0145, 12, 10)
    xf(eye, sx * ex, EYE_S, cz)
    add(J.head, eye, 'eyeWhite', false, 'fp')
    const iris = new THREE.SphereGeometry(0.0078, 10, 8)
    xf(iris, sx * ex, EYE_S, cz + 0.0118, 0, 0, 0, 1, 1, 0.42)
    add(J.head, iris, 'iris', false, 'fp')
    // upper lid (rotated in animation to blink): a cap around +y, tipped forward
    const lid = new THREE.SphereGeometry(0.0157, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.38)
    const lidG = lid
    add(J.head, lidG, 'face', false, sx > 0 ? 'lidL' : 'lidR')
    // lower lid rim
    const lower = new THREE.TorusGeometry(0.0142, 0.0022, 4, 10, Math.PI * 0.9)
    xf(lower, sx * ex, EYE_S - 0.001, cz + 0.002, 0.15, 0, Math.PI * 1.05)
    add(J.head, lower, 'face', false, 'fp')
    // brow
    const brow = new THREE.CapsuleGeometry(0.0042, 0.026, 2, 6)
    xf(brow, 0, 0, 0, 0, 0, Math.PI / 2 + sx * 0.12)
    xf(brow, sx * 0.036, EYE_S + 0.027, fz(sx * 0.036, EYE_S + 0.027) + 0.0015, -0.2, sx * 0.25, 0, 1, 1, 0.55)
    add(J.head, brow, 'brow', false, 'fp')
    // ear
    const ear = new THREE.SphereGeometry(1, 10, 8)
    const er = HEAD_T.at(0.105)
    xf(ear, sx * (er.rx + 0.003), 0.1, -0.012, 0, sx * -0.35, sx * 0.08, 0.012, 0.03, 0.021)
    add(J.head, ear, 'face', false, 'fp')
    const lobe = new THREE.TorusGeometry(0.016, 0.004, 4, 10, Math.PI * 1.4)
    xf(lobe, sx * (er.rx + 0.007), 0.1, -0.012, 0, sx * (Math.PI / 2 - 0.35), Math.PI * 0.3)
    add(J.head, lobe, 'face', false, 'fp')
    // under-eye bags (opacity driven by wellbeing)
    const bag = new THREE.SphereGeometry(1, 10, 6)
    xf(bag, sx * ex, EYE_S - 0.0165, fz(sx * ex, EYE_S - 0.0165) - 0.0015, 0.3, 0, sx * -0.12, 0.0145, 0.0062, 0.0042)
    add(J.head, bag, 'bags', false, 'bags')
  }
  // nose
  const nr = (s: number, rx: number, a: number, b: number, prot: number) => ring(s, rx, a, b, fz(0, s) + prot)
  const nose = loft(
    smoothRings([nr(0.122, 0.0075, 0.005, 0.012, -0.007), nr(0.104, 0.0095, 0.008, 0.014, -0.002), nr(0.086, 0.0125, 0.011, 0.016, 0.006), nr(0.072, 0.0155, 0.012, 0.016, 0.009), nr(0.062, 0.011, 0.007, 0.012, 0.004)], 2),
    { seg: 12, capStart: true, capEnd: true },
  )
  add(J.head, nose, 'face', false, 'fp')
  for (const sx of [-1, 1]) {
    const ala = new THREE.SphereGeometry(0.0085, 8, 6)
    xf(ala, sx * 0.0145, 0.068, fz(sx * 0.0145, 0.068) + 0.001, 0, 0, 0, 1, 0.85, 0.9)
    add(J.head, ala, 'face', false, 'fp')
  }
  // lips
  const ul = new THREE.SphereGeometry(1, 14, 8)
  xf(ul, 0, 0.0445, fz(0, 0.0445) - 0.004, 0.25, 0, 0, 0.022, 0.0052, 0.0075)
  add(J.head, ul, 'lips', false, 'fp')
  const ll = new THREE.SphereGeometry(1, 14, 8)
  xf(ll, 0, 0.0335, fz(0, 0.0335) - 0.0045, -0.2, 0, 0, 0.019, 0.0068, 0.0085)
  add(J.head, ll, 'lips', false, 'fp')
  const line = new THREE.BoxGeometry(0.036, 0.0018, 0.002)
  xf(line, 0, 0.0392, fz(0, 0.0392) + 0.0015)
  add(J.head, line, 'mouthLine', false, 'fp')

  // hair: a shell over the skull, collapsed inside below the hairline; morph target = messy
  const hairRings: Ring[] = []
  for (let s = -0.005; s <= 0.249 * HS; s += 0.01) hairRings.push(HEAD_T.at(s))
  hairRings.push(HEAD_T.at(0.25 * HS))
  const C = new THREE.Vector3(0, 0.1, -0.01)
  const dir = new THREE.Vector3()
  const hairline = (ang: number) => {
    const f = Math.sin(ang) // 1 front, -1 back
    const sd = Math.abs(Math.cos(ang))
    if (f > 0.5) return (0.19 - (1 - f) * 0.07) * HS + (tier >= 3 ? 0.004 : 0)
    if (f > 0.18) return (sd > 0.9 ? 0.085 : 0.15) * HS
    if (f > -0.3) return 0.152 * HS
    return (0.06 + (f + 0.3) * 0.06) * HS
  }
  const mk = (messy: boolean) =>
    loft(hairRings, {
      seg: 36,
      n: 2.2,
      capEnd: true,
      perturb: (p, ang) => {
        const h = hairline(ang)
        dir.copy(p).sub(C).normalize()
        const f = Math.sin(ang)
        if (p.y < h) {
          p.addScaledVector(dir, -0.004)
          return
        }
        const edge = Math.min(1, (p.y - h) / 0.02)
        const top = Math.max(0, (p.y - 0.15) / 0.08)
        const front = Math.max(0, f)
        // neat: short sides, volume on top with a side part
        let th = (0.006 + 0.012 * top + 0.008 * top * front) * edge
        if (origin === 'student' && tier <= 1) th += 0.003 * edge
        if (o.cap && p.y > 0.12) th = Math.min(th, 0.008)
        if (messy && !(o.cap && p.y > 0.12)) {
          const nse = Math.sin(ang * 7 + p.y * 90) * Math.sin(ang * 13 - p.y * 55) + 0.4 * Math.sin(ang * 23 + p.y * 140)
          th += (0.008 + 0.012 * top) * (0.5 + 0.5 * nse) * edge
          p.x += 0.004 * Math.sin(ang * 11 + p.y * 70) * edge
        }
        p.addScaledVector(dir, th)
      },
    })
  const hair = mk(false)
  const messy = mk(true)
  hair.morphAttributes.position = [messy.getAttribute('position')]
  add(J.head, hair, 'hair', true, 'hair')

  // stubble shell
  const stRings: Ring[] = []
  for (let s = -0.046; s <= 0.12; s += 0.008) stRings.push(HEAD_T.at(s))
  const stubble = loft(stRings, {
    seg: 32,
    n: 2.2,
    capStart: true,
    perturb: (p, ang) => {
      const f = Math.sin(ang)
      const sd = Math.abs(Math.cos(ang))
      const jaw = p.y < 0.03 + 0.03 * (1 - f) && f > -0.05
      const sideburn = f > 0.05 && f < 0.5 && sd > 0.85 && p.y < 0.1
      const mustache = f > 0.9 && p.y > 0.045 && p.y < 0.058
      const onLip = f > 0.9 && p.y > 0.03 && p.y <= 0.045
      const beard = (jaw || sideburn || mustache) && !onLip
      dir.copy(p).sub(C).normalize()
      p.addScaledVector(dir, beard ? 0.0018 : -0.004)
    },
  })
  add(J.head, stubble, 'stubble', false, 'stubble')
  void o
}

/** multiply a hex colour's brightness */
export function shade(hex: string, k: number) {
  const c = new THREE.Color(hex)
  c.multiplyScalar(k)
  return '#' + c.getHexString()
}

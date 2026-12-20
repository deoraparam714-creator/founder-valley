/**
 * Kit: a tiny static-geometry builder for vehicles and architecture.
 *
 * Primitives are added under a material key, baked into their final transform, then merged into ONE
 * BufferGeometry per key (so a whole house or car costs a handful of draw calls). Every piece carries a
 * vertex colour, so many differently coloured matte parts can share the `vc` material in one draw call.
 * Keys with a `uv` scale get box-projected world-space UVs, so tiling textures (plaster, brick, wood…)
 * keep a constant texel density across merged pieces.
 *
 * Also here: shared procedural canvas textures, the shared material registry, a small PMREM environment
 * for car paint / chrome / glass reflections, and wheel geometry.
 */
import * as THREE from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type V3 = [number, number, number]
export type P2 = [number, number]

const _v = new THREE.Vector3()
const _up = new THREE.Vector3(0, 1, 0)

export function mat4(pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])),
    new THREE.Vector3(...scale),
  )
}

/* ------------------------------------------------------------------ */
/* Builder                                                             */
/* ------------------------------------------------------------------ */

export type Parts = Record<string, THREE.BufferGeometry>

export class Kit {
  private parts = new Map<string, THREE.BufferGeometry[]>()
  private stack: THREE.Matrix4[] = []

  /** Push a parent transform; everything added until pop() is placed inside it. */
  push(pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
    const m = mat4(pos, rot, scale)
    const top = this.stack[this.stack.length - 1]
    this.stack.push(top ? top.clone().multiply(m) : m)
    return this
  }
  pop() {
    this.stack.pop()
    return this
  }

  /** Add a geometry (it is consumed/cloned) under `key` with a local transform and a vertex colour. */
  addM(key: string, geo: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.ColorRepresentation | ((p: THREE.Vector3) => THREE.Color) = 0xffffff) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone()
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name)
    const n = g.attributes.position.count
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2))
    if (!g.attributes.normal) g.computeVertexNormals()
    g.morphAttributes = {}
    g.clearGroups()
    const top = this.stack[this.stack.length - 1]
    const full = top ? top.clone().multiply(m) : m
    g.applyMatrix4(full)
    const col = new Float32Array(n * 3)
    const pos = g.attributes.position
    if (typeof color === 'function') {
      for (let i = 0; i < n; i++) {
        const c = color(_v.fromBufferAttribute(pos, i))
        col[i * 3] = c.r
        col[i * 3 + 1] = c.g
        col[i * 3 + 2] = c.b
      }
    } else {
      const c = new THREE.Color(color)
      for (let i = 0; i < n; i++) {
        col[i * 3] = c.r
        col[i * 3 + 1] = c.g
        col[i * 3 + 2] = c.b
      }
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    let list = this.parts.get(key)
    if (!list) this.parts.set(key, (list = []))
    list.push(g)
    if (geo !== g) geo.dispose()
    return this
  }

  add(key: string, geo: THREE.BufferGeometry, pos?: V3, rot?: V3, scale?: V3, color?: THREE.ColorRepresentation) {
    return this.addM(key, geo, mat4(pos, rot, scale), color)
  }

  box(key: string, size: V3, pos: V3, color?: THREE.ColorRepresentation, rot?: V3) {
    return this.add(key, new THREE.BoxGeometry(size[0], size[1], size[2]), pos, rot, undefined, color)
  }

  /** Vertical cylinder (or rotated). */
  cyl(key: string, rTop: number, rBot: number, h: number, pos: V3, color?: THREE.ColorRepresentation, rot?: V3, seg = 12, open = false) {
    return this.add(key, new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open), pos, rot, undefined, color)
  }

  sphere(key: string, r: number, pos: V3, color?: THREE.ColorRepresentation, scale?: V3, seg = 12) {
    return this.add(key, new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.66))), pos, undefined, scale, color)
  }

  /** A rod (cylinder) from a to b. */
  rod(key: string, a: V3, b: V3, r: number, color?: THREE.ColorRepresentation, seg = 6) {
    const va = new THREE.Vector3(...a)
    const vb = new THREE.Vector3(...b)
    const len = va.distanceTo(vb)
    if (len < 1e-5) return this
    const q = new THREE.Quaternion().setFromUnitVectors(_up, vb.clone().sub(va).normalize())
    const m = new THREE.Matrix4().compose(va.add(vb).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1))
    return this.addM(key, new THREE.CylinderGeometry(r, r, len, seg, 1, true), m, color)
  }

  /** A sagging wire (catenary-ish) from a to b. */
  wire(key: string, a: V3, b: V3, sag: number, r = 0.018, color: THREE.ColorRepresentation = '#151515') {
    const va = new THREE.Vector3(...a)
    const vb = new THREE.Vector3(...b)
    const pts: THREE.Vector3[] = []
    const N = 10
    for (let i = 0; i <= N; i++) {
      const t = i / N
      const p = va.clone().lerp(vb, t)
      p.y -= sag * 4 * t * (1 - t)
      pts.push(p)
    }
    return this.addM(key, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, r, 3, false), new THREE.Matrix4(), color)
  }

  /** A flat quad facing +z (rotate to orient). */
  quad(key: string, w: number, h: number, pos: V3, rot?: V3, color?: THREE.ColorRepresentation) {
    return this.add(key, new THREE.PlaneGeometry(w, h), pos, rot, undefined, color)
  }

  has(key: string) {
    return this.parts.has(key)
  }

  /** Merge everything into one geometry per material key. */
  build(): Parts {
    const out: Parts = {}
    for (const [key, list] of this.parts) {
      const g = list.length === 1 ? list[0] : mergeGeometries(list, false)
      if (!g) continue
      if (list.length > 1) for (const l of list) l.dispose()
      const s = MAT_DEFS[key]?.uv
      if (s) boxUV(g, s)
      g.computeBoundingSphere()
      g.computeBoundingBox()
      out[key] = g
    }
    this.parts.clear()
    return out
  }
}

export function triCount(parts: Parts) {
  let n = 0
  for (const g of Object.values(parts)) n += (g.index ? g.index.count : g.attributes.position.count) / 3
  return n
}

/** Box-projected world UVs (per-vertex, by dominant normal axis). */
function boxUV(g: THREE.BufferGeometry, scale: number) {
  const p = g.attributes.position
  const n = g.attributes.normal
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i))
    const ay = Math.abs(n.getY(i))
    const az = Math.abs(n.getZ(i))
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    if (ay >= ax && ay >= az) uv.setXY(i, x * scale, z * scale)
    else if (ax >= az) uv.setXY(i, z * scale, y * scale)
    else uv.setXY(i, x * scale, y * scale)
  }
  uv.needsUpdate = true
}

/* ------------------------------------------------------------------ */
/* Extruded side profiles (car bodies, scooter panels, buses)          */
/* ------------------------------------------------------------------ */

/**
 * Outline in (z, y) going over the top from the front-bottom corner to the rear-bottom corner (`top`),
 * then back along `bottomY` with semicircular wheel arches cut out.
 */
export function profileWithArches(top: P2[], bottomY: number, arches: { z: number; y: number; r: number }[]): P2[] {
  const pts: P2[] = [...top]
  const sorted = [...arches].sort((a, b) => a.z - b.z) // rear (low z) → front
  for (const a of sorted) {
    const s = Math.max(-1, Math.min(1, (bottomY - a.y) / a.r))
    const a0 = Math.asin(s)
    const N = 12
    for (let i = 0; i <= N; i++) {
      const ang = Math.PI - a0 - (i / N) * (Math.PI - 2 * a0)
      pts.push([a.z + a.r * Math.cos(ang), a.y + a.r * Math.sin(ang)])
    }
  }
  return pts
}

/**
 * Extrude a side profile (z, y) symmetrically across x with rounded (bevelled) edges.
 * `taper(x, y, z)` scales x per vertex (tumblehome, rounded plan corners).
 */
export function extrudeSide(
  pts: P2[],
  width: number,
  opts: { bevel?: number; seg?: number; taper?: (y: number, z: number) => number; crease?: number } = {},
) {
  const b = Math.min(opts.bevel ?? 0.05, width * 0.45)
  const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)))
  const depth = Math.max(0.002, width - 2 * b)
  const g0 = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelOffset: -b,
    bevelSegments: opts.seg ?? 3,
    steps: 1,
    curveSegments: 4,
  })
  const p = g0.attributes.position
  for (let i = 0; i < p.count; i++) {
    const sx = p.getX(i)
    const sy = p.getY(i)
    const sz = p.getZ(i)
    let x = depth / 2 - sz // proper rotation: shape x → z, extrude → -x
    if (opts.taper) x *= opts.taper(sy, sx)
    p.setXYZ(i, x, sy, sx)
  }
  g0.deleteAttribute('normal')
  const g = toCreasedNormals(g0, opts.crease ?? 0.6)
  g0.dispose()
  return g
}

/* ------------------------------------------------------------------ */
/* Procedural textures                                                 */
/* ------------------------------------------------------------------ */

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D, r: () => number) => void, seed = 1, srgb = true) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const c = cv.getContext('2d')!
  draw(c, rng(seed))
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  return t
}

const texCache = new Map<string, THREE.Texture>()
/** A cached procedural texture (built once on first use). */
export function tex(key: string, make: () => THREE.Texture) {
  let t = texCache.get(key)
  if (!t) texCache.set(key, (t = make()))
  return t
}

function speckle(c: CanvasRenderingContext2D, r: () => number, w: number, h: number, n: number, dark: string, light: string, size = 2) {
  for (let i = 0; i < n; i++) {
    c.fillStyle = r() < 0.5 ? dark : light
    c.globalAlpha = 0.05 + r() * 0.12
    const s = 1 + r() * size
    c.fillRect(r() * w, r() * h, s, s)
  }
  c.globalAlpha = 1
}

function blotches(c: CanvasRenderingContext2D, r: () => number, w: number, h: number, n: number, rgb: string, maxA: number, maxR: number) {
  for (let i = 0; i < n; i++) {
    const x = r() * w
    const y = r() * h
    const rad = maxR * (0.3 + r() * 0.7)
    for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
      const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad)
      g.addColorStop(0, `rgba(${rgb},${maxA * (0.4 + r() * 0.6)})`)
      g.addColorStop(1, `rgba(${rgb},0)`)
      c.fillStyle = g
      c.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2)
    }
  }
}

/** Neutral plaster/concrete grain (multiplies the material colour). */
export const grainTex = () =>
  tex('grain', () =>
    canvasTex(256, 256, (c, r) => {
      c.fillStyle = '#e8e8e8'
      c.fillRect(0, 0, 256, 256)
      blotches(c, r, 256, 256, 18, '90,85,78', 0.16, 70)
      blotches(c, r, 256, 256, 10, '255,255,255', 0.12, 50)
      speckle(c, r, 256, 256, 5000, '#555', '#fff', 2)
    }, 3),
  )

/** Grimy, flaking plaster for the PG: grain plus darker damp patches and bare spots. */
export const grimeTex = () =>
  tex('grime', () =>
    canvasTex(256, 256, (c, r) => {
      c.fillStyle = '#e6e3dc'
      c.fillRect(0, 0, 256, 256)
      blotches(c, r, 256, 256, 26, '70,62,50', 0.22, 60)
      blotches(c, r, 256, 256, 8, '40,48,38', 0.18, 40)
      // flaking spots: lighter cement showing through with a dark rim
      for (let i = 0; i < 14; i++) {
        const x = r() * 256
        const y = r() * 256
        c.beginPath()
        const n = 9
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2
          const rr = 4 + r() * 10
          c.lineTo(x + Math.cos(a) * rr * 1.4, y + Math.sin(a) * rr)
        }
        c.closePath()
        c.fillStyle = 'rgba(190,185,175,0.9)'
        c.strokeStyle = 'rgba(60,50,40,0.5)'
        c.lineWidth = 1
        c.fill()
        c.stroke()
      }
      speckle(c, r, 256, 256, 6000, '#444', '#fff', 2)
    }, 7),
  )

/** Vertical damp streaks with alpha, for stain decals under slabs and sills. */
export const streakTex = () =>
  tex('streak', () =>
    canvasTex(128, 256, (c, r) => {
      c.clearRect(0, 0, 128, 256)
      for (let i = 0; i < 26; i++) {
        const x = r() * 128
        const w = 3 + r() * 14
        const len = 80 + r() * 176
        const g = c.createLinearGradient(0, 0, 0, len)
        const a = 0.25 + r() * 0.5
        g.addColorStop(0, `rgba(30,26,20,${a})`)
        g.addColorStop(0.6, `rgba(30,26,20,${a * 0.4})`)
        g.addColorStop(1, 'rgba(30,26,20,0)')
        c.fillStyle = g
        c.fillRect(x, 0, w, len)
      }
      // a soft band at the top edge
      const g = c.createLinearGradient(0, 0, 0, 40)
      g.addColorStop(0, 'rgba(30,26,20,0.55)')
      g.addColorStop(1, 'rgba(30,26,20,0)')
      c.fillStyle = g
      c.fillRect(0, 0, 128, 40)
    }, 11),
  )

export const brickTex = () =>
  tex('brick', () =>
    canvasTex(256, 256, (c, r) => {
      c.fillStyle = '#b9b2a4'
      c.fillRect(0, 0, 256, 256)
      const rows = 8
      const bh = 256 / rows
      for (let row = 0; row < rows; row++) {
        const off = row % 2 ? 32 : 0
        for (let k = -1; k < 5; k++) {
          const x = k * 64 + off
          const t = r()
          c.fillStyle = `rgb(${150 + t * 50},${62 + t * 30},${44 + t * 20})`
          c.fillRect(x + 2, row * bh + 2, 60, bh - 4)
        }
      }
      speckle(c, r, 256, 256, 4000, '#3a1c10', '#e7b08c', 2)
    }, 5),
  )

export const woodTex = () =>
  tex('wood', () =>
    canvasTex(256, 256, (c, r) => {
      c.fillStyle = '#9a6a43'
      c.fillRect(0, 0, 256, 256)
      for (let i = 0; i < 90; i++) {
        const x = r() * 256
        c.strokeStyle = r() < 0.5 ? 'rgba(70,40,20,0.35)' : 'rgba(200,150,100,0.25)'
        c.lineWidth = 0.5 + r() * 2
        c.beginPath()
        c.moveTo(x, 0)
        for (let y = 0; y <= 256; y += 16) c.lineTo(x + Math.sin(y * 0.05 + i) * 2 * r(), y)
        c.stroke()
      }
    }, 9),
  )

export const stoneTex = () =>
  tex('stone', () =>
    canvasTex(256, 256, (c, r) => {
      c.fillStyle = '#4a443c'
      c.fillRect(0, 0, 256, 256)
      let y = 0
      while (y < 256) {
        const h = 18 + Math.floor(r() * 26)
        let x = -Math.floor(r() * 40)
        while (x < 256) {
          const w = 30 + Math.floor(r() * 60)
          const t = r()
          c.fillStyle = `rgb(${150 + t * 55},${138 + t * 50},${118 + t * 45})`
          c.fillRect(x + 1.5, y + 1.5, w - 3, Math.min(h, 256 - y) - 3)
          x += w
        }
        y += h
      }
      speckle(c, r, 256, 256, 5000, '#222', '#fff', 2)
    }, 13),
  )

export const grassTex = () =>
  tex('grass', () =>
    canvasTex(256, 256, (c, r) => {
      c.fillStyle = '#4f7a35'
      c.fillRect(0, 0, 256, 256)
      blotches(c, r, 256, 256, 20, '120,150,60', 0.25, 50)
      for (let i = 0; i < 4000; i++) {
        c.strokeStyle = r() < 0.5 ? 'rgba(30,60,20,0.35)' : 'rgba(150,190,90,0.3)'
        const x = r() * 256
        const y = r() * 256
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + (r() - 0.5) * 3, y - 3 - r() * 4)
        c.stroke()
      }
    }, 17),
  )

export const soilTex = () =>
  tex('soil', () =>
    canvasTex(256, 256, (c, r) => {
      c.fillStyle = '#8a6a4c'
      c.fillRect(0, 0, 256, 256)
      blotches(c, r, 256, 256, 24, '60,42,28', 0.3, 60)
      blotches(c, r, 256, 256, 12, '170,140,100', 0.25, 40)
      speckle(c, r, 256, 256, 7000, '#2e2016', '#d8c2a0', 3)
    }, 19),
  )

export const paverTex = () =>
  tex('paver', () =>
    canvasTex(256, 256, (c, r) => {
      c.fillStyle = '#5c5650'
      c.fillRect(0, 0, 256, 256)
      for (let row = 0; row < 8; row++)
        for (let k = -1; k < 5; k++) {
          const t = r()
          c.fillStyle = `rgb(${148 + t * 30},${140 + t * 28},${130 + t * 26})`
          c.fillRect(k * 64 + (row % 2 ? 32 : 0) + 1.5, row * 32 + 1.5, 61, 29)
        }
      speckle(c, r, 256, 256, 3000, '#333', '#fff', 2)
    }, 23),
  )

/** Corrugated sheet ridges (vertical stripes). */
export const corrugTex = () =>
  tex('corrug', () =>
    canvasTex(64, 64, (c) => {
      const g = c.createLinearGradient(0, 0, 64, 0)
      for (let i = 0; i <= 4; i++) {
        g.addColorStop(i / 4, '#f0f0f0')
        if (i < 4) g.addColorStop(i / 4 + 0.125, '#8a8a8a')
      }
      c.fillStyle = g
      c.fillRect(0, 0, 64, 64)
    }, 29),
  )

/** Shade-net weave with alpha. */
export const netTex = () =>
  tex('net', () =>
    canvasTex(64, 64, (c) => {
      c.clearRect(0, 0, 64, 64)
      c.strokeStyle = 'rgba(255,255,255,0.95)'
      c.lineWidth = 2.2
      for (let i = 0; i < 64; i += 6) {
        c.beginPath()
        c.moveTo(i, 0)
        c.lineTo(i, 64)
        c.moveTo(0, i)
        c.lineTo(64, i)
        c.stroke()
      }
    }, 31),
  )

/** Tyre tread blocks around the circumference (lathe UV: u around, v across). */
export const treadTex = () =>
  tex('tread', () =>
    canvasTex(512, 64, (c) => {
      c.fillStyle = '#6a6a6a'
      c.fillRect(0, 0, 512, 64)
      c.fillStyle = '#1c1c1c'
      const blocks = 48
      for (let i = 0; i < blocks; i++) {
        const x = (i / blocks) * 512
        c.fillRect(x, 14, 512 / blocks - 3, 15)
        c.fillRect(x + 5, 33, 512 / blocks - 3, 15)
      }
      c.fillStyle = '#2a2a2a'
      c.fillRect(0, 0, 512, 10)
      c.fillRect(0, 54, 512, 10)
    }, 37, false),
  )

/* ------------------------------------------------------------------ */
/* Materials                                                           */
/* ------------------------------------------------------------------ */

interface MatDef {
  make: () => THREE.Material
  /** world-UV scale (texture repeats every 1/uv units) */
  uv?: number
  /** receives the vehicle environment map */
  env?: number
  /** does not cast shadows */
  noShadow?: boolean
}

const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p)

export const MAT_DEFS: Record<string, MatDef> = {
  // generic vertex-coloured surfaces
  vc: { make: () => std({ vertexColors: true, roughness: 0.82 }) },
  vcDouble: { make: () => std({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }) },
  vcSoft: { make: () => std({ vertexColors: true, roughness: 0.95 }) }, // fabric, foliage
  vcGloss: { make: () => std({ vertexColors: true, roughness: 0.35, metalness: 0.1 }), env: 0.6 }, // plastics, painted steel
  vcMetal: { make: () => std({ vertexColors: true, roughness: 0.42, metalness: 0.65 }), env: 0.8 },
  glow: { make: () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), noShadow: true },
  /** soft interior glow (warm windows): lit-looking but not blown out */
  lit: { make: () => new THREE.MeshBasicMaterial({ vertexColors: true }), noShadow: true },
  chrome: { make: () => std({ color: '#f2f3f5', metalness: 1, roughness: 0.1 }), env: 1.1 },
  alloy: { make: () => std({ color: '#b9bec4', metalness: 0.9, roughness: 0.28 }), env: 0.9 },
  darkAlloy: { make: () => std({ color: '#3a3d42', metalness: 0.85, roughness: 0.3 }), env: 0.8 },
  glass: {
    make: () => std({ color: '#0a1015', metalness: 0.35, roughness: 0.04, transparent: true, opacity: 0.87 }),
    env: 0.9,
    noShadow: true,
  },
  glassClear: {
    make: () => std({ color: '#9fb4bf', metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.32, depthWrite: false }),
    env: 1,
    noShadow: true,
  },
  /** building glazing: opaque, reflective */
  glassB: { make: () => std({ color: '#26343e', metalness: 0.55, roughness: 0.08 }), env: 1.0 },
  tyre: {
    make: () => {
      const t = treadTex()
      return std({ color: '#2a2a2c', roughness: 0.9, map: t, bumpMap: t, bumpScale: 1.5 })
    },
  },
  // architecture (world-UV textured)
  plasterPG: { make: () => std({ color: '#d9bf86', roughness: 0.95, map: grimeTex(), bumpMap: grimeTex(), bumpScale: 0.6 }), uv: 0.22 },
  plasterPG2: { make: () => std({ color: '#c9d6cf', roughness: 0.95, map: grimeTex(), bumpMap: grimeTex(), bumpScale: 0.6 }), uv: 0.3 },
  plaster: { make: () => std({ vertexColors: true, roughness: 0.9, map: grainTex(), bumpMap: grainTex(), bumpScale: 0.3 }), uv: 0.18 },
  concrete: { make: () => std({ color: '#a29d94', roughness: 0.92, map: grainTex(), bumpMap: grainTex(), bumpScale: 0.8 }), uv: 0.35 },
  brick: { make: () => std({ color: '#ffffff', roughness: 0.92, map: brickTex(), bumpMap: brickTex(), bumpScale: 1 }), uv: 1.5 },
  stone: { make: () => std({ color: '#ffffff', roughness: 0.85, map: stoneTex(), bumpMap: stoneTex(), bumpScale: 1.2 }), uv: 0.45 },
  wood: { make: () => std({ color: '#ffffff', roughness: 0.6, map: woodTex() }), uv: 0.7 },
  grass: { make: () => std({ color: '#ffffff', roughness: 1, map: grassTex() }), uv: 0.3 },
  soil: { make: () => std({ color: '#ffffff', roughness: 1, map: soilTex(), bumpMap: soilTex(), bumpScale: 1 }), uv: 0.25 },
  paver: { make: () => std({ color: '#ffffff', roughness: 0.9, map: paverTex() }), uv: 0.9 },
  tin: { make: () => std({ vertexColors: true, roughness: 0.55, metalness: 0.5, map: corrugTex(), bumpMap: corrugTex(), bumpScale: 2 }), uv: 2.2, env: 0.5 },
  net: {
    make: () =>
      std({ color: '#2f7a44', roughness: 0.9, alphaMap: netTex(), transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
    uv: 6,
    noShadow: true,
  },
  stain: {
    make: () =>
      std({
        color: '#ffffff',
        map: streakTex(),
        transparent: true,
        depthWrite: false,
        roughness: 1,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    noShadow: true,
  },
}

const matCache = new Map<string, THREE.Material>()
let ENV: THREE.Texture | null = null

export function getMat(key: string): THREE.Material {
  let m = matCache.get(key)
  if (m) return m
  const def = MAT_DEFS[key]
  if (!def) throw new Error(`kit: unknown material ${key}`)
  m = def.make()
  if (def.env && ENV) {
    ;(m as THREE.MeshStandardMaterial).envMap = ENV
    ;(m as THREE.MeshStandardMaterial).envMapIntensity = def.env
  }
  matCache.set(key, m)
  return m
}

/** Register an ad-hoc material (e.g. a car paint) under a key. */
export function defineMat(key: string, def: MatDef) {
  if (!MAT_DEFS[key]) MAT_DEFS[key] = def
}

export function castsShadow(key: string) {
  return !MAT_DEFS[key]?.noShadow
}

/** Car paint: clearcoated physical material (body panels only). */
export function paintKey(color: string, opts: { metal?: number; rough?: number; coat?: number; matte?: boolean } = {}) {
  const key = `paint:${color}:${opts.matte ? 'm' : 'g'}:${opts.metal ?? 0.45}`
  defineMat(key, {
    make: () =>
      opts.matte
        ? std({ color, roughness: opts.rough ?? 0.7, metalness: opts.metal ?? 0.05 })
        : new THREE.MeshPhysicalMaterial({
            color,
            metalness: opts.metal ?? 0.45,
            roughness: opts.rough ?? 0.32,
            clearcoat: opts.coat ?? 1,
            clearcoatRoughness: 0.06,
          }),
    env: opts.matte ? 0.3 : 1,
  })
  return key
}

/**
 * A small outdoor environment (warm sky, dark ground, two soft boxes) baked once with PMREM and given to
 * paint, chrome and glass materials so they have something to reflect even without a scene environment.
 */
export function ensureEnv(gl: THREE.WebGLRenderer) {
  if (ENV) return ENV
  const scene = new THREE.Scene()
  const sky = new THREE.SphereGeometry(50, 32, 16)
  const col = new Float32Array(sky.attributes.position.count * 3)
  const top = new THREE.Color('#9fb6cf')
  const hor = new THREE.Color('#f3d2b0')
  const gnd = new THREE.Color('#3a3430')
  const c = new THREE.Color()
  for (let i = 0; i < sky.attributes.position.count; i++) {
    const y = sky.attributes.position.getY(i) / 50
    if (y > 0) c.copy(hor).lerp(top, Math.pow(y, 0.6))
    else c.copy(hor).lerp(gnd, Math.min(1, -y * 6))
    col.set([c.r, c.g, c.b], i * 3)
  }
  sky.setAttribute('color', new THREE.BufferAttribute(col, 3))
  scene.add(new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })))
  const box = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.6, 3.2) })
  const p1 = new THREE.Mesh(new THREE.PlaneGeometry(30, 8), box)
  p1.position.set(0, 30, -10)
  p1.lookAt(0, 0, 0)
  scene.add(p1)
  const p2 = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5, 4) }))
  p2.position.set(-30, 18, 20)
  p2.lookAt(0, 0, 0)
  scene.add(p2)
  const pm = new THREE.PMREMGenerator(gl)
  const rt = pm.fromScene(scene, 0.02)
  pm.dispose()
  sky.dispose()
  ENV = rt.texture
  for (const [key, m] of matCache) {
    const def = MAT_DEFS[key]
    if (def?.env) {
      ;(m as THREE.MeshStandardMaterial).envMap = ENV
      ;(m as THREE.MeshStandardMaterial).envMapIntensity = def.env
      m.needsUpdate = true
    }
  }
  return ENV
}

/* ------------------------------------------------------------------ */
/* Wheels                                                              */
/* ------------------------------------------------------------------ */

export type RimStyle = 'multi' | 'alloy5' | 'steel' | 'scooter' | 'spoke'

/**
 * Wheel at the origin, axle along x, the "show" face toward +x. Returns tyre (rubber) and rim parts.
 * r = outer tyre radius, w = tyre width.
 */
export function wheelParts(r: number, w: number, style: RimStyle, rimKey = 'alloy') {
  const k = new Kit()
  const ri = style === 'spoke' ? r * 0.82 : style === 'scooter' ? r * 0.6 : r * 0.68
  // tyre: lathe around y, then turned so the axle is x
  const hw = w / 2
  const prof = [
    new THREE.Vector2(ri, -hw * 0.9),
    new THREE.Vector2(r - w * 0.18, -hw),
    new THREE.Vector2(r - w * 0.04, -hw * 0.82),
    new THREE.Vector2(r, -hw * 0.5),
    new THREE.Vector2(r, hw * 0.5),
    new THREE.Vector2(r - w * 0.04, hw * 0.82),
    new THREE.Vector2(r - w * 0.18, hw),
    new THREE.Vector2(ri, hw * 0.9),
  ]
  const lathe = new THREE.LatheGeometry(prof, 28)
  k.add('tyre', lathe, [0, 0, 0], [0, 0, -Math.PI / 2])
  const R = (key: string) => (key === 'rim' ? rimKey : key)
  const face = hw * 0.55 // rim face plane (outer side)
  if (style === 'spoke') {
    k.add(R('rim'), new THREE.TorusGeometry(ri, w * 0.12, 6, 28), [0, 0, 0], [0, Math.PI / 2, 0])
    k.cyl(R('rim'), 0.06, 0.06, w * 0.9, [0, 0, 0], undefined, [0, 0, Math.PI / 2], 10)
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      const side = i % 2 ? 1 : -1
      k.rod(R('rim'), [side * w * 0.3, Math.cos(a + 0.2) * 0.05, Math.sin(a + 0.2) * 0.05], [0, Math.cos(a) * ri, Math.sin(a) * ri], 0.006, undefined, 3)
    }
  } else {
    // barrel + face disc
    k.cyl(R('rim'), ri, ri, w * 0.82, [0, 0, 0], undefined, [0, 0, Math.PI / 2], 24, true)
    k.cyl('darkAlloy', ri * 0.96, ri * 0.96, 0.01, [face - 0.03, 0, 0], undefined, [0, 0, Math.PI / 2], 20)
    k.add(R('rim'), new THREE.TorusGeometry(ri * 0.97, Math.max(0.012, r * 0.03), 5, 24), [face, 0, 0], [0, Math.PI / 2, 0])
    const n = style === 'multi' ? 10 : style === 'alloy5' ? 5 : style === 'scooter' ? 5 : 8
    const sw = style === 'multi' ? ri * 0.1 : style === 'steel' ? ri * 0.16 : ri * 0.2
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      if (style === 'steel') {
        // round vent holes look: dark dots on a flat disc
        k.cyl('darkAlloy', ri * 0.14, ri * 0.14, 0.012, [face + 0.004, Math.cos(a) * ri * 0.6, Math.sin(a) * ri * 0.6], undefined, [0, 0, Math.PI / 2], 8)
      } else {
        k.box(R('rim'), [0.025, ri * 0.8, sw], [face, Math.cos(a) * ri * 0.5, Math.sin(a) * ri * 0.5], undefined, [a, 0, 0])
      }
    }
    if (style === 'steel') k.cyl(R('rim'), ri * 0.92, ri * 0.92, 0.012, [face - 0.006, 0, 0], undefined, [0, 0, Math.PI / 2], 20)
    k.cyl(R('rim'), ri * 0.22, ri * 0.24, 0.05, [face + 0.01, 0, 0], undefined, [0, 0, Math.PI / 2], 12)
    // brake disc glimpsed through the spokes
    if (style === 'multi' || style === 'alloy5') k.cyl('darkAlloy', ri * 0.75, ri * 0.75, 0.025, [face - 0.08, 0, 0], undefined, [0, 0, Math.PI / 2], 20)
  }
  return k.build()
}

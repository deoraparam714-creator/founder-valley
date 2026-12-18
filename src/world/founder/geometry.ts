/**
 * Geometry toolkit for the procedural founder: lofted superellipse sections (torso, limbs, head, shoes),
 * surface-conforming patches (lapels, plackets, pockets) and small helpers. Everything is built once and cached.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** One cross-section. `s` is the position along the loft axis; `a`/`b` the half-depth toward +/- side; `off` shifts the centre. */
export interface Ring {
  s: number
  rx: number
  a: number
  b: number
  off: number
  ox: number
}

export const ring = (s: number, rx: number, a: number, b = a, off = 0, ox = 0): Ring => ({ s, rx, a, b, off, ox })

export interface LoftOpts {
  seg?: number
  /** superellipse exponent: 2 = ellipse, higher = boxier */
  n?: number
  /** 'y': sections in the XZ plane stacked along y (a = +z side). 'z': sections in XY stacked along z (a = +y side). */
  axis?: 'y' | 'z'
  capStart?: boolean
  capEnd?: boolean
  /** add/subtract per-vertex displacement; p is writable. ang: 0 = +x, PI/2 = front (+z / +y) */
  perturb?: (p: THREE.Vector3, ang: number, ringIndex: number, r: Ring) => void
  /** extra radial inflation of every ring */
  inflate?: number
}

const spow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e)

export function ringPoint(r: Ring, ang: number, n: number, axis: 'y' | 'z', out: THREE.Vector3, inflate = 0) {
  const c = Math.cos(ang)
  const s = Math.sin(ang)
  const e = 2 / n
  const x = r.ox + (r.rx + inflate) * spow(c, e)
  const d = (s >= 0 ? r.a : r.b) + inflate
  const w = r.off + d * spow(s, e)
  if (axis === 'y') out.set(x, r.s, w)
  else out.set(x, w, r.s)
  return out
}

/** Smoothly subdivide a ring list (Catmull-Rom on every field) for nicer silhouettes from few control rings. */
export function smoothRings(rings: Ring[], sub = 2): Ring[] {
  if (rings.length < 3 || sub < 2) return rings
  const out: Ring[] = []
  const keys: (keyof Ring)[] = ['s', 'rx', 'a', 'b', 'off', 'ox']
  for (let i = 0; i < rings.length - 1; i++) {
    const p0 = rings[Math.max(0, i - 1)]
    const p1 = rings[i]
    const p2 = rings[i + 1]
    const p3 = rings[Math.min(rings.length - 1, i + 2)]
    for (let k = 0; k < sub; k++) {
      const t = k / sub
      const t2 = t * t
      const t3 = t2 * t
      const r = {} as Ring
      for (const key of keys) {
        const v0 = p0[key]
        const v1 = p1[key]
        const v2 = p2[key]
        const v3 = p3[key]
        r[key] = 0.5 * (2 * v1 + (-v0 + v2) * t + (2 * v0 - 5 * v1 + 4 * v2 - v3) * t2 + (-v0 + 3 * v1 - 3 * v2 + v3) * t3)
      }
      out.push(r)
    }
  }
  out.push(rings[rings.length - 1])
  return out
}

/** Add a rounded dome after the last ring (or before the first if `atStart`). */
export function dome(rings: Ring[], len: number, steps = 3, atStart = false): Ring[] {
  const base = atStart ? rings[0] : rings[rings.length - 1]
  const dir = atStart ? -Math.sign(rings[1].s - rings[0].s) : Math.sign(base.s - rings[rings.length - 2].s)
  const extra: Ring[] = []
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const ang = t * Math.PI * 0.5
    const k = Math.max(0.04, Math.cos(ang))
    extra.push({ ...base, s: base.s + dir * len * Math.sin(ang), rx: base.rx * k, a: base.a * k, b: base.b * k })
  }
  return atStart ? [...extra.reverse(), ...rings] : [...rings, ...extra]
}

const _p = new THREE.Vector3()

export function loft(rings: Ring[], opts: LoftOpts = {}): THREE.BufferGeometry {
  const seg = opts.seg ?? 16
  const n = opts.n ?? 2
  const axis = opts.axis ?? 'y'
  const inflate = opts.inflate ?? 0
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const R = rings.length
  // arc-length v so textures don't stretch
  const vs: number[] = [0]
  for (let j = 1; j < R; j++) vs.push(vs[j - 1] + Math.abs(rings[j].s - rings[j - 1].s))
  const vMax = vs[R - 1] || 1
  for (let j = 0; j < R; j++) {
    for (let i = 0; i <= seg; i++) {
      const ang = (i / seg) * Math.PI * 2
      ringPoint(rings[j], ang, n, axis, _p, inflate)
      opts.perturb?.(_p, ang, j, rings[j])
      pos.push(_p.x, _p.y, _p.z)
      uv.push(i / seg, vs[j] / vMax)
    }
  }
  const row = seg + 1
  for (let j = 0; j < R - 1; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * row + i
      const b = a + 1
      const c = a + row
      const d = c + 1
      idx.push(a, c, b, b, c, d)
    }
  }
  const addCap = (j: number, flip: boolean) => {
    const r = rings[j]
    const ci = pos.length / 3
    if (axis === 'y') pos.push(r.ox, r.s, r.off)
    else pos.push(r.ox, r.off, r.s)
    uv.push(0.5, vs[j] / vMax)
    for (let i = 0; i < seg; i++) {
      const a = j * row + i
      if (flip) idx.push(ci, a + 1, a)
      else idx.push(ci, a, a + 1)
    }
  }
  if (opts.capStart) addCap(0, false)
  if (opts.capEnd) addCap(R - 1, true)

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  orientOutward(g, rings, axis, row)
  fixSeam(g, R, row)
  return g
}

/** Make sure normals point away from the section centre; flips winding if needed. */
function orientOutward(g: THREE.BufferGeometry, rings: Ring[], axis: 'y' | 'z', row: number) {
  const j = Math.floor(rings.length / 2)
  const vi = j * row // angle 0 -> +x side
  const nrm = g.getAttribute('normal')
  if (nrm.getX(vi) < 0) {
    const index = g.getIndex()!
    const arr = index.array as Uint16Array | Uint32Array
    for (let i = 0; i < arr.length; i += 3) {
      const t = arr[i + 1]
      arr[i + 1] = arr[i + 2]
      arr[i + 2] = t
    }
    index.needsUpdate = true
    g.computeVertexNormals()
  }
  void axis
}

function fixSeam(g: THREE.BufferGeometry, R: number, row: number) {
  const nrm = g.getAttribute('normal') as THREE.BufferAttribute
  for (let j = 0; j < R; j++) {
    const a = j * row
    const b = a + row - 1
    const x = nrm.getX(a) + nrm.getX(b)
    const y = nrm.getY(a) + nrm.getY(b)
    const z = nrm.getZ(a) + nrm.getZ(b)
    const l = Math.hypot(x, y, z) || 1
    nrm.setXYZ(a, x / l, y / l, z / l)
    nrm.setXYZ(b, x / l, y / l, z / l)
  }
}

/** Interpolated lookup into a ring list (for placing details on a surface). */
export class RingTable {
  rings: Ring[]
  n: number
  constructor(rings: Ring[], n = 2) {
    this.rings = [...rings].sort((p, q) => p.s - q.s)
    this.n = n
  }
  at(s: number): Ring {
    const rs = this.rings
    if (s <= rs[0].s) return rs[0]
    if (s >= rs[rs.length - 1].s) return rs[rs.length - 1]
    let i = 0
    while (rs[i + 1].s < s) i++
    const p = rs[i]
    const q = rs[i + 1]
    const t = (s - p.s) / (q.s - p.s || 1)
    const L = (u: number, v: number) => u + (v - u) * t
    return { s, rx: L(p.rx, q.rx), a: L(p.a, q.a), b: L(p.b, q.b), off: L(p.off, q.off), ox: L(p.ox, q.ox) }
  }
  /** surface depth on the + side (front) at lateral x */
  front(x: number, s: number, inflate = 0) {
    const r = this.at(s)
    const rx = r.rx + inflate
    const u = Math.min(1, Math.abs(x - r.ox) / rx)
    return r.off + (r.a + inflate) * Math.pow(Math.max(0, 1 - Math.pow(u, this.n)), 1 / this.n)
  }
  back(x: number, s: number, inflate = 0) {
    const r = this.at(s)
    const rx = r.rx + inflate
    const u = Math.min(1, Math.abs(x - r.ox) / rx)
    return r.off - (r.b + inflate) * Math.pow(Math.max(0, 1 - Math.pow(u, this.n)), 1 / this.n)
  }
}

/**
 * A grid that hugs the front (or back) of a RingTable surface between x = xa(s)..xb(s), s0..s1.
 * Axis 'y' tables only. `lift(u,v)` adds extra outward offset (e.g. for raised lapels).
 */
export function surfacePatch(
  t: RingTable,
  s0: number,
  s1: number,
  xa: (s: number) => number,
  xb: (s: number) => number,
  offset: number,
  opts: { rows?: number; cols?: number; back?: boolean; inflate?: number; lift?: (u: number, v: number) => number } = {},
): THREE.BufferGeometry {
  const rows = opts.rows ?? 8
  const cols = opts.cols ?? 6
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let j = 0; j <= rows; j++) {
    const v = j / rows
    const s = s0 + (s1 - s0) * v
    const a = xa(s)
    const b = xb(s)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols
      const x = a + (b - a) * u
      const extra = offset + (opts.lift ? opts.lift(u, v) : 0)
      const z = opts.back ? t.back(x, s, opts.inflate ?? 0) - extra : t.front(x, s, opts.inflate ?? 0) + extra
      pos.push(x, s, z)
      uv.push(u, v)
    }
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i
      const b = a + 1
      const c = a + cols + 1
      const d = c + 1
      idx.push(a, b, c, b, d, c)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  // face outward (+z for front, -z for back)
  const nz = g.getAttribute('normal').getZ(Math.floor(pos.length / 6))
  if ((nz < 0) !== !!opts.back) flipWinding(g)
  return g
}

export function flipWinding(g: THREE.BufferGeometry) {
  const index = g.getIndex()!
  const arr = index.array as Uint16Array | Uint32Array
  for (let i = 0; i < arr.length; i += 3) {
    const t = arr[i + 1]
    arr[i + 1] = arr[i + 2]
    arr[i + 2] = t
  }
  index.needsUpdate = true
  g.computeVertexNormals()
  return g
}

/** Mirror across x (left <-> right) keeping faces outward. */
export function mirrorX(g: THREE.BufferGeometry) {
  const m = g.clone()
  m.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1))
  return flipWinding(m)
}

/** Ensure the attribute set is position/normal/uv and indexed, so mergeGeometries accepts it. */
export function normalize(g: THREE.BufferGeometry) {
  let h = g
  for (const name of Object.keys(h.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') h.deleteAttribute(name)
  if (!h.getAttribute('uv')) {
    const n = h.getAttribute('position').count
    h.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2))
  }
  if (!h.getAttribute('normal')) h.computeVertexNormals()
  if (!h.getIndex()) {
    const n = h.getAttribute('position').count
    const idx = new Array(n)
    for (let i = 0; i < n; i++) idx[i] = i
    h = h.clone()
    h.setIndex(idx)
  }
  h.morphAttributes = {}
  return h
}

export function merge(geoms: THREE.BufferGeometry[]) {
  if (geoms.length === 1) return normalize(geoms[0])
  const g = mergeGeometries(geoms.map(normalize), false)
  if (!g) throw new Error('founder: merge failed')
  return g
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _s = new THREE.Vector3()
const _t = new THREE.Vector3()
/** Transform a geometry in place: translate, rotate (euler XYZ), scale. Returns it for chaining. */
export function xf(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _q.setFromEuler(_e.set(rx, ry, rz))
  _m.compose(_t.set(x, y, z), _q, _s.set(sx, sy, sz))
  g.applyMatrix4(_m)
  if (sx * sy * sz < 0) flipWinding(g)
  return g
}

/** A tube through points (for straps, drawstrings, cables). */
export function tube(points: [number, number, number][], r: number, segs = 16, radial = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  return new THREE.TubeGeometry(curve, segs, r, radial, false)
}

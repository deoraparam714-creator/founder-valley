/**
 * Batch: a lean geometry builder for the city. Primitives are written straight into growable typed arrays
 * (no THREE.BufferGeometry per part), then handed to the GPU as ONE indexed geometry for the uber material
 * (cityMat.ts): a whole 64 m chunk of shopfronts, lamps and carts costs a single draw call.
 *
 * Per vertex: position (f32×3), normal (i8×4, normalized), aUv (f32×2, in texture tiles), aCol (u8×4: sRGB tint +
 * material id from MAT in cityMat.ts). The material id picks the texture layer, roughness, metalness and how the
 * part glows at night, so one material renders plaster, glass, signs, bulbs and shutters alike.
 */
import * as THREE from 'three'

export type Tint = number | string | readonly [number, number, number]

/** Box faces: +x, -x, +y, -y, +z, -z. Default skips -y (nobody looks under a building). */
export const F_PX = 1
export const F_NX = 2
export const F_PY = 4
export const F_NY = 8
export const F_PZ = 16
export const F_NZ = 32
export const F_ALL = 63
export const F_NOBOTTOM = F_ALL & ~F_NY

export interface BoxOpts {
  rx?: number
  ry?: number
  rz?: number
  /** world units per texture tile (default 2), or [u, v] units per tile; 0 = 0..1 per face */
  uv?: number | readonly [number, number]
  uOff?: number
  vOff?: number
  faces?: number
}

const tintCache = new Map<string | number, [number, number, number]>()
const _c = new THREE.Color()
/** sRGB bytes of a colour (cached). */
export function rgb(t: Tint): [number, number, number] {
  if (Array.isArray(t)) return t as [number, number, number]
  const key = t as string | number
  let v = tintCache.get(key)
  if (!v) {
    _c.set(key as THREE.ColorRepresentation)
    // THREE.Color stores linear; we keep sRGB bytes (better precision in the darks)
    const s = _c.clone().convertLinearToSRGB()
    v = [Math.round(s.r * 255), Math.round(s.g * 255), Math.round(s.b * 255)]
    tintCache.set(key, v)
  }
  return v
}

/** Scale a tint (sRGB bytes) by k, clamped. */
export function shade(t: Tint, k: number): [number, number, number] {
  const c = rgb(t)
  return [Math.min(255, Math.round(c[0] * k)), Math.min(255, Math.round(c[1] * k)), Math.min(255, Math.round(c[2] * k))]
}
/** Mix two tints (sRGB bytes). */
export function mix(a: Tint, b: Tint, t: number): [number, number, number] {
  const x = rgb(a)
  const y = rgb(b)
  return [Math.round(x[0] + (y[0] - x[0]) * t), Math.round(x[1] + (y[1] - x[1]) * t), Math.round(x[2] + (y[2] - x[2]) * t)]
}

// box corner tables: for each face, normal + 4 corners (as signs of half extents) + the axes for u/v
const FACES: { n: [number, number, number]; c: [number, number, number][]; u: 0 | 1 | 2; v: 0 | 1 | 2; bit: number }[] = [
  { bit: F_PX, n: [1, 0, 0], c: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], u: 2, v: 1 },
  { bit: F_NX, n: [-1, 0, 0], c: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], u: 2, v: 1 },
  { bit: F_PY, n: [0, 1, 0], c: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], u: 0, v: 2 },
  { bit: F_NY, n: [0, -1, 0], c: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]], u: 0, v: 2 },
  { bit: F_PZ, n: [0, 0, 1], c: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], u: 0, v: 1 },
  { bit: F_NZ, n: [0, 0, -1], c: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], u: 0, v: 1 },
]

export class Batch {
  private p = new Float32Array(3 * 4096)
  private n = new Int8Array(4 * 4096)
  private t = new Float32Array(2 * 4096)
  private c = new Uint8Array(4 * 4096)
  private ix = new Uint32Array(6 * 4096)
  vCount = 0
  iCount = 0

  // current transform: rotation matrix (row-major 3x3) + translation
  private m = [1, 0, 0, 0, 1, 0, 0, 0, 1]
  private tx = 0
  private ty = 0
  private tz = 0
  // optional parent transform (push/pop): rotation about y + translation
  private py = 0
  private pcos = 1
  private psin = 0
  private px = 0
  private pyy = 0
  private pz = 0

  private grow(nv: number, ni: number) {
    if (this.vCount + nv > this.p.length / 3) {
      let cap = this.p.length / 3
      while (cap < this.vCount + nv) cap *= 2
      const p = new Float32Array(cap * 3)
      p.set(this.p)
      this.p = p
      const n = new Int8Array(cap * 4)
      n.set(this.n)
      this.n = n
      const t = new Float32Array(cap * 2)
      t.set(this.t)
      this.t = t
      const c = new Uint8Array(cap * 4)
      c.set(this.c)
      this.c = c
    }
    if (this.iCount + ni > this.ix.length) {
      let cap = this.ix.length
      while (cap < this.iCount + ni) cap *= 2
      const ix = new Uint32Array(cap)
      ix.set(this.ix)
      this.ix = ix
    }
  }

  /** Place everything that follows inside a frame rotated `ry` about y and moved to (x, y, z). */
  frame(x: number, y: number, z: number, ry = 0) {
    this.px = x
    this.pyy = y
    this.pz = z
    this.py = ry
    this.pcos = Math.cos(ry)
    this.psin = Math.sin(ry)
    return this
  }
  /** Back to world space. */
  unframe() {
    return this.frame(0, 0, 0, 0)
  }

  private setRot(rx: number, ry: number, rz: number) {
    // Euler XYZ (THREE default): R = Rx * Ry * Rz
    const a = Math.cos(rx), b = Math.sin(rx)
    const c = Math.cos(ry), d = Math.sin(ry)
    const e = Math.cos(rz), f = Math.sin(rz)
    const ae = a * e, af = a * f, be = b * e, bf = b * f
    const m = this.m
    m[0] = c * e
    m[1] = -c * f
    m[2] = d
    m[3] = af + be * d
    m[4] = ae - bf * d
    m[5] = -b * c
    m[6] = bf - ae * d
    m[7] = be + af * d
    m[8] = a * c
  }

  /** Write one vertex (local coords through the current transform). */
  private vtx(lx: number, ly: number, lz: number, nx: number, ny: number, nz: number, u: number, v: number, mat: number, col: readonly [number, number, number]) {
    const m = this.m
    let x = m[0] * lx + m[1] * ly + m[2] * lz + this.tx
    const y = m[3] * lx + m[4] * ly + m[5] * lz + this.ty
    let z = m[6] * lx + m[7] * ly + m[8] * lz + this.tz
    let qx = m[0] * nx + m[1] * ny + m[2] * nz
    const qy = m[3] * nx + m[4] * ny + m[5] * nz
    let qz = m[6] * nx + m[7] * ny + m[8] * nz
    if (this.py !== 0) {
      const cx = this.pcos * x + this.psin * z
      const cz = -this.psin * x + this.pcos * z
      x = cx
      z = cz
      const rx = this.pcos * qx + this.psin * qz
      const rz = -this.psin * qx + this.pcos * qz
      qx = rx
      qz = rz
    }
    const i = this.vCount++
    this.p[i * 3] = x + this.px
    this.p[i * 3 + 1] = y + this.pyy
    this.p[i * 3 + 2] = z + this.pz
    this.n[i * 4] = Math.round(qx * 127)
    this.n[i * 4 + 1] = Math.round(qy * 127)
    this.n[i * 4 + 2] = Math.round(qz * 127)
    this.t[i * 2] = u
    this.t[i * 2 + 1] = v
    this.c[i * 4] = col[0]
    this.c[i * 4 + 1] = col[1]
    this.c[i * 4 + 2] = col[2]
    this.c[i * 4 + 3] = mat
    return i
  }

  private quadIdx(a: number) {
    const ix = this.ix
    const k = this.iCount
    ix[k] = a
    ix[k + 1] = a + 1
    ix[k + 2] = a + 2
    ix[k + 3] = a
    ix[k + 4] = a + 2
    ix[k + 5] = a + 3
    this.iCount += 6
  }

  /** Axis-aligned (then rotated) box centred at (x, y, z). */
  box(mat: number, color: Tint, w: number, h: number, d: number, x: number, y: number, z: number, o?: BoxOpts) {
    const faces = o?.faces ?? F_NOBOTTOM
    this.grow(24, 36)
    this.setRot(o?.rx ?? 0, o?.ry ?? 0, o?.rz ?? 0)
    this.tx = x
    this.ty = y
    this.tz = z
    const col = rgb(color)
    const uvs = o?.uv ?? 2
    const su = typeof uvs === 'number' ? uvs : uvs[0]
    const sv = typeof uvs === 'number' ? uvs : uvs[1]
    const uo = o?.uOff ?? 0
    const vo = o?.vOff ?? 0
    const hx = w / 2, hy = h / 2, hz = d / 2
    const dims = [w, h, d]
    for (const f of FACES) {
      if (!(faces & f.bit)) continue
      const a = this.vCount
      const du = dims[f.u]
      const dv = dims[f.v]
      for (let k = 0; k < 4; k++) {
        const cc = f.c[k]
        const lx = cc[0] * hx, ly = cc[1] * hy, lz = cc[2] * hz
        let u: number, v: number
        if (su > 0) {
          // world-scaled: u runs 0..du along the face, v from the top edge down (texture tops line up)
          const uu = k === 1 || k === 2 ? 1 : 0
          const vv = k >= 2 ? 1 : 0
          u = (uu * du) / su + uo
          v = f.v === 1 ? ((vv - 1) * dv) / sv + vo : (vv * dv) / sv + vo
        } else {
          u = k === 1 || k === 2 ? 1 : 0
          v = k >= 2 ? 1 : 0
        }
        this.vtx(lx, ly, lz, f.n[0], f.n[1], f.n[2], u, v, mat, col)
      }
      this.quadIdx(a)
    }
    return this
  }

  /** Box from min/max corners (axis aligned). */
  aabb(mat: number, color: Tint, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o?: BoxOpts) {
    return this.box(mat, color, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, o)
  }

  /**
   * A single quad of size w × h in its local XY plane (normal +z), centred at (x, y, z), rotated.
   * uv: [u0, v0, u1, v1] (explicit, e.g. a sign's atlas rect) or a number (world units per tile).
   */
  quad(mat: number, color: Tint, w: number, h: number, x: number, y: number, z: number, o?: { rx?: number; ry?: number; rz?: number; uv?: readonly [number, number, number, number] | number; double?: boolean }) {
    this.grow(8, 12)
    this.setRot(o?.rx ?? 0, o?.ry ?? 0, o?.rz ?? 0)
    this.tx = x
    this.ty = y
    this.tz = z
    const col = rgb(color)
    const uv = o?.uv ?? 0
    let u0 = 0, v0 = 0, u1 = 1, v1 = 1
    if (typeof uv === 'number') {
      if (uv > 0) {
        u1 = w / uv
        v1 = h / uv
      }
    } else [u0, v0, u1, v1] = uv
    const hw = w / 2, hh = h / 2
    const a = this.vCount
    this.vtx(-hw, -hh, 0, 0, 0, 1, u0, v0, mat, col)
    this.vtx(hw, -hh, 0, 0, 0, 1, u1, v0, mat, col)
    this.vtx(hw, hh, 0, 0, 0, 1, u1, v1, mat, col)
    this.vtx(-hw, hh, 0, 0, 0, 1, u0, v1, mat, col)
    this.quadIdx(a)
    if (o?.double) {
      const b = this.vCount
      this.vtx(hw, -hh, 0, 0, 0, -1, u1, v0, mat, col)
      this.vtx(-hw, -hh, 0, 0, 0, -1, u0, v0, mat, col)
      this.vtx(-hw, hh, 0, 0, 0, -1, u0, v1, mat, col)
      this.vtx(hw, hh, 0, 0, 0, -1, u1, v1, mat, col)
      this.quadIdx(b)
    }
    return this
  }

  /** Flat horizontal rectangle (normal +y) from (x0, z0) to (x1, z1) at height y; uv = world units per tile. */
  floor(mat: number, color: Tint, x0: number, z0: number, x1: number, z1: number, y: number, tile = 2, uOff = 0, vOff = 0) {
    this.grow(4, 6)
    this.setRot(0, 0, 0)
    this.tx = 0
    this.ty = 0
    this.tz = 0
    const col = rgb(color)
    const a = this.vCount
    this.vtx(x0, y, z1, 0, 1, 0, x0 / tile + uOff, -z1 / tile + vOff, mat, col)
    this.vtx(x1, y, z1, 0, 1, 0, x1 / tile + uOff, -z1 / tile + vOff, mat, col)
    this.vtx(x1, y, z0, 0, 1, 0, x1 / tile + uOff, -z0 / tile + vOff, mat, col)
    this.vtx(x0, y, z0, 0, 1, 0, x0 / tile + uOff, -z0 / tile + vOff, mat, col)
    this.quadIdx(a)
    return this
  }

  /**
   * A planar quad through four world points with normal n (winding fixed automatically so n is the front),
   * uv from world xz / tile (horizontal-ish surfaces) — for ground with holes, ramps, ring paths.
   */
  quad4(mat: number, color: Tint, p: readonly number[], n: readonly [number, number, number] = [0, 1, 0], tile = 2) {
    this.grow(4, 6)
    this.setRot(0, 0, 0)
    this.tx = 0
    this.ty = 0
    this.tz = 0
    const col = rgb(color)
    // (b - a) x (c - a) must point along n
    const ux = p[3] - p[0], uy = p[4] - p[1], uz = p[5] - p[2]
    const vx = p[6] - p[0], vy = p[7] - p[1], vz = p[8] - p[2]
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx
    const flip = cx * n[0] + cy * n[1] + cz * n[2] < 0
    const a = this.vCount
    for (let k = 0; k < 4; k++) {
      const i = (flip ? 3 - k : k) * 3
      this.vtx(p[i], p[i + 1], p[i + 2], n[0], n[1], n[2], p[i] / tile, -p[i + 2] / tile, mat, col)
    }
    this.quadIdx(a)
    return this
  }

  /** Cylinder / cone (open or capped), axis along local y, centred at (x, y, z). */
  cyl(mat: number, color: Tint, rTop: number, rBot: number, h: number, seg: number, x: number, y: number, z: number, o?: { rx?: number; ry?: number; rz?: number; uv?: number; caps?: boolean; sx?: number; sz?: number }) {
    const caps = o?.caps ?? true
    this.grow((seg + 1) * 2 + (caps ? (seg + 1) * 2 : 0), seg * 6 + (caps ? seg * 6 : 0))
    this.setRot(o?.rx ?? 0, o?.ry ?? 0, o?.rz ?? 0)
    this.tx = x
    this.ty = y
    this.tz = z
    const col = rgb(color)
    const sx = o?.sx ?? 1
    const sz = o?.sz ?? 1
    const tile = o?.uv ?? 0
    const circ = Math.PI * (rTop + rBot)
    const hh = h / 2
    const slope = (rBot - rTop) / h
    const ny0 = slope / Math.sqrt(1 + slope * slope)
    const nr = 1 / Math.sqrt(1 + slope * slope)
    const a = this.vCount
    for (let i = 0; i <= seg; i++) {
      const t = i / seg
      const ang = t * Math.PI * 2
      const cs = Math.cos(ang), sn = Math.sin(ang)
      const u = tile > 0 ? (t * circ) / tile : t
      const vb = tile > 0 ? 0 : 0
      const vt = tile > 0 ? h / tile : 1
      this.vtx(sn * rBot * sx, -hh, cs * rBot * sz, sn * nr, ny0, cs * nr, u, vb, mat, col)
      this.vtx(sn * rTop * sx, hh, cs * rTop * sz, sn * nr, ny0, cs * nr, u, vt, mat, col)
    }
    for (let i = 0; i < seg; i++) {
      const b = a + i * 2
      const ix = this.ix
      const k = this.iCount
      ix[k] = b
      ix[k + 1] = b + 2
      ix[k + 2] = b + 1
      ix[k + 3] = b + 1
      ix[k + 4] = b + 2
      ix[k + 5] = b + 3
      this.iCount += 6
    }
    if (caps) {
      for (const top of [true, false]) {
        const r = top ? rTop : rBot
        if (r <= 0.0001) continue
        const yy = top ? hh : -hh
        const ny = top ? 1 : -1
        const c0 = this.vCount
        this.vtx(0, yy, 0, 0, ny, 0, 0.5, 0.5, mat, col)
        for (let i = 0; i < seg; i++) {
          const ang = (i / seg) * Math.PI * 2
          this.vtx(Math.sin(ang) * r * sx, yy, Math.cos(ang) * r * sz, 0, ny, 0, 0.5 + Math.sin(ang) * 0.5, 0.5 + Math.cos(ang) * 0.5, mat, col)
        }
        const ix = this.ix
        for (let i = 0; i < seg; i++) {
          const k = this.iCount
          const i1 = c0 + 1 + i
          const i2 = c0 + 1 + ((i + 1) % seg)
          ix[k] = c0
          if (top) {
            ix[k + 1] = i1
            ix[k + 2] = i2
          } else {
            ix[k + 1] = i2
            ix[k + 2] = i1
          }
          this.iCount += 3
        }
      }
    }
    return this
  }

  /** Low-poly sphere (or a dome when `phiMax` < π), scaled by (sx, sy, sz). */
  sphere(mat: number, color: Tint, r: number, x: number, y: number, z: number, o?: { w?: number; h?: number; sx?: number; sy?: number; sz?: number; dome?: boolean; ry?: number; uv?: number }) {
    const W = o?.w ?? 8
    const H = o?.h ?? 6
    const dome = o?.dome ?? false
    this.grow((W + 1) * (H + 1), W * H * 6)
    this.setRot(0, o?.ry ?? 0, 0)
    this.tx = x
    this.ty = y
    this.tz = z
    const col = rgb(color)
    const sx = o?.sx ?? 1, sy = o?.sy ?? 1, sz = o?.sz ?? 1
    const tile = o?.uv ?? 0
    const a = this.vCount
    const thMax = dome ? Math.PI / 2 : Math.PI
    for (let j = 0; j <= H; j++) {
      const th = (j / H) * thMax
      const st = Math.sin(th), ct = Math.cos(th)
      for (let i = 0; i <= W; i++) {
        const ph = (i / W) * Math.PI * 2
        const nx = st * Math.sin(ph), ny = ct, nz = st * Math.cos(ph)
        const u = tile > 0 ? (i / W) * Math.PI * 2 * r / tile : i / W
        const v = tile > 0 ? (1 - j / H) * r * 2 / tile : 1 - j / H
        // normals of a scaled sphere: divide by scale
        let qx = nx / sx, qy = ny / sy, qz = nz / sz
        const l = Math.hypot(qx, qy, qz) || 1
        qx /= l
        qy /= l
        qz /= l
        this.vtx(nx * r * sx, ny * r * sy, nz * r * sz, qx, qy, qz, u, v, mat, col)
      }
    }
    const ix = this.ix
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const p0 = a + j * (W + 1) + i
        const p1 = p0 + W + 1
        const k = this.iCount
        ix[k] = p0
        ix[k + 1] = p1
        ix[k + 2] = p0 + 1
        ix[k + 3] = p0 + 1
        ix[k + 4] = p1
        ix[k + 5] = p1 + 1
        this.iCount += 6
      }
    return this
  }

  /**
   * Extruded triangle (a gable / pediment / ramp), local: base from -w/2..w/2 along x at y=0, apex at (apexX, h),
   * extruded `d` along z; centred at (x, y, z), rotated by ry.
   */
  prism(mat: number, color: Tint, w: number, h: number, d: number, x: number, y: number, z: number, o?: { ry?: number; apex?: number; uv?: number; ends?: boolean }) {
    this.grow(18, 24)
    this.setRot(0, o?.ry ?? 0, 0)
    this.tx = x
    this.ty = y
    this.tz = z
    const col = rgb(color)
    const ax = o?.apex ?? 0
    const hw = w / 2, hd = d / 2
    const tile = o?.uv ?? 2
    // two triangular ends
    for (const s of o?.ends === false ? [] : [1, -1]) {
      const a = this.vCount
      const zz = s * hd
      this.vtx(-hw, 0, zz, 0, 0, s, -hw / tile, 0, mat, col)
      this.vtx(hw, 0, zz, 0, 0, s, hw / tile, 0, mat, col)
      this.vtx(ax, h, zz, 0, 0, s, ax / tile, h / tile, mat, col)
      const k = this.iCount
      if (s > 0) {
        this.ix[k] = a
        this.ix[k + 1] = a + 1
        this.ix[k + 2] = a + 2
      } else {
        this.ix[k] = a
        this.ix[k + 1] = a + 2
        this.ix[k + 2] = a + 1
      }
      this.iCount += 3
    }
    // two sloped faces
    for (const [x0, x1] of [
      [-hw, ax],
      [ax, hw],
    ] as [number, number][]) {
      const dx = x1 - x0
      // slope from (x0, y0) to (x1, y1)
      const y0 = x0 === -hw ? 0 : h
      const y1 = x1 === hw ? 0 : h
      const len = Math.hypot(dx, y1 - y0)
      const nx = -(y1 - y0) / len
      const ny = dx / len
      const a = this.vCount
      this.vtx(x0, y0, hd, nx, ny, 0, 0, 0, mat, col)
      this.vtx(x1, y1, hd, nx, ny, 0, len / tile, 0, mat, col)
      this.vtx(x1, y1, -hd, nx, ny, 0, len / tile, d / tile, mat, col)
      this.vtx(x0, y0, -hd, nx, ny, 0, 0, d / tile, mat, col)
      // winding: outward normal
      const k = this.iCount
      this.ix[k] = a
      this.ix[k + 1] = a + 1
      this.ix[k + 2] = a + 2
      this.ix[k + 3] = a
      this.ix[k + 4] = a + 2
      this.ix[k + 5] = a + 3
      this.iCount += 6
    }
    return this
  }

  /** A sagging cable between two world points: a thin 3-sided tube along a parabola. */
  cable(mat: number, color: Tint, ax: number, ay: number, az: number, bx: number, by: number, bz: number, sag: number, r = 0.015, seg = 8) {
    this.grow((seg + 1) * 3, seg * 18)
    this.setRot(0, 0, 0)
    this.tx = this.ty = this.tz = 0
    const col = rgb(color)
    const dx = bx - ax, dz = bz - az
    const L = Math.hypot(dx, dz) || 1
    // side vector (horizontal, perpendicular to the span)
    const sx = -dz / L, sz = dx / L
    const a = this.vCount
    for (let i = 0; i <= seg; i++) {
      const t = i / seg
      const x = ax + dx * t
      const z = az + dz * t
      const y = ay + (by - ay) * t - sag * 4 * t * (1 - t)
      // triangle cross-section: up, down-left, down-right
      this.vtx(x, y + r, z, 0, 1, 0, t, 0, mat, col)
      this.vtx(x + sx * r, y - r * 0.5, z + sz * r, sx, -0.5, sz, t, 0.5, mat, col)
      this.vtx(x - sx * r, y - r * 0.5, z - sz * r, -sx, -0.5, -sz, t, 1, mat, col)
    }
    const ix = this.ix
    for (let i = 0; i < seg; i++) {
      for (let s = 0; s < 3; s++) {
        const p0 = a + i * 3 + s
        const p1 = a + i * 3 + ((s + 1) % 3)
        const k = this.iCount
        ix[k] = p0
        ix[k + 1] = p1
        ix[k + 2] = p0 + 3
        ix[k + 3] = p1
        ix[k + 4] = p1 + 3
        ix[k + 5] = p0 + 3
        this.iCount += 6
      }
    }
    return this
  }

  /** Build the geometry (null when empty). */
  build(): THREE.BufferGeometry | null {
    if (this.vCount === 0) return null
    const g = new THREE.BufferGeometry()
    const nv = this.vCount
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, nv * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(this.n.slice(0, nv * 4), 4, true))
    g.setAttribute('aUv', new THREE.BufferAttribute(this.t.slice(0, nv * 2), 2))
    g.setAttribute('aCol', new THREE.BufferAttribute(this.c.slice(0, nv * 4), 4, true))
    g.setIndex(new THREE.BufferAttribute(this.ix.slice(0, this.iCount), 1))
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }

  /** Forget everything (keeps the allocated buffers). */
  reset() {
    this.vCount = 0
    this.iCount = 0
    this.unframe()
  }
}

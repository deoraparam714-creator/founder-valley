/**
 * Geometry kit: collect many small primitives per material key, then merge them into ONE BufferGeometry per key.
 * A whole building (or every lamp on the street) then costs one draw call per material instead of one per part.
 * Each part carries a vertex colour (tint) and, for boxes/cylinders, world-scaled UVs so tiled textures keep their size.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { MatKey } from './materials'

export interface PartOpts {
  rx?: number
  ry?: number
  rz?: number
  sx?: number
  sy?: number
  sz?: number
  color?: THREE.ColorRepresentation
  /** world units per texture tile (default 4), or [u, v] units per tile; 0 = keep the primitive's own 0..1 UVs */
  uv?: number | [number, number]
  /** shift u (in tiles), to de-sync neighbouring buildings */
  uOff?: number
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _c = new THREE.Color()

/** Rescale BoxGeometry UVs so one texture tile = `scale` world units; side faces anchored at the top edge. */
function boxWorldUV(g: THREE.BufferGeometry, w: number, h: number, d: number, su: number, sv: number, uOff: number) {
  const uv = g.attributes.uv as THREE.BufferAttribute
  // face order: px, nx, py, ny, pz, nz; 4 verts each
  const dims: [number, number, boolean][] = [
    [d, h, true],
    [d, h, true],
    [w, d, false],
    [w, d, false],
    [w, h, true],
    [w, h, true],
  ]
  for (let f = 0; f < 6; f++) {
    const [du, dv, side] = dims[f]
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k
      const u = uv.getX(i) * (du / su) + uOff
      const v = side ? (uv.getY(i) - 1) * (dv / sv) : uv.getY(i) * (dv / sv)
      uv.setXY(i, u, v)
    }
  }
}

export class Kit {
  private parts = new Map<MatKey, THREE.BufferGeometry[]>()

  /** Add an arbitrary geometry (consumed: it is transformed in place). */
  add(key: MatKey, geo: THREE.BufferGeometry, x: number, y: number, z: number, o: PartOpts = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo
    if (g !== geo) geo.dispose()
    _e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)
    _q.setFromEuler(_e)
    _p.set(x, y, z)
    _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)
    _m.compose(_p, _q, _s)
    g.applyMatrix4(_m)
    const n = g.attributes.position.count
    const col = new Float32Array(n * 3)
    _c.set(o.color ?? '#ffffff')
    for (let i = 0; i < n; i++) {
      col[i * 3] = _c.r
      col[i * 3 + 1] = _c.g
      col[i * 3 + 2] = _c.b
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2))
    // keep only the attributes every part has
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name)
    g.clearGroups()
    let list = this.parts.get(key)
    if (!list) this.parts.set(key, (list = []))
    list.push(g)
    return this
  }

  box(key: MatKey, w: number, h: number, d: number, x: number, y: number, z: number, o: PartOpts = {}) {
    const g = new THREE.BoxGeometry(w, h, d)
    const scale = o.uv ?? 4
    if (Array.isArray(scale)) boxWorldUV(g, w, h, d, scale[0], scale[1], o.uOff ?? 0)
    else if (scale > 0) boxWorldUV(g, w, h, d, scale, scale, o.uOff ?? 0)
    return this.add(key, g, x, y, z, o)
  }

  cyl(key: MatKey, rTop: number, rBot: number, h: number, seg: number, x: number, y: number, z: number, o: PartOpts = {}) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, seg)
    const scale = typeof o.uv === 'number' ? o.uv : 0
    if (scale > 0) {
      const uv = g.attributes.uv as THREE.BufferAttribute
      const circ = Math.PI * (rTop + rBot)
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * circ) / scale, (uv.getY(i) * h) / scale)
    }
    return this.add(key, g, x, y, z, o)
  }

  sphere(key: MatKey, r: number, x: number, y: number, z: number, o: PartOpts & { w?: number; h?: number } = {}) {
    return this.add(key, new THREE.SphereGeometry(r, o.w ?? 10, o.h ?? 8), x, y, z, o)
  }

  /** Merge into one geometry per material. */
  build(): { key: MatKey; geometry: THREE.BufferGeometry }[] {
    const out: { key: MatKey; geometry: THREE.BufferGeometry }[] = []
    for (const [key, list] of this.parts) {
      const geometry = mergeGeometries(list, false)!
      for (const g of list) g.dispose()
      geometry.computeBoundingSphere()
      out.push({ key, geometry })
    }
    this.parts.clear()
    return out
  }
}

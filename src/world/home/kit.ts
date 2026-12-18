/**
 * A tiny static-geometry kit: rooms are described as boxes/cylinders tagged with a material key,
 * then merged into ONE mesh per material (a few dozen draw calls for a whole furnished room).
 * UVs are world-space box-projected, so procedural textures keep the same texel size everywhere.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const m4 = new THREE.Matrix4()
const q = new THREE.Quaternion()
const e = new THREE.Euler()
const v = new THREE.Vector3()
const s = new THREE.Vector3()

export type V3 = [number, number, number]

export class Kit {
  private parts = new Map<string, THREE.BufferGeometry[]>()
  private frame = new THREE.Matrix4()

  /** Build furniture in a local frame: origin on the floor, rotated about Y. Nests. */
  at(pos: V3, rotY: number, fn: () => void) {
    const prev = this.frame.clone()
    const local = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), new THREE.Vector3(1, 1, 1))
    this.frame.multiply(local)
    fn()
    this.frame.copy(prev)
    return this
  }

  add(mat: string, g: THREE.BufferGeometry, pos: V3, rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
    e.set(rot[0], rot[1], rot[2])
    q.setFromEuler(e)
    m4.compose(v.set(...pos), q, s.set(...scale)).premultiply(this.frame)
    const geo = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m4)
    // keep only the attributes every part shares so merging never fails
    for (const name of Object.keys(geo.attributes)) if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name)
    worldUV(geo)
    const list = this.parts.get(mat) ?? []
    list.push(geo)
    this.parts.set(mat, list)
    return this
  }

  /** Axis-aligned (or Y-rotated) box by centre and size. */
  box(mat: string, pos: V3, size: V3, rotY = 0) {
    return this.add(mat, BOX, pos, [0, rotY, 0], size)
  }

  /** Box by min/max corners (handy for walls and furniture slabs). */
  span(mat: string, min: V3, max: V3) {
    return this.box(mat, [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2], [max[0] - min[0], max[1] - min[1], max[2] - min[2]])
  }

  /** Vertical cylinder by base centre. */
  cyl(mat: string, pos: V3, r: number, h: number, seg = 12, rTop = r) {
    return this.add(mat, cylGeo(seg, rTop / Math.max(r, 1e-4)), [pos[0], pos[1] + h / 2, pos[2]], [0, 0, 0], [r, h, r])
  }

  /** Cylinder between two points (rods, ropes, legs at an angle). */
  rod(mat: string, a: V3, b: V3, r: number, seg = 6) {
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = dir.length()
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
    const rot = new THREE.Euler().setFromQuaternion(quat)
    return this.add(mat, cylGeo(seg, 1), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [rot.x, rot.y, rot.z], [r, len, r])
  }

  sphere(mat: string, pos: V3, r: number, scale: V3 = [1, 1, 1]) {
    return this.add(mat, SPHERE, pos, [0, 0, 0], [r * scale[0], r * scale[1], r * scale[2]])
  }

  build(): { mat: string; geometry: THREE.BufferGeometry }[] {
    const out: { mat: string; geometry: THREE.BufferGeometry }[] = []
    for (const [mat, list] of this.parts) {
      const g = mergeGeometries(list, false)
      list.forEach((x) => x.dispose())
      if (!g) continue
      g.computeBoundingSphere()
      out.push({ mat, geometry: g })
    }
    return out
  }
}

const BOX = new THREE.BoxGeometry(1, 1, 1)
const SPHERE = new THREE.SphereGeometry(1, 14, 10)
const cylCache = new Map<string, THREE.CylinderGeometry>()
function cylGeo(seg: number, topRatio: number) {
  const k = `${seg}:${topRatio.toFixed(3)}`
  let g = cylCache.get(k)
  if (!g) {
    g = new THREE.CylinderGeometry(topRatio, 1, 1, seg)
    cylCache.set(k, g)
  }
  return g
}

/** Box-projected world UVs (1 UV unit = 1 world unit; scale on the texture's repeat). */
function worldUV(g: THREE.BufferGeometry) {
  const p = g.attributes.position as THREE.BufferAttribute
  const n = g.attributes.normal as THREE.BufferAttribute
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i))
    const ny = Math.abs(n.getY(i))
    const nz = Math.abs(n.getZ(i))
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    if (ny >= nx && ny >= nz) {
      uv[i * 2] = x
      uv[i * 2 + 1] = z
    } else if (nx >= nz) {
      uv[i * 2] = z
      uv[i * 2 + 1] = y
    } else {
      uv[i * 2] = x
      uv[i * 2 + 1] = y
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

/**
 * A wall along X (at z, facing +z or -z) or along Z (at x), with rectangular openings.
 * Openings are [from, to, bottom, top] along the wall's run.
 */
export function wallX(kit: Kit, mat: string, z: number, x0: number, x1: number, h: number, t: number, holes: [number, number, number, number][] = []) {
  const hs = [...holes].sort((a, b) => a[0] - b[0])
  let cur = x0
  for (const [a, b, lo, hi] of hs) {
    if (a > cur) kit.span(mat, [cur, 0, z - t / 2], [a, h, z + t / 2])
    if (lo > 0) kit.span(mat, [a, 0, z - t / 2], [b, lo, z + t / 2])
    if (hi < h) kit.span(mat, [a, hi, z - t / 2], [b, h, z + t / 2])
    cur = b
  }
  if (cur < x1) kit.span(mat, [cur, 0, z - t / 2], [x1, h, z + t / 2])
}

export function wallZ(kit: Kit, mat: string, x: number, z0: number, z1: number, h: number, t: number, holes: [number, number, number, number][] = []) {
  const hs = [...holes].sort((a, b) => a[0] - b[0])
  let cur = z0
  for (const [a, b, lo, hi] of hs) {
    if (a > cur) kit.span(mat, [x - t / 2, 0, cur], [x + t / 2, h, a])
    if (lo > 0) kit.span(mat, [x - t / 2, 0, a], [x + t / 2, lo, b])
    if (hi < h) kit.span(mat, [x - t / 2, hi, a], [x + t / 2, h, b])
    cur = b
  }
  if (cur < z1) kit.span(mat, [x - t / 2, 0, cur], [x + t / 2, h, z1])
}

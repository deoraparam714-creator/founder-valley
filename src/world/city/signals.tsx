/**
 * Traffic signals at every signalled junction (poles at signalPoles(j), one head per pole for each road, lit by
 * signalFor(j, axis, performance.now() / 1000) — the same clock traffic uses) and green road-name boards at
 * every junction. Poles, heads and boards are static chunk geometry; the lamps are one instanced mesh whose
 * colours change only when a light changes.
 */
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import type { ChunkSink } from './chunks'
import { OBSTACLES } from '../layout'
import { MAT } from './cityMats'
import { MASK, setGroup, type Shape } from './collide'
import { JUNCTIONS, ROAD_BY_ID, signalFor, signalPoles, type Axis, type Junction } from './plan'
import { signUV } from './signs'

interface Head {
  j: Junction
  axis: Axis
  /** world position of the head centre and the direction it faces */
  x: number
  y: number
  z: number
  nx: number
  nz: number
}

const HEADS: Head[] = []

const HEAD_Y = 3.6
const ARM = 0.45

/** Poles, heads and road-name boards (static), and the head list for the lamps. */
export function addSignals(sink: ChunkSink) {
  HEADS.length = 0
  const cols: Shape[] = []
  for (const j of JUNCTIONS) {
    const poles = signalPoles(j)
    if (j.signal) {
      for (const p of poles) {
        const k = sink.kit(p.x, p.z)
        k.cyl(MAT.paint, '#2b2d30', 0.08, 0.1, 5.2, 8, p.x, 2.6, p.z)
        k.cyl(MAT.paint, '#f2c230', 0.105, 0.105, 0.5, 8, p.x, 0.9, p.z)
        // a head facing the traffic arriving along x (from p.sx's side) and one for traffic along z
        for (const axis of ['x', 'z'] as Axis[]) {
          const nx = axis === 'x' ? p.sx : 0
          const nz = axis === 'z' ? p.sz : 0
          const hx = p.x + nx * ARM
          const hz = p.z + nz * ARM
          k.box(MAT.paint, '#2b2d30', Math.abs(nx) * ARM + 0.06, 0.06, Math.abs(nz) * ARM + 0.06, p.x + (nx * ARM) / 2, HEAD_Y + 0.55, p.z + (nz * ARM) / 2)
          const ry = Math.atan2(nx, nz)
          k.box(MAT.paint, '#1d1f22', 0.36, 1.05, 0.28, hx, HEAD_Y, hz, { ry })
          // yellow backboard with a white border
          k.box(MAT.paint, '#f2c230', 0.62, 1.3, 0.03, hx - nx * 0.15, HEAD_Y, hz - nz * 0.15, { ry })
          for (let i = 0; i < 3; i++) {
            // visors
            const y = HEAD_Y + 0.33 - i * 0.33
            k.box(MAT.paint, '#1d1f22', 0.3, 0.03, 0.18, hx + nx * 0.22, y + 0.14, hz + nz * 0.22, { ry })
          }
          HEADS.push({ j, axis, x: hx + nx * 0.145, y: HEAD_Y, z: hz + nz * 0.145, nx, nz })
        }
        // pedestrian push-button box
        k.box(MAT.paint, '#f2c230', 0.16, 0.24, 0.12, p.x, 1.2, p.z + 0.1)
      }
    }
    // road-name boards on one corner: the cross street's name, facing each road's traffic
    const p = j.signal ? poles[3] : (poles.find((q) => !OBSTACLES.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + 0.8)) ?? poles[0])
    const k = sink.kit(p.x, p.z)
    if (!j.signal) {
      k.cyl(MAT.paint, '#2b2d30', 0.05, 0.06, 3.4, 6, p.x, 1.7, p.z)
      cols.push({ t: 'circle', x: p.x, z: p.z, r: 0.12, mask: MASK.both })
    }
    const by = j.signal ? 4.75 : 3.0
    for (const axis of ['x', 'z'] as Axis[]) {
      const other = axis === 'x' ? j.ns : j.ew
      if (!ROAD_BY_ID[other]) continue
      const nx = axis === 'x' ? p.sx : 0
      const nz = axis === 'z' ? p.sz : 0
      const ry = Math.atan2(nx, nz)
      const w = 1.7
      const h = w / 4.7
      const off = axis === 'x' ? 0 : 0.42
      k.box(MAT.paint, '#1f5c3a', w + 0.08, h + 0.08, 0.05, p.x + nx * 0.06, by - off, p.z + nz * 0.06, { ry })
      k.quad(MAT.signFlat, '#ffffff', w, h, p.x + nx * 0.09, by - off, p.z + nz * 0.09, { ry, uv: signUV(`road:${other}`) })
    }
  }
  setGroup('city:roadsigns', cols)
}

const COLS = {
  red: [new THREE.Color('#ff2a1a').multiplyScalar(3), new THREE.Color('#3a0a06')],
  amber: [new THREE.Color('#ffb020').multiplyScalar(3), new THREE.Color('#3a2806')],
  green: [new THREE.Color('#20ff6a').multiplyScalar(3), new THREE.Color('#06301a')],
} as const
const ORDER = ['red', 'amber', 'green'] as const

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3(1, 1, 1)
const _e = new THREE.Euler()

/** The lit lenses of every signal head (three per head), one instanced mesh. */
export function SignalLamps() {
  const n = HEADS.length * 3
  const { mesh, state } = useMemo(() => {
    const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.13, 14), new THREE.MeshBasicMaterial({ toneMapped: false }), Math.max(1, n))
    HEADS.forEach((h, i) => {
      _q.setFromEuler(_e.set(0, Math.atan2(h.nx, h.nz), 0))
      for (let k = 0; k < 3; k++) {
        _p.set(h.x, h.y + 0.33 - k * 0.33, h.z)
        mesh.setMatrixAt(i * 3 + k, _m.compose(_p, _q, _s))
        mesh.setColorAt(i * 3 + k, COLS[ORDER[k]][1])
      }
    })
    mesh.count = n
    mesh.frustumCulled = false
    mesh.name = 'city-signal-lamps'
    return { mesh, state: new Int8Array(HEADS.length).fill(-1) }
  }, [n])
  useFrame(() => {
    const t = performance.now() / 1000
    let dirty = false
    for (let i = 0; i < HEADS.length; i++) {
      const h = HEADS[i]
      const l = signalFor(h.j, h.axis, t)
      const s = l === 'red' ? 0 : l === 'amber' ? 1 : 2
      if (state[i] === s) continue
      state[i] = s
      dirty = true
      for (let k = 0; k < 3; k++) mesh.setColorAt(i * 3 + k, COLS[ORDER[k]][k === s ? 0 : 1])
    }
    if (dirty && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })
  return <primitive object={mesh} />
}

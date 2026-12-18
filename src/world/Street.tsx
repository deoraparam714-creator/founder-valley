import { Text } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { hashStr, mulberry32 } from '../game/rng'
import { LAMP, useNightBind } from './env/atmoState'
import { Kit } from './env/kit'
import { KitMeshes } from './env/KitMeshes'
import { FONTS } from './fonts'
import { FRONT_Z, LAMP_XS, TREE_XS } from './layout'
import {
  asphaltTextures,
  concreteTextures,
  coneTexture,
  kerbTexture,
  leafTexture,
  paverTextures,
  radialTexture,
  roadDecalTexture,
  roadMarkingTexture,
  zebraTexture,
} from './textures'

const F = FRONT_Z
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _c = new THREE.Color()

// ------------------------------------------------------------------ fillers (neighbourhood buildings)

interface FillerDef {
  x: number
  w: number
  h: number
  d: number
  tint: string
  sign: string
  sub?: string
  signColor: string
  shutter: string
}

/** Mixed-use neighbourhood blocks. The plot x -39..-23 (z -5..-22) is left empty for the player's home. */
export const FILLERS: FillerDef[] = [
  { x: -45.5, w: 11, h: 10, d: 9, tint: '#dcd0b4', sign: 'PHOTOCOPY · PRINTOUTS', sub: 'LAMINATION · SPIRAL BINDING', signColor: '#1f4f8a', shutter: '#6d8597' },
  { x: -8.6, w: 4.6, h: 7, d: 8, tint: '#cfa865', sign: 'NAMMA MOBILES', sub: 'RECHARGE · REPAIRS', signColor: '#b8232b', shutter: '#7f8a8c' },
  { x: 9.1, w: 4.6, h: 13, d: 8, tint: '#b7c2a2', sign: 'SRI VINAYAKA MEDICALS', signColor: '#1f7148', shutter: '#8b9496' },
  { x: 28.5, w: 10, h: 9, d: 8, tint: '#dcb7a6', sign: 'HOTEL ANNAPOORNA', sub: 'MEALS READY · SOUTH INDIAN', signColor: '#a3501c', shutter: '#6f7f6a' },
  { x: 38, w: 8, h: 14, d: 8, tint: '#a8a9a3', sign: 'BRINDAVAN TAILORS', signColor: '#4d2a78', shutter: '#5f6f86' },
  { x: 47.5, w: 9, h: 11, d: 9, tint: '#e6dfcf', sign: 'LAKSHMI STORES', sub: 'PROVISIONS · VEGETABLES', signColor: '#c48a12', shutter: '#7a8478' },
]

/** Bengaluru mixed-use block: plaster body, shop with half-rolled shutter and lightbox, windows with chajjas and grills. */
function addFiller(k: Kit, f: FillerDef, rand: () => number) {
  const { x, w, h, d } = f
  const cz = F - d / 2
  const tint = new THREE.Color(f.tint)
  const band = tint.clone().multiplyScalar(0.86)
  k.box('plaster', w, h, d, x, h / 2, cz, { color: tint, uOff: rand() * 3 })
  k.box('concrete', w + 0.04, 0.45, 0.08, x, 0.22, F + 0.02, { color: '#77736c' })
  // parapet + roof slab edge
  k.box('plaster', w + 0.12, 0.9, 0.22, x, h + 0.45, F - 0.08, { color: band })
  k.box('plaster', 0.22, 0.9, d, x - w / 2 + 0.11, h + 0.45, cz, { color: band })
  k.box('plaster', 0.22, 0.9, d, x + w / 2 - 0.11, h + 0.45, cz, { color: band })
  k.box('plaster', w, 0.9, 0.22, x, h + 0.45, F - d + 0.11, { color: band })
  k.box('concrete', w - 0.4, 0.06, d - 0.4, x, h + 0.03, cz, { color: '#8d8a83' })
  // water tank on a stand
  const tx = x + w / 2 - 1.1
  const tz = F - d + 1.6
  k.cyl('paint', 0.62, 0.62, 1.25, 14, tx, h + 1.2, tz, { color: '#1d1f21' })
  k.box('steel', 1.3, 0.5, 1.3, tx, h + 0.3, tz, { color: '#555a5e' })
  const floors = Math.max(1, Math.floor((h - 0.6) / 3.2))
  for (let fl = 1; fl < floors; fl++) {
    k.box('plaster', w + 0.1, 0.18, 0.24, x, fl * 3.2, F + 0.06, { color: band })
  }
  // shop on the ground floor
  const sw = Math.min(w - 1.2, 4.4)
  const sx = x
  const openTop = 2.7
  const rolled = 0.55 + rand() * 0.5
  k.box('shopGlow', sw, openTop - rolled, 0.04, sx, (openTop - rolled) / 2, F + 0.02)
  k.box('paint', sw, 0.06, 0.3, sx, 1.0, F + 0.05, { color: '#4a3a2c' }) // counter / shelf edges
  k.box('paint', sw, 0.05, 0.12, sx, 1.75, F + 0.03, { color: '#4a3a2c' })
  k.box('metalH', sw, rolled, 0.07, sx, openTop - rolled / 2, F + 0.05, { color: f.shutter, uv: 1.2 })
  k.box('steel', sw + 0.1, 0.22, 0.22, sx, openTop + 0.08, F + 0.09, { color: '#5a5f63' }) // shutter drum box
  k.box('paint', 0.12, openTop, 0.1, sx - sw / 2 - 0.06, openTop / 2, F + 0.05, { color: '#3d4044' })
  k.box('paint', 0.12, openTop, 0.1, sx + sw / 2 + 0.06, openTop / 2, F + 0.05, { color: '#3d4044' })
  // lightbox signboard
  k.box('sign', sw + 0.9, 0.78, 0.14, sx, 3.2 - 0.2, F + 0.13, { color: f.signColor })
  k.box('steel', sw + 1.0, 0.06, 0.18, sx, 3.2 + 0.2, F + 0.14, { color: '#6c7075' })
  // upper windows
  const cols = Math.max(1, Math.floor((w - 0.6) / 1.75))
  const span = (cols - 1) * 1.75
  for (let fl = 1; fl < floors; fl++) {
    const wy = fl * 3.2 + 1.45
    for (let c = 0; c < cols; c++) {
      const wx = x - span / 2 + c * 1.75
      const lit = rand() < 0.55
      const warm = rand() < 0.78
      k.box('paint', 1.22, 1.42, 0.08, wx, wy, F + 0.03, { color: '#e9e4d8' })
      k.box(lit ? 'glassLit' : 'glass', 1.0, 1.2, 0.06, wx, wy, F + 0.08, {
        color: lit ? (warm ? '#ffcc88' : '#cfe4ff') : '#ffffff',
        uv: 0,
      })
      k.box('concrete', 1.6, 0.08, 0.5, wx, wy + 0.82, F + 0.25, { color: band, uv: 2 })
      for (let b = -1; b <= 1; b++) k.box('steel', 0.03, 1.2, 0.03, wx + b * 0.3, wy, F + 0.16, { color: '#3b3f42', uv: 0 })
      k.box('steel', 1.0, 0.03, 0.03, wx, wy + 0.2, F + 0.16, { color: '#3b3f42', uv: 0 })
    }
    // AC unit on a bracket on some floors
    if (rand() < 0.5) k.box('paint', 0.75, 0.48, 0.3, x + span / 2 + 0.95 > x + w / 2 - 0.4 ? x - span / 2 - 0.2 : x + span / 2 + 0.95, fl * 3.2 + 0.65, F + 0.17, { color: '#d6d6d0' })
  }
  // balcony with railing and laundry on wide buildings
  if (w >= 8 && floors > 1) {
    const bw = w * 0.45
    const bx = x - w / 2 + bw / 2 + 0.5
    k.box('concrete', bw, 0.14, 0.95, bx, 3.25, F + 0.47, { color: band, uv: 2 })
    k.box('steel', bw, 0.05, 0.05, bx, 4.25, F + 0.92, { color: '#2f3336', uv: 0 })
    const n = Math.floor(bw / 0.18)
    for (let i = 0; i <= n; i++) k.box('steel', 0.025, 0.95, 0.025, bx - bw / 2 + (i * bw) / n, 3.8, F + 0.92, { color: '#2f3336', uv: 0 })
    const cloth = ['#b33a3a', '#e0c040', '#3a6db3', '#efeae0', '#4f8a4a']
    for (let i = 0; i < 4; i++) {
      k.box('fabric', 0.45, 0.6 + rand() * 0.3, 0.02, bx - bw / 2 + 0.5 + i * 0.6, 3.95, F + 0.95, { color: cloth[(rand() * cloth.length) | 0], uv: 0 })
    }
  }
}

// ------------------------------------------------------------------ lamps, cables, trees, benches, arch

function addLamp(k: Kit, x: number) {
  const z = LAMP.poleZ
  k.cyl('concrete', 0.26, 0.3, 0.45, 10, x, 0.22, z, { color: '#9a958c', uv: 1 })
  k.cyl('steel', 0.06, 0.1, 5.7, 8, x, 0.45 + 2.85, z, { color: '#8c9196' })
  // arm reaching over the road
  const armLen = LAMP.headZ - z
  k.cyl('steel', 0.04, 0.045, armLen + 0.1, 6, x, LAMP.headY + 0.16, z + armLen / 2, { rx: Math.PI / 2 - 0.12, color: '#8c9196' })
  k.box('paint', 0.34, 0.1, 0.62, x, LAMP.headY + 0.05, LAMP.headZ, { color: '#3a3d40', uv: 0 })
  k.box('bulb', 0.26, 0.03, 0.48, x, LAMP.headY - 0.01, LAMP.headZ, { uv: 0 })
  // cable crossbar + junction box
  k.box('steel', 0.9, 0.05, 0.05, x, 4.95, z, { color: '#6d7276', uv: 0 })
  k.box('paint', 0.28, 0.42, 0.16, x, 2.6, z - 0.12, { color: '#6f7a62', uv: 0 })
  // pasted posters on the pole
  k.box('fabric', 0.24, 0.34, 0.01, x, 1.9, z + 0.105, { color: '#e8d9a8', uv: 0 })
}

/** Parabolic sag between two anchors, as a merged thin tube. */
function addCable(k: Kit, a: THREE.Vector3, b: THREE.Vector3, sag: number, drift: number, r = 0.016) {
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= 10; i++) {
    const t = i / 10
    const p = new THREE.Vector3().lerpVectors(a, b, t)
    p.y -= sag * 4 * t * (1 - t)
    p.z += drift * Math.sin(t * Math.PI)
    pts.push(p)
  }
  const curve = new THREE.CatmullRomCurve3(pts)
  k.add('rubber', new THREE.TubeGeometry(curve, 18, r, 3, false), 0, 0, 0, { color: '#141414' })
}

function addCables(k: Kit, rand: () => number) {
  const xs = [-60, ...LAMP_XS, 60]
  const z = LAMP.poleZ
  for (let i = 0; i < xs.length - 1; i++) {
    const n = 4 + ((rand() * 4) | 0)
    for (let c = 0; c < n; c++) {
      const ya = 4.5 + rand() * 0.9
      const yb = 4.5 + rand() * 0.9
      const za = z + (rand() - 0.5) * 0.8
      const zb = z + (rand() - 0.5) * 0.8
      const span = Math.abs(xs[i + 1] - xs[i])
      addCable(k, new THREE.Vector3(xs[i], ya, za), new THREE.Vector3(xs[i + 1], yb, zb), 0.25 + span * (0.03 + rand() * 0.035), (rand() - 0.5) * 0.4, 0.012 + rand() * 0.012)
    }
  }
  // service drops from poles to building fronts (never into the home plot x -39..-23)
  const drops: [number, number, number][] = [
    [-8, -8.4, 6.2],
    [-8, -14, 5.2],
    [8, 9.6, 8.8],
    [8, 5, 7.5],
    [26, 28, 7.6],
    [26, 23.4, 9],
    [36, 37.5, 9.5],
    [36, 33, 7.2],
  ]
  for (const [px, bx, by] of drops) {
    const n = 2 + ((rand() * 2) | 0)
    for (let c = 0; c < n; c++)
      addCable(k, new THREE.Vector3(px, 4.7 + rand() * 0.6, z), new THREE.Vector3(bx + (rand() - 0.5) * 0.6, by + rand() * 0.4, F + 0.05), 0.35 + rand() * 0.4, 0, 0.012)
  }
  // the famous coils of spare cable hanging on a few poles
  for (const px of [-8, 26, 36]) {
    for (let c = 0; c < 3; c++)
      k.add('rubber', new THREE.TorusGeometry(0.28 + c * 0.03, 0.02, 4, 16), px + 0.05, 4.2 - c * 0.04, z + 0.12, { ry: Math.PI / 2 + c * 0.2, color: '#151515' })
  }
}

export interface Leaf {
  x: number
  y: number
  z: number
  s: number
  c: THREE.Color
}

/** Rain tree / gulmohar: buttressed trunk, a few limbs, wide umbrella canopy of leaf clusters (instanced). */
function addTree(k: Kit, x: number, rand: () => number, leaves: Leaf[], gulmohar: boolean) {
  const z = 0.9
  const s = 0.95 + rand() * 0.2
  // tree pit with a low brick guard
  k.box('brick', 1.5, 0.32, 0.14, x, 0.16, z + 0.68, { uv: 1.2 })
  k.box('brick', 1.5, 0.32, 0.14, x, 0.16, z - 0.68, { uv: 1.2 })
  k.box('brick', 0.14, 0.32, 1.22, x + 0.68, 0.16, z, { uv: 1.2 })
  k.box('brick', 0.14, 0.32, 1.22, x - 0.68, 0.16, z, { uv: 1.2 })
  k.box('concrete', 1.3, 0.04, 1.3, x, 0.2, z, { color: '#5a4636', uv: 2 })
  const trunkH = 4.3 * s
  k.cyl('bark', 0.17, 0.28, trunkH, 9, x, trunkH / 2, z, { uv: 1.5 })
  // buttress flare at the base
  k.cyl('bark', 0.26, 0.4, 0.35, 9, x, 0.38, z, { uv: 1.5 })
  const limbs = 5
  const canopyY = trunkH + 1.0 * s
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * Math.PI * 2 + rand()
    const len = 2.0 * s
    const tilt = 0.75 + rand() * 0.3
    k.cyl('bark', 0.05, 0.11, len, 6, x + Math.cos(a) * Math.sin(tilt) * len * 0.5, trunkH + Math.cos(tilt) * len * 0.5 - 0.15, z + Math.sin(a) * Math.sin(tilt) * len * 0.5, {
      rz: -Math.cos(a) * tilt,
      rx: Math.sin(a) * tilt,
      uv: 1.5,
    })
  }
  // umbrella canopy: many smaller clusters in a flattened dome, denser at the rim
  const R = 2.5 * s
  const n = 40
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2
    const rr = Math.sqrt(0.15 + rand() * 0.85) * R
    const y = canopyY + (1 - (rr / R) ** 2) * 0.8 * s + (rand() - 0.5) * 0.4
    const c = _c.setHSL(0.21 + rand() * 0.08, 0.42 + rand() * 0.15, 0.2 + rand() * 0.12).clone()
    leaves.push({ x: x + Math.cos(a) * rr, y, z: z + Math.sin(a) * rr * 0.9, s: (0.6 + rand() * 0.35) * s, c })
  }
  if (gulmohar) {
    // scarlet blossom clusters sitting on the crown
    for (let i = 0; i < 30; i++) {
      const a = rand() * Math.PI * 2
      const rr = Math.sqrt(rand()) * R * 0.95
      const y = canopyY + (1 - (rr / R) ** 2) * 0.8 * s + 0.2 + rand() * 0.2
      leaves.push({ x: x + Math.cos(a) * rr, y, z: z + Math.sin(a) * rr * 0.9, s: 0.22 + rand() * 0.16, c: _c.setHSL(0.0 + rand() * 0.025, 0.9, 0.5).clone() })
    }
  }
}

function addBench(k: Kit, x: number) {
  const z = 0.6
  k.box('granite', 1.9, 0.1, 0.55, x, 0.46, z, { color: '#8f8a86', uv: 1.5 })
  for (const dx of [-0.7, 0.7]) k.box('granite', 0.12, 0.42, 0.45, x + dx, 0.21, z, { color: '#7b7672', uv: 1.5 })
}

function addArch(k: Kit) {
  const ax = -38.5
  const az = 2.6
  for (const dz of [-3.2, 3.2]) {
    k.cyl('steel', 0.14, 0.16, 6.1, 10, ax, 3.05, az + dz, { color: '#a9aeb2' })
    k.cyl('concrete', 0.35, 0.4, 0.35, 10, ax, 0.17, az + dz, { color: '#8f8a80', uv: 1 })
  }
  k.box('steel', 0.18, 0.18, 6.8, ax, 6.05, az, { color: '#a9aeb2', uv: 0 })
  k.box('paint', 0.12, 1.25, 6.6, ax + 0.05, 5.3, az, { color: '#e8ebe6', uv: 0 })
  k.box('sign', 0.13, 1.13, 6.48, ax + 0.06, 5.3, az, { color: '#1f6b3c', uv: 0 })
}

/** Low median wall on the far side of the road with painted kerb and shrubs. */
function addFarVerge(k: Kit, rand: () => number, leaves: Leaf[]) {
  k.box('concrete', 120, 0.45, 0.9, 0, 0.22, 10.95, { color: '#a49f96' })
  for (let x = -58; x < 60; x += 1.6 + rand() * 1.8) {
    leaves.push({
      x,
      y: 0.75 + rand() * 0.2,
      z: 11 + (rand() - 0.5) * 0.4,
      s: 0.55 + rand() * 0.35,
      c: _c.setHSL(0.24 + rand() * 0.06, 0.4, 0.22 + rand() * 0.08).clone(),
    })
  }
}

// ------------------------------------------------------------------ ground surfaces

function useRepeat(t: THREE.Texture | undefined, rx: number, ry: number) {
  return useMemo(() => {
    if (!t) return undefined
    const c = t.clone()
    c.repeat.set(rx, ry)
    c.needsUpdate = true
    return c
  }, [t, rx, ry])
}

function Ground() {
  const asphalt = asphaltTextures()
  const pavers = paverTextures()
  const concrete = concreteTextures()
  const roadMap = useRepeat(asphalt.map, 30, 2.25)
  const roadRough = useRepeat(asphalt.orm, 30, 2.25)
  const paveMap = useRepeat(pavers.map, 60, 3.2)
  const paveRough = useRepeat(pavers.orm, 60, 3.2)
  const groundMap = useRepeat(concrete.map, 50, 28)
  const kerbMap = useRepeat(kerbTexture(), 60, 1)
  const lanes = useRepeat(roadMarkingTexture(), 30, 1)
  const decal = roadDecalTexture()

  // pothole & tar patch decals (two instanced meshes sharing one atlas)
  const holeGeo = useMemo(() => uvSlice(new THREE.PlaneGeometry(1, 1), 0, 0.5), [])
  const patchGeo = useMemo(() => uvSlice(new THREE.PlaneGeometry(1, 1), 0.5, 1), [])
  const holes = useRef<THREE.InstancedMesh>(null!)
  const patches = useRef<THREE.InstancedMesh>(null!)
  useLayoutEffect(() => {
    const put = (im: THREE.InstancedMesh, list: [number, number, number, number, number][]) => {
      list.forEach(([x, z, sx, sz, r], i) => {
        _q.setFromEuler(_e.set(-Math.PI / 2, 0, r))
        _m.compose(_p.set(x, 0.008 + i * 0.0005, z), _q, _s.set(sx, sz, 1))
        im.setMatrixAt(i, _m)
      })
      im.instanceMatrix.needsUpdate = true
    }
    put(holes.current, [
      [-12, 4.3, 1.1, 0.9, 0.4],
      [14.5, 9.7, 0.9, 0.8, 1.2],
      [31, 7.1, 1.3, 1.0, 2.2],
      [-3.5, 10.0, 0.8, 0.7, 0.3],
      [-30, 9.2, 1.0, 0.8, 0.9],
    ])
    put(patches.current, [
      [-20, 8.3, 3.2, 1.7, 0.05],
      [4.5, 3.6, 2.2, 1.5, -0.04],
      [22, 9.4, 2.6, 1.3, 0.02],
      [-34, 5.4, 2.0, 2.2, 0.1],
      [36, 3.2, 1.8, 1.4, -0.08],
    ])
  }, [])

  return (
    <group>
      {/* dusty ground beyond the street */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -20]} receiveShadow>
        <planeGeometry args={[400, 220]} />
        <meshStandardMaterial map={groundMap} color="#9b8a76" roughness={1} />
      </mesh>
      {/* footpath pavers (z -5.2 .. 1.2) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, -2]} receiveShadow>
        <planeGeometry args={[120, 6.4]} />
        <meshStandardMaterial map={paveMap} roughnessMap={paveRough} roughness={1} />
      </mesh>
      {/* kerb stones painted black and yellow */}
      <mesh position={[0, 0.08, 1.3]} receiveShadow>
        <boxGeometry args={[120, 0.16, 0.4]} />
        <meshStandardMaterial map={kerbMap} roughness={0.8} />
      </mesh>
      {/* road (z 1.5 .. 10.5) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0, 6]} receiveShadow>
        <planeGeometry args={[120, 9]} />
        <meshStandardMaterial map={roadMap} roughnessMap={roadRough} roughness={1} color="#d8d6d2" />
      </mesh>
      {/* lane paint: shoulder line, dashed centre between the two traffic lanes (z 7.8 / 9.6), edge line */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 6]} receiveShadow>
        <planeGeometry args={[120, 9]} />
        <meshStandardMaterial map={lanes} transparent depthWrite={false} roughness={0.7} polygonOffset polygonOffsetFactor={-1} />
      </mesh>
      {/* zebra crossing */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[8, 0.007, 5.75]} receiveShadow>
        <planeGeometry args={[3.2, 7.9]} />
        <meshStandardMaterial map={zebraTexture()} transparent depthWrite={false} roughness={0.7} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
      <instancedMesh ref={holes} args={[holeGeo, undefined, 5]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={decal} transparent depthWrite={false} roughness={0.95} polygonOffset polygonOffsetFactor={-3} />
      </instancedMesh>
      <instancedMesh ref={patches} args={[patchGeo, undefined, 5]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={decal} transparent depthWrite={false} roughness={0.75} polygonOffset polygonOffsetFactor={-2} />
      </instancedMesh>
      {/* gutter grime along the kerb */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 1.75]}>
        <planeGeometry args={[120, 0.5]} />
        <meshBasicMaterial color="#1a1714" transparent opacity={0.35} depthWrite={false} />
      </mesh>
      {/* painted on the road */}
      <Text
        font={FONTS.sans}
        position={[-24, 0.012, 7.8]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.75}
        color="#e6e2d4"
        fillOpacity={0.55}
        letterSpacing={0.4}
        anchorX="center"
        anchorY="middle"
      >
        SLOW · FOUNDERS CROSSING · KORAMANGALA
      </Text>
    </group>
  )
}

function uvSlice(g: THREE.PlaneGeometry, u0: number, u1: number) {
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * (u1 - u0))
  return g
}

// ------------------------------------------------------------------ foliage (instanced, wind sway)

const windUniform = { value: 0 }

export function Foliage({ leaves }: { leaves: Leaf[] }) {
  const ref = useRef<THREE.InstancedMesh>(null!)
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.82 })
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uWind = windUniform
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWind;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 ip = instanceMatrix[3].xyz;
            float w = sin(uWind * 1.3 + ip.x * 0.7 + ip.z) * 0.06 + sin(uWind * 2.1 + ip.y * 3.0) * 0.03;
            transformed.x += w * (position.y + 1.0);
            transformed.z += w * 0.6 * (position.x + 1.0);
          #endif`,
        )
    }
    return m
  }, [])
  useLayoutEffect(() => {
    _q.identity()
    leaves.forEach((l, i) => {
      _q.setFromEuler(_e.set(l.x * 1.3, l.z * 0.7, l.y))
      _m.compose(_p.set(l.x, l.y, l.z), _q, _s.set(l.s, l.s * 0.62, l.s))
      ref.current.setMatrixAt(i, _m)
      ref.current.setColorAt(i, l.c)
    })
    ref.current.instanceMatrix.needsUpdate = true
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true
    ref.current.computeBoundingSphere()
  }, [leaves])
  useFrame((_, dt) => {
    windUniform.value += dt
  })
  return (
    <instancedMesh ref={ref} args={[undefined, mat, leaves.length]} castShadow receiveShadow>
      <icosahedronGeometry args={[1, 1]} />
    </instancedMesh>
  )
}

// ------------------------------------------------------------------ night light: pools + cones under lamps

function LampGlow() {
  const pools = useRef<THREE.InstancedMesh>(null!)
  const cones = useRef<THREE.InstancedMesh>(null!)
  const poolMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: radialTexture(),
        color: '#ffc27a',
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
      }),
    [],
  )
  const coneMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: coneTexture(),
        color: '#ffcf96',
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
        fog: false,
      }),
    [],
  )
  useNightBind(poolMat, 'opacity', 0, 0.7, 1.3)
  useNightBind(coneMat, 'opacity', 0, 0.16, 1.6)
  const coneH = LAMP.headY - 0.05
  useLayoutEffect(() => {
    LAMP_XS.forEach((x, i) => {
      _q.setFromEuler(_e.set(-Math.PI / 2, 0, 0))
      _m.compose(_p.set(x, 0.02, LAMP.headZ - 0.25), _q, _s.set(5.4, 5.4, 1))
      pools.current.setMatrixAt(i, _m)
      _q.identity()
      _m.compose(_p.set(x, coneH / 2, LAMP.headZ), _q, _s.set(1, 1, 1))
      cones.current.setMatrixAt(i, _m)
    })
    pools.current.instanceMatrix.needsUpdate = true
    cones.current.instanceMatrix.needsUpdate = true
  }, [coneH])
  return (
    <>
      <instancedMesh ref={pools} args={[undefined, poolMat, LAMP_XS.length]} frustumCulled={false} renderOrder={2}>
        <planeGeometry />
      </instancedMesh>
      <instancedMesh ref={cones} args={[undefined, coneMat, LAMP_XS.length]} frustumCulled={false} renderOrder={3}>
        <cylinderGeometry args={[0.18, 2.3, coneH, 20, 1, true]} />
      </instancedMesh>
    </>
  )
}

// ------------------------------------------------------------------ street

export function Street() {
  const { parts, leaves } = useMemo(() => {
    const rand = mulberry32(hashStr('street-v2'))
    const k = new Kit()
    const leaves: Leaf[] = []
    for (const f of FILLERS) addFiller(k, f, rand)
    for (const x of LAMP_XS) addLamp(k, x)
    addCables(k, rand)
    TREE_XS.forEach((x, i) => addTree(k, x, rand, leaves, i === 1 || i === 4))
    addBench(k, -11)
    addBench(k, 23)
    addArch(k)
    addFarVerge(k, rand, leaves)
    // potted plants against shop walls (outside the walkable band, z < -4.4)
    for (const [px, c] of [
      [-6.9, '#9b5a3c'],
      [-10.3, '#3d6b8f'],
      [7.2, '#9b5a3c'],
      [24.4, '#c7c0b4'],
      [32.6, '#9b5a3c'],
      [34.5, '#3d6b8f'],
    ] as [number, string][]) {
      k.cyl('paint', 0.28, 0.2, 0.5, 10, px, 0.25, F + 0.32, { color: c })
      leaves.push({ x: px, y: 0.8, z: F + 0.32, s: 0.42, c: new THREE.Color().setHSL(0.27, 0.45, 0.26) })
    }
    return { parts: k.build(), leaves }
  }, [])

  return (
    <group>
      <Ground />
      <KitMeshes parts={parts} />
      <Foliage leaves={leaves} />
      <LampGlow />
      {/* shop signs */}
      {FILLERS.map((f) => {
        const sw = Math.min(f.w - 1.2, 4.4)
        return (
          <group key={f.x} position={[f.x, 3.0, F + 0.21]}>
            <Text font={FONTS.sans} position={[0, f.sub ? 0.1 : 0, 0]} fontSize={f.sub ? 0.27 : 0.32} maxWidth={sw + 0.7} color="#fffaf0" anchorX="center" anchorY="middle" letterSpacing={0.04}>
              {f.sign}
            </Text>
            {f.sub && (
              <Text font={FONTS.sans} position={[0, -0.2, 0]} fontSize={0.13} color="#ffe8b8" anchorX="center" anchorY="middle" letterSpacing={0.12}>
                {f.sub}
              </Text>
            )}
          </group>
        )
      })}
      {/* Welcome gantry at the start of the block */}
      <Text font={FONTS.sans} position={[-38.5 + 0.13, 5.32, 2.6]} rotation={[0, Math.PI / 2, 0]} fontSize={0.62} color="#f4f6f2" anchorX="center" anchorY="middle" letterSpacing={0.06}>
        80 FEET ROAD
      </Text>
    </group>
  )
}

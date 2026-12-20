/**
 * Tree canopies for the whole city: leafy clusters (instanced, swaying in the wind) for trees near the focus and
 * two cheap blobs for every tree further away. Re-sorted only when the focus has moved ~20 m.
 * Also the shrubs along the medians.
 */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mulberry32 } from '../../game/rng'
import { leafTexture } from '../textures'
import { cityFocus } from './focus'
import { MEDIANS } from './ground'

export interface TreeSpec {
  x: number
  z: number
  /** scale (1 ≈ a 4 m trunk with a 5 m wide crown) */
  s: number
  gulmohar: boolean
  seed: number
}

const wind = { value: 0 }

function canopyMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.82 })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace(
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
  m.customProgramCacheKey = () => 'city-canopy'
  return m
}

interface Cluster {
  x: number
  y: number
  z: number
  s: number
  c: THREE.Color
}

function clustersOf(t: TreeSpec, n: number): Cluster[] {
  const rand = mulberry32(Math.floor(t.seed * 1e6))
  const out: Cluster[] = []
  const R = 2.6 * t.s
  const cy = 4.2 * t.s + 1.0 * t.s
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand()
    const rr = i === 0 ? 0 : Math.sqrt(0.35 + rand() * 0.65) * R * 0.78
    const y = cy + (1 - (rr / R) ** 2) * 0.9 * t.s + (rand() - 0.5) * 0.4
    const c = new THREE.Color().setHSL(0.21 + rand() * 0.08, 0.4 + rand() * 0.15, 0.2 + rand() * 0.1)
    out.push({ x: t.x + Math.cos(a) * rr, y, z: t.z + Math.sin(a) * rr, s: (i === 0 ? 1.7 : 1.15 + rand() * 0.4) * t.s, c })
  }
  if (t.gulmohar)
    for (let i = 0; i < 5; i++) {
      const a = rand() * Math.PI * 2
      const rr = Math.sqrt(rand()) * R * 0.8
      out.push({ x: t.x + Math.cos(a) * rr, y: cy + 0.9 * t.s + rand() * 0.3, z: t.z + Math.sin(a) * rr, s: 0.75 * t.s, c: new THREE.Color().setHSL(0.01 + rand() * 0.02, 0.85, 0.47) })
    }
  return out
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()

export function Trees({ trees, nearRadius, quality }: { trees: TreeSpec[]; nearRadius: number; quality: 'high' | 'low' }) {
  const mat = useMemo(canopyMaterial, [])
  const perTree = quality === 'high' ? 8 : 5
  const maxNear = quality === 'high' ? 420 : 160
  const { near, far, clusters } = useMemo(() => {
    const clusters = trees.map((t) => clustersOf(t, perTree))
    const near = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat, maxNear * (perTree + 5))
    const far = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat, trees.length * 2)
    near.castShadow = true
    near.receiveShadow = true
    far.receiveShadow = true
    near.frustumCulled = false
    far.frustumCulled = false
    near.count = 0
    far.count = 0
    // instance colours must exist before the first draw
    near.setColorAt(0, new THREE.Color())
    far.setColorAt(0, new THREE.Color())
    return { near, far, clusters }
  }, [trees, mat, perTree, maxNear])
  useEffect(
    () => () => {
      near.geometry.dispose()
      far.geometry.dispose()
      near.dispose()
      far.dispose()
    },
    [near, far],
  )
  // re-sort whenever the meshes are rebuilt (quality change) or the radius changes
  const last = useMemo(() => ({ x: 1e9, z: 1e9 }), [near, far, nearRadius]) // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, dt) => {
    wind.value += dt
    const fx = cityFocus.x
    const fz = cityFocus.z
    if ((fx - last.x) ** 2 + (fz - last.z) ** 2 < 400) return
    last.x = fx
    last.z = fz
    const r2 = nearRadius * nearRadius
    let ni = 0
    let fi = 0
    let nt = 0
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i]
      const d2 = (t.x - fx) ** 2 + (t.z - fz) ** 2
      if (d2 < r2 && nt < maxNear) {
        nt++
        for (const c of clusters[i]) {
          _q.setFromEuler(_e.set(c.x * 1.3, c.z * 0.7, c.y))
          _m.compose(_p.set(c.x, c.y, c.z), _q, _s.set(c.s, c.s * 0.62, c.s))
          near.setMatrixAt(ni, _m)
          near.setColorAt(ni, c.c)
          ni++
        }
      } else {
        const c0 = clusters[i][0]
        for (let k = 0; k < 2; k++) {
          const c = clusters[i][k + 1] ?? c0
          const sc = (k === 0 ? 2.3 : 1.7) * t.s
          _q.setFromEuler(_e.set(0, t.seed * 6 + k, 0))
          _m.compose(_p.set(k === 0 ? t.x : c.x, k === 0 ? c0.y : c.y + 0.3, k === 0 ? t.z : c.z), _q, _s.set(sc, sc * 0.55, sc))
          far.setMatrixAt(fi, _m)
          far.setColorAt(fi, c.c)
          fi++
        }
      }
    }
    near.count = ni
    far.count = fi
    near.instanceMatrix.needsUpdate = true
    far.instanceMatrix.needsUpdate = true
    if (near.instanceColor) near.instanceColor.needsUpdate = true
    if (far.instanceColor) far.instanceColor.needsUpdate = true
  })
  return (
    <>
      <primitive object={near} />
      <primitive object={far} />
      <MedianShrubs mat={mat} />
    </>
  )
}

function MedianShrubs({ mat }: { mat: THREE.Material }) {
  const mesh = useMemo(() => {
    const rand = mulberry32(77)
    const list: Cluster[] = []
    for (const m of MEDIANS)
      for (let a = m.from + 0.8; a < m.to - 0.8; a += 1.3 + rand() * 1.2) {
        const off = (rand() - 0.5) * (m.w - 1.2)
        const x = m.axis === 'x' ? a : m.c + off
        const z = m.axis === 'x' ? m.c + off : a
        list.push({ x, y: 0.62 + rand() * 0.15, z, s: 0.5 + rand() * 0.3 + (m.w > 3 ? 0.2 : 0), c: new THREE.Color().setHSL(0.24 + rand() * 0.07, 0.4, 0.22 + rand() * 0.08) })
      }
    const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat, list.length)
    list.forEach((l, i) => {
      _q.setFromEuler(_e.set(l.x, l.z, 0))
      _m.compose(_p.set(l.x, l.y, l.z), _q, _s.set(l.s, l.s * 0.7, l.s))
      im.setMatrixAt(i, _m)
      im.setColorAt(i, l.c)
    })
    im.instanceMatrix.needsUpdate = true
    im.computeBoundingSphere()
    im.receiveShadow = true
    return im
  }, [mat])
  return <primitive object={mesh} />
}

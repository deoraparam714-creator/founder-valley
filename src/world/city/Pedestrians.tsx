/**
 * Instanced pedestrians (visual only): one draw call for the people, one for their soft contact shadows.
 * Logic in peds.ts; here only the body mesh, a vertex-shader walk cycle (legs and arms swing about hip and shoulder),
 * per-person colours and the per-frame matrices.
 */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { hashStr, mulberry32 } from '../../game/rng'
import { radialTexture } from '../textures'
import { cityFocus } from './focus'
import { MAX_PEDS, peds, resetPeds, stepPeds } from './peds'

// parts: 0 body, 1 left leg, 2 right leg, 3 left arm, 4 right arm, 5 long skirt (saree / kurta), 6 hair bun
// tones: 0 top, 1 bottom, 2 skin, 3 hair, 4 shoes
function buildBody() {
  const parts: THREE.BufferGeometry[] = []
  const add = (g: THREE.BufferGeometry, part: number, tone: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0) => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)),
      new THREE.Vector3(sx, sy, sz),
    )
    const geo = (g.index ? g.toNonIndexed() : g).applyMatrix4(m)
    geo.deleteAttribute('uv')
    const n = geo.getAttribute('position').count
    geo.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(n).fill(part), 1))
    geo.setAttribute('aTone', new THREE.Float32BufferAttribute(new Array(n).fill(tone), 1))
    parts.push(geo)
  }
  for (const s of [-1, 1]) {
    const leg = s < 0 ? 1 : 2
    add(new THREE.BoxGeometry(0.11, 0.07, 0.25), leg, 4, s * 0.1, 0.035, 0.035)
    add(new THREE.CylinderGeometry(0.058, 0.05, 0.46, 7), leg, 1, s * 0.1, 0.3, 0)
    add(new THREE.CylinderGeometry(0.085, 0.064, 0.46, 7), leg, 1, s * 0.1, 0.74, 0)
    const arm = s < 0 ? 3 : 4
    add(new THREE.SphereGeometry(0.06, 7, 5), arm, 0, s * 0.245, 1.47, 0)
    add(new THREE.CylinderGeometry(0.052, 0.045, 0.31, 7), arm, 0, s * 0.25, 1.31, 0)
    add(new THREE.CylinderGeometry(0.042, 0.035, 0.28, 7), arm, 2, s * 0.255, 1.03, 0.01)
    add(new THREE.SphereGeometry(0.045, 6, 5), arm, 2, s * 0.258, 0.86, 0.015, 0.9, 1.3, 0.7)
  }
  add(new THREE.SphereGeometry(1, 10, 6), 0, 1, 0, 0.98, 0, 0.18, 0.12, 0.13)
  add(new THREE.CylinderGeometry(0.2, 0.16, 0.52, 10), 0, 0, 0, 1.24, 0, 1, 1, 0.62)
  add(new THREE.SphereGeometry(1, 10, 6), 0, 0, 0, 1.44, 0, 0.215, 0.11, 0.135)
  add(new THREE.CylinderGeometry(0.05, 0.055, 0.14, 7), 0, 2, 0, 1.59, 0)
  add(new THREE.SphereGeometry(1, 12, 8), 0, 2, 0, 1.745, 0.005, 0.1, 0.122, 0.112)
  add(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), 0, 3, 0, 1.765, -0.008, 0.108, 0.125, 0.12, -0.25)
  add(new THREE.BoxGeometry(0.03, 0.05, 0.04), 0, 2, 0, 1.735, 0.115)
  // long skirt / saree drape, shown for some people
  add(new THREE.CylinderGeometry(0.19, 0.27, 0.9, 12, 1, true), 5, 1, 0, 0.56, 0)
  add(new THREE.CylinderGeometry(0.2, 0.19, 0.25, 12), 5, 1, 0, 1.0, 0)
  add(new THREE.SphereGeometry(0.06, 8, 6), 6, 3, 0, 1.78, -0.115)
  const g = mergeGeometries(parts)!
  g.computeBoundingSphere()
  return g
}

const TOPS = ['#f2f0ea', '#9cc3e6', '#2f4b7c', '#7a2a35', '#d9a441', '#5b6b3a', '#e7d6c2', '#4d8fa8', '#c75b39', '#a8a8b0', '#ffffff', '#30343a']
const BOTTOMS = ['#2b2f3a', '#1d1f24', '#c2b08a', '#5a6270', '#3b4f73', '#4a3b2f', '#6d6f73']
const SAREES = ['#b0206a', '#1f8a8a', '#e0702a', '#7dc4a2', '#7a1e2c', '#d4a017', '#4a3a9a', '#c83c3c']

function pedMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff' })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aPart;
        attribute float aTone;
        attribute vec3 iTop;
        attribute vec3 iBottom;
        attribute vec2 iLook;
        attribute vec2 iAnim;
        varying vec3 vPedCol;
        vec3 pedSwing(vec3 p, float pivotY, float ang) {
          p.y -= pivotY;
          float c = cos(ang), s = sin(ang);
          p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
          p.y += pivotY;
          return p;
        }`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float sw = sin(iAnim.x) * iAnim.y;
          float skirt = iLook.y;
          if (aPart > 0.5 && aPart < 2.5) {
            float sg = aPart < 1.5 ? 1.0 : -1.0;
            transformed = pedSwing(transformed, 0.96, sw * sg * mix(0.5, 0.22, skirt));
          } else if (aPart > 2.5 && aPart < 4.5) {
            float sg = aPart < 3.5 ? -1.0 : 1.0;
            transformed = pedSwing(transformed, 1.47, sw * sg * 0.42);
          } else if (aPart > 4.5 && skirt < 0.5) {
            transformed = vec3(0.0, 1.0, 0.0);
          }
          transformed.y += abs(cos(iAnim.x)) * 0.035 * iAnim.y;
          vec3 skin = mix(vec3(0.62, 0.42, 0.30), vec3(0.30, 0.19, 0.12), iLook.x);
          vPedCol = aTone < 0.5 ? iTop : aTone < 1.5 ? iBottom : aTone < 2.5 ? skin : aTone < 3.5 ? vec3(0.05, 0.045, 0.04) : vec3(0.12, 0.1, 0.09);
        }`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPedCol;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse * vPedCol, opacity );')
  }
  return m
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _y = new THREE.Vector3(0, 1, 0)
const _flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0))
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0)

export function Pedestrians({ count, radius }: { count: number; radius: number }) {
  const { geo, mat, blobGeo, blobMat, scale } = useMemo(() => {
    const geo = buildBody()
    const rand = mulberry32(hashStr('ped-looks'))
    const top = new Float32Array(MAX_PEDS * 3)
    const bottom = new Float32Array(MAX_PEDS * 3)
    const look = new Float32Array(MAX_PEDS * 2)
    const scale = new Float32Array(MAX_PEDS)
    const c = new THREE.Color()
    for (let i = 0; i < MAX_PEDS; i++) {
      const saree = rand() < 0.3
      c.set(saree ? SAREES[(rand() * SAREES.length) | 0] : TOPS[(rand() * TOPS.length) | 0]).toArray(top, i * 3)
      if (saree) {
        // drape a shade off the blouse colour
        c.multiplyScalar(0.8 + rand() * 0.15).toArray(bottom, i * 3)
      } else c.set(BOTTOMS[(rand() * BOTTOMS.length) | 0]).toArray(bottom, i * 3)
      look[i * 2] = rand()
      look[i * 2 + 1] = saree ? 1 : 0
      scale[i] = (saree ? 0.9 : 0.94) + rand() * 0.1
    }
    geo.setAttribute('iTop', new THREE.InstancedBufferAttribute(top, 3))
    geo.setAttribute('iBottom', new THREE.InstancedBufferAttribute(bottom, 3))
    geo.setAttribute('iLook', new THREE.InstancedBufferAttribute(look, 2))
    const anim = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PEDS * 2), 2)
    anim.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('iAnim', anim)
    const blobGeo = new THREE.PlaneGeometry(1, 1)
    const blobMat = new THREE.MeshBasicMaterial({ color: '#000000', map: radialTexture(), transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })
    return { geo, mat: pedMaterial(), blobGeo, blobMat, scale }
  }, [])
  useEffect(
    () => () => {
      geo.dispose()
      mat.dispose()
      blobGeo.dispose()
      blobMat.dispose()
      resetPeds()
    },
    [geo, mat, blobGeo, blobMat],
  )

  const body = useRef<THREE.InstancedMesh>(null!)
  const blob = useRef<THREE.InstancedMesh>(null!)
  useFrame((_, dt) => {
    stepPeds(dt, performance.now() / 1000, cityFocus.x, cityFocus.z, count, radius)
    const B = body.current
    const S = blob.current
    const anim = geo.getAttribute('iAnim') as THREE.InstancedBufferAttribute
    const a = anim.array as Float32Array
    for (let i = 0; i < count; i++) {
      if (peds.st[i] === 0) {
        B.setMatrixAt(i, ZERO)
        S.setMatrixAt(i, ZERO)
        continue
      }
      const x = peds.x[i] + peds.ex[i]
      const z = peds.z[i] + peds.ez[i]
      const k = scale[i]
      _q.setFromAxisAngle(_y, peds.h[i])
      _m.compose(_p.set(x, 0, z), _q, _s.set(k, k, k))
      B.setMatrixAt(i, _m)
      _m.compose(_p.set(x, 0.015, z), _flat, _s.set(0.75, 0.75, 1))
      S.setMatrixAt(i, _m)
      a[i * 2] = peds.phase[i]
      a[i * 2 + 1] = Math.min(1, peds.v[i] / 1.3)
    }
    B.count = S.count = count
    B.instanceMatrix.needsUpdate = true
    S.instanceMatrix.needsUpdate = true
    anim.needsUpdate = true
  })

  return (
    <group name="city-peds">
      <instancedMesh ref={body} args={[geo, mat, MAX_PEDS]} frustumCulled={false} receiveShadow />
      <instancedMesh ref={blob} args={[blobGeo, blobMat, MAX_PEDS]} frustumCulled={false} renderOrder={1} />
    </group>
  )
}

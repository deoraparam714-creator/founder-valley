import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { hashStr, mulberry32 } from '../game/rng'
import { atmo, skyUniforms } from './env/atmoState'
import { leafTexture } from './textures'

/**
 * Time-of-day sky dome: gradient, sun/moon disc + glow, drifting clouds, stars at night.
 * All colours come from `skyUniforms`, which Atmosphere.tsx blends every frame.
 */
export function SkyDome() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: skyUniforms,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_Position = p.xyww; // always at the far plane
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 below;
          uniform vec3 sunColor; uniform vec3 cloudColor; uniform vec3 sunDir;
          uniform float cloudAmt; uniform float night; uniform float time;
          varying vec3 vDir;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p) {
            vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
          }
          float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
          void main() {
            vec3 d = normalize(vDir);
            float h = d.y;
            vec3 c = mix(horizon, mid, smoothstep(0.0, 0.28, h));
            c = mix(c, top, smoothstep(0.22, 0.9, h));
            float s = max(dot(d, sunDir), 0.0);
            float day = 1.0 - night;
            // broad glow toward the sun, strongest near the horizon
            c += sunColor * (pow(s, 5.0) * 0.32 * day + pow(s, 48.0) * 0.45) * (1.0 - smoothstep(0.0, 0.7, h) * 0.6);
            // clouds on a virtual plane
            vec2 uv = d.xz / max(h + 0.12, 0.05) * 1.3 + vec2(time * 0.004, time * 0.0015);
            float cl = smoothstep(0.48, 0.82, fbm(uv)) * smoothstep(0.015, 0.2, h) * cloudAmt;
            float lit = 0.6 + 0.4 * pow(s, 3.0);
            c = mix(c, cloudColor * lit, cl * 0.85);
            // sun / moon disc
            float disc = smoothstep(0.99955, 0.99975, s);
            c += mix(sunColor * 6.0, vec3(0.75, 0.8, 0.9) * 1.6, night) * disc * (1.0 - cl * 0.9);
            // stars
            if (night > 0.01) {
              vec2 sp = vec2(atan(d.z, d.x) * 160.0, asin(clamp(h, -1.0, 1.0)) * 160.0);
              vec2 cell = floor(sp);
              float r = hash(cell);
              vec2 off = vec2(hash(cell + 3.1), hash(cell + 7.7));
              float star = step(0.985, r) * smoothstep(0.16, 0.0, length(fract(sp) - off));
              c += vec3(0.85, 0.9, 1.0) * star * night * smoothstep(0.06, 0.3, h) * (1.0 - cl) * (0.4 + 0.6 * hash(cell + 1.3));
            }
            if (h < 0.0) c = mix(horizon, below, smoothstep(0.0, -0.08, h));
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  useFrame((_, dt) => {
    skyUniforms.time.value += dt
  })
  return (
    <mesh material={mat} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[480, 32, 16]} />
    </mesh>
  )
}

interface SkyBox {
  x: number
  z: number
  w: number
  h: number
  d: number
  color: THREE.Color
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()

/**
 * The horizon ring: the rest of Bengaluru beyond the playable city. Mid-rise blocks in plaster and concrete tones
 * with procedural windows (lit at night, world-space shader), rooftop water tanks, aviation lights on the tallest
 * towers and a band of rain-tree canopy, all on a loop 90-220 m outside the city edge. It does its own haze (it sits
 * far beyond the scene fog), fading toward the fog colour with distance. Instanced: 4 draw calls.
 */
// city bounds (plan.ts CITY): x -345..345, z -275..290
const RING_CX = 0
const RING_CZ = 7
const RING_AX = 345
const RING_AZ = 283

/** A point on a rounded-rectangle loop `off` metres outside the city edge, at parameter t in [0, 1). */
function ringPoint(t: number, off: number): [number, number] {
  // superellipse (n = 6): hugs the rectangular city edge with soft corners
  const a = t * Math.PI * 2
  const c = Math.cos(a)
  const s = Math.sin(a)
  const n = 6
  const x = Math.sign(c) * Math.abs(c) ** (2 / n)
  const z = Math.sign(s) * Math.abs(s) ** (2 / n)
  return [RING_CX + x * (RING_AX + off), RING_CZ + z * (RING_AZ + off)]
}

const HAZE_GLSL = `
  {
    float hd = length(vFvW.xz - cameraPosition.xz);
    float hz = mix(0.3, 0.78, smoothstep(80.0, 650.0, hd));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogC, hz);
  }
  #include <dithering_fragment>`

/** Haze toward the fog colour for materials outside the scene fog (world position comes from vFvW). */
function patchHaze(shader: THREE.WebGLProgramParametersWithUniforms, withWorldPos: boolean) {
  shader.uniforms.uFogC = { value: atmo.fogColor }
  if (withWorldPos)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFvW;').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 fvw = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        fvw = instanceMatrix * fvw;
      #endif
      vFvW = (modelMatrix * fvw).xyz;`,
    )
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nuniform vec3 uFogC;${withWorldPos ? '\nvarying vec3 vFvW;' : ''}`)
    .replace('#include <dithering_fragment>', HAZE_GLSL)
}

export function Skyline() {
  const { boxes, tanks, beacons, trees } = useMemo(() => {
    const rand = mulberry32(hashStr('skyline-ring'))
    const out: SkyBox[] = []
    const tones = ['#c9c0b0', '#b8b2a6', '#d8cfbd', '#a9a59d', '#c4b49a', '#9fa7ab', '#d6c7b4', '#b5a48c']
    const L = 2 * Math.PI * 600
    for (let row = 0; row < 3; row++) {
      const off = 95 + row * 42
      // clusters of towers here and there (other CBDs, apartment complexes on the ring road)
      for (let u = rand() * 20; u < L; u += 12 + rand() * 16) {
        const t = u / L
        const cluster = Math.sin(t * 37 + row) * Math.sin(t * 11.3) > 0.45
        const tall = (row > 0 && rand() < 0.08) || (cluster && rand() < 0.5)
        const h = 9 + rand() * (row === 0 ? 12 : 22) + (tall ? 28 + rand() * 30 : 0)
        const [x, z] = ringPoint(t, off + (rand() - 0.5) * 24)
        out.push({
          x,
          z,
          w: 12 + rand() * 16,
          h,
          d: 10 + rand() * 12,
          color: new THREE.Color(tall ? (rand() < 0.5 ? '#7d8a94' : '#8f9aa0') : tones[(rand() * tones.length) | 0]).multiplyScalar(0.85 + rand() * 0.2),
        })
      }
    }
    const tanks: { x: number; y: number; z: number }[] = []
    for (const b of out)
      if (b.h < 30 && rand() < 0.6) {
        const n = 1 + ((rand() * 3) | 0)
        for (let k = 0; k < n; k++) tanks.push({ x: b.x + (rand() - 0.5) * (b.w * 0.6), y: b.h - 0.5, z: b.z + (rand() - 0.5) * (b.d * 0.6) })
      }
    const beacons = out.filter((b) => b.h > 42).map((b) => ({ x: b.x, y: b.h - 0.3, z: b.z }))
    const trees: { x: number; y: number; z: number; s: number; c: THREE.Color }[] = []
    for (let u = 0; u < L; u += 5 + rand() * 7) {
      const s = 3 + rand() * 3.5
      const [x, z] = ringPoint(u / L, 55 + rand() * 25)
      trees.push({ x, y: 3.5 + s * 0.6, z, s: s * 1.2, c: new THREE.Color().setHSL(0.24 + rand() * 0.06, 0.32, 0.18 + rand() * 0.1) })
    }
    return { boxes: out, tanks, beacons, trees }
  }, [])

  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, fog: false })
    m.onBeforeCompile = (shader) => {
      patchHaze(shader, false)
      shader.uniforms.uNight = skyUniforms.night
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vFvW;\nvarying vec3 vFvN;')
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vec4 fvw = vec4(transformed, 1.0);
          vec3 fvn = objectNormal;
          #ifdef USE_INSTANCING
            fvw = instanceMatrix * fvw;
            fvn = mat3(instanceMatrix) * fvn;
          #endif
          vFvW = (modelMatrix * fvw).xyz;
          vFvN = normalize(mat3(modelMatrix) * fvn);`,
        )
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uNight;
          varying vec3 vFvW;
          varying vec3 vFvN;
          float fvHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            float side = 1.0 - step(0.5, abs(vFvN.y));
            float a = abs(vFvN.z) > abs(vFvN.x) ? vFvW.x : vFvW.z;
            vec2 g = vec2(a / 1.4, vFvW.y / 1.25);
            vec2 cell = floor(g);
            vec2 f = fract(g);
            float win = step(0.25, f.x) * step(f.x, 0.75) * step(0.3, f.y) * step(f.y, 0.8) * side * step(2.0, cell.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45 + vec3(0.02, 0.03, 0.04), win * 0.8);
            float lit = step(0.58, fvHash(cell + floor(vFvW.z * 0.3) * 17.0));
            vec3 wc = mix(vec3(1.0, 0.72, 0.42), vec3(0.75, 0.85, 1.0), step(0.85, fvHash(cell * 1.7)));
            totalEmissiveRadiance += win * lit * uNight * wc * 1.4;
          }`,
        )
    }
    return m
  }, [])

  const hazed = useMemo(() => {
    const tank = new THREE.MeshStandardMaterial({ color: '#26282a', roughness: 0.7, fog: false })
    tank.onBeforeCompile = (sh) => patchHaze(sh, true)
    const tree = new THREE.MeshStandardMaterial({ roughness: 0.95, map: leafTexture(), alphaTest: 0.42, side: THREE.DoubleSide, fog: false })
    tree.onBeforeCompile = (sh) => patchHaze(sh, true)
    return { tank, tree }
  }, [])

  const boxRef = useRef<THREE.InstancedMesh>(null!)
  const tankRef = useRef<THREE.InstancedMesh>(null!)
  const beaconRef = useRef<THREE.InstancedMesh>(null!)
  const treeRef = useRef<THREE.InstancedMesh>(null!)
  useLayoutEffect(() => {
    _q.identity()
    boxes.forEach((b, i) => {
      _m.compose(_p.set(b.x, b.h / 2 - 0.5, b.z), _q, _s.set(b.w, b.h, b.d))
      boxRef.current.setMatrixAt(i, _m)
      boxRef.current.setColorAt(i, b.color)
    })
    boxRef.current.instanceMatrix.needsUpdate = true
    if (boxRef.current.instanceColor) boxRef.current.instanceColor.needsUpdate = true
    tanks.forEach((t, i) => {
      _m.compose(_p.set(t.x, t.y + 1.2, t.z), _q, _s.set(2, 2, 2))
      tankRef.current.setMatrixAt(i, _m)
    })
    tankRef.current.instanceMatrix.needsUpdate = true
    beacons.forEach((t, i) => {
      _m.compose(_p.set(t.x, t.y + 0.8, t.z), _q, _s.set(3, 3, 3))
      beaconRef.current.setMatrixAt(i, _m)
    })
    beaconRef.current.instanceMatrix.needsUpdate = true
    trees.forEach((t, i) => {
      _m.compose(_p.set(t.x, t.y, t.z), _q, _s.set(t.s, t.s * 0.8, t.s))
      treeRef.current.setMatrixAt(i, _m)
      treeRef.current.setColorAt(i, t.c)
    })
    treeRef.current.instanceMatrix.needsUpdate = true
    if (treeRef.current.instanceColor) treeRef.current.instanceColor.needsUpdate = true
  }, [boxes, tanks, beacons, trees])

  return (
    <group>
      <instancedMesh ref={boxRef} args={[undefined, mat, boxes.length]} frustumCulled={false}>
        <boxGeometry />
      </instancedMesh>
      <instancedMesh ref={tankRef} args={[undefined, hazed.tank, tanks.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.6, 0.6, 1.2, 8]} />
      </instancedMesh>
      <instancedMesh ref={beaconRef} args={[undefined, undefined, Math.max(1, beacons.length)]} frustumCulled={false}>
        <sphereGeometry args={[0.35, 8, 6]} />
        <meshBasicMaterial color="#ff2a2a" toneMapped={false} fog={false} />
      </instancedMesh>
      <instancedMesh ref={treeRef} args={[undefined, hazed.tree, trees.length]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 1]} />
      </instancedMesh>
    </group>
  )
}

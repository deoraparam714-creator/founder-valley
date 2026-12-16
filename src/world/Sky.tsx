import { useMemo } from 'react'
import * as THREE from 'three'
import { PALETTE } from './layout'
import { hashStr, mulberry32 } from '../game/rng'

/** Dusk gradient dome + low sun. */
export function SkyDome() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color(PALETTE.skyTop) },
          mid: { value: new THREE.Color(PALETTE.skyMid) },
          horizon: { value: new THREE.Color(PALETTE.skyHorizon) },
          sunDir: { value: new THREE.Vector3(-0.55, 0.06, -0.83).normalize() },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sunDir;
          varying vec3 vDir;
          void main() {
            float h = clamp(vDir.y, -0.2, 1.0);
            vec3 c = mix(horizon, mid, smoothstep(0.0, 0.22, h));
            c = mix(c, top, smoothstep(0.18, 0.75, h));
            float s = max(dot(normalize(vDir), sunDir), 0.0);
            c += vec3(1.0, 0.62, 0.35) * pow(s, 18.0) * 0.55;
            c += vec3(1.0, 0.85, 0.55) * pow(s, 400.0) * 1.2;
            if (h < 0.0) c = mix(horizon, vec3(0.42, 0.24, 0.36), smoothstep(0.0, -0.2, h));
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    [],
  )
  return (
    <mesh material={mat} renderOrder={-10}>
      <sphereGeometry args={[480, 32, 16]} />
    </mesh>
  )
}

function windowTexture(seed: number, lit = 0.45) {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, 64, 128)
  const rand = mulberry32(seed)
  for (let y = 4; y < 124; y += 8) {
    for (let x = 4; x < 60; x += 8) {
      if (rand() < lit) {
        const warm = rand() < 0.75
        g.fillStyle = warm ? `rgba(255,${190 + ((rand() * 50) | 0)},120,1)` : 'rgba(150,220,255,1)'
        g.fillRect(x, y, 5, 4)
      }
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.NearestFilter
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Distant downtown silhouettes with lit windows, fading into the fog. */
export function Skyline() {
  const items = useMemo(() => {
    const rand = mulberry32(hashStr('skyline'))
    const out: { x: number; z: number; w: number; h: number; d: number; tex: number; color: string }[] = []
    const colors = ['#3b2850', '#46305c', '#342446', '#4d3460']
    for (let row = 0; row < 3; row++) {
      const z = -34 - row * 26
      for (let x = -150; x < 150; x += 7 + rand() * 9) {
        const h = 10 + rand() * (row === 1 ? 46 : 30) + (Math.abs(x) < 40 ? rand() * 18 : 0)
        out.push({ x, z: z - rand() * 10, w: 5 + rand() * 7, h, d: 6 + rand() * 6, tex: (rand() * 4) | 0, color: colors[(rand() * colors.length) | 0] })
      }
    }
    return out
  }, [])
  const mats = useMemo(
    () =>
      [0, 1, 2, 3].map((i) => {
        const t = windowTexture(100 + i, 0.32 + i * 0.06)
        return { t }
      }),
    [],
  )
  return (
    <group>
      {items.map((b, i) => {
        const tex = mats[b.tex].t.clone()
        tex.repeat.set(Math.max(1, Math.round(b.w / 4)), Math.max(1, Math.round(b.h / 8)))
        tex.needsUpdate = true
        return (
          <mesh key={i} position={[b.x, b.h / 2 - 0.5, b.z]}>
            <boxGeometry args={[b.w, b.h, b.d]} />
            <meshStandardMaterial color={b.color} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={1.1} roughness={0.9} />
          </mesh>
        )
      })}
      {/* Rooftop beacons on the tallest towers */}
      {items
        .filter((b) => b.h > 48)
        .map((b, i) => (
          <mesh key={'b' + i} position={[b.x, b.h - 0.2, b.z]}>
            <sphereGeometry args={[0.45, 8, 8]} />
            <meshBasicMaterial color="#ff4d6d" toneMapped={false} />
          </mesh>
        ))}
      {/* Far hills */}
      {[-180, -90, 0, 90, 180].map((x, i) => (
        <mesh key={'h' + i} position={[x, -4, -230 - (i % 2) * 30]} rotation={[0, i, 0]}>
          <coneGeometry args={[90 + (i % 3) * 20, 38 + (i % 2) * 14, 6]} />
          <meshBasicMaterial color={i % 2 ? '#6b3a6b' : '#7c4576'} fog={false} />
        </mesh>
      ))}
    </group>
  )
}

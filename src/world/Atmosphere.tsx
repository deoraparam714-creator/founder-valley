/**
 * Time of day for the street: sky, fog, sun/moon, hemisphere fill, environment reflections and night lights.
 *
 * Reads `life.time` from the store ('morning' | 'day' | 'evening' | 'night') and blends to the new look over ~2 s
 * in useFrame (no React re-render per frame). Other components read the blended state from `atmo`
 * (re-exported here) or bind material properties with `nightBind` / `useNightBind`.
 *
 * Replaces in World.tsx: <color attach="background">, <fog>, <hemisphereLight>, <ambientLight>, <SunLight/>, <SkyDome/>.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { TimeOfDay } from '../game/life'
import { useGame } from '../game/store'
import { applyNightBindings, atmo, skyUniforms } from './env/atmoState'
import { CITY_LIGHTS, nearestLights } from './city/lights'
import { cityFocus } from './city/focus'
import { cityDetailFor, useGraphics } from './graphics'
import { SkyDome } from './Sky'

export { atmo, nightBind, useNightBind } from './env/atmoState'

interface Look {
  skyTop: THREE.Color
  skyMid: THREE.Color
  skyHorizon: THREE.Color
  below: THREE.Color
  cloud: THREE.Color
  cloudAmt: number
  sunColor: THREE.Color
  sunInt: number
  sunDir: THREE.Vector3
  shadow: number
  hemiSky: THREE.Color
  hemiGround: THREE.Color
  hemiInt: number
  fog: THREE.Color
  fogNear: number
  fogFar: number
  envInt: number
  night: number
  dusk: number
}

function look(p: {
  skyTop: string
  skyMid: string
  skyHorizon: string
  below: string
  cloud: string
  cloudAmt: number
  sunColor: string
  sunInt: number
  sunDir: [number, number, number]
  shadow: number
  hemiSky: string
  hemiGround: string
  hemiInt: number
  fog: string
  fogNear: number
  fogFar: number
  envInt: number
  night: number
  dusk: number
}): Look {
  return {
    ...p,
    skyTop: new THREE.Color(p.skyTop),
    skyMid: new THREE.Color(p.skyMid),
    skyHorizon: new THREE.Color(p.skyHorizon),
    below: new THREE.Color(p.below),
    cloud: new THREE.Color(p.cloud),
    sunColor: new THREE.Color(p.sunColor),
    sunDir: new THREE.Vector3(...p.sunDir).normalize(),
    hemiSky: new THREE.Color(p.hemiSky),
    hemiGround: new THREE.Color(p.hemiGround),
    fog: new THREE.Color(p.fog),
  }
}

/** The four looks. Sun directions point TOWARDS the light; building fronts face +z, the street runs along x. */
export const LOOKS: Record<TimeOfDay, Look> = {
  // soft warm-white sun low in the east (+x), haze, pale blue sky with a warm horizon, long soft shadows
  morning: look({
    skyTop: '#5d8fc9',
    skyMid: '#9cc0e0',
    skyHorizon: '#f1dcc4',
    below: '#d9d4c8',
    cloud: '#fff1e2',
    cloudAmt: 0.35,
    sunColor: '#ffe2c0',
    sunInt: 4.2,
    sunDir: [0.75, 0.33, 0.6],
    shadow: 0.8,
    hemiSky: '#c4d6ea',
    hemiGround: '#8c7c66',
    hemiInt: 0.32,
    fog: '#dcd9d0',
    fogNear: 18,
    fogFar: 125,
    envInt: 0.45,
    night: 0,
    dusk: 0,
  }),
  // higher, neutral sun, blue sky, crisp shadows
  day: look({
    skyTop: '#2f6fbf',
    skyMid: '#6ea6dc',
    skyHorizon: '#cddfee',
    below: '#c5ccd2',
    cloud: '#ffffff',
    cloudAmt: 0.45,
    sunColor: '#fff4e4',
    sunInt: 4.0,
    sunDir: [0.25, 0.86, 0.45],
    shadow: 0.92,
    hemiSky: '#cfe0f5',
    hemiGround: '#857561',
    hemiInt: 0.4,
    fog: '#c9d6e1',
    fogNear: 45,
    fogFar: 230,
    envInt: 0.55,
    night: 0,
    dusk: 0,
  }),
  // golden hour into sunset: sun low in the west (-x), orange/pink horizon (the signature shot)
  evening: look({
    skyTop: '#2b3a6c',
    skyMid: '#a8667a',
    skyHorizon: '#ff9558',
    below: '#c87a62',
    cloud: '#ffb78f',
    cloudAmt: 0.55,
    sunColor: '#ffa35c',
    sunInt: 4.4,
    sunDir: [-0.78, 0.24, 0.58],
    shadow: 0.85,
    hemiSky: '#ffc9a8',
    hemiGround: '#574457',
    hemiInt: 0.4,
    fog: '#cf8a70',
    fogNear: 22,
    fogFar: 135,
    envInt: 0.45,
    night: 0.42,
    dusk: 1,
  }),
  // deep blue sky, moonlight, lamps on, signs and windows glowing, darker fog
  night: look({
    skyTop: '#03060e',
    skyMid: '#0a1430',
    skyHorizon: '#1e2840',
    below: '#10141c',
    cloud: '#1a2236',
    cloudAmt: 0.4,
    sunColor: '#9fb6ff',
    sunInt: 0.5,
    sunDir: [-0.35, 0.75, 0.55],
    shadow: 0.55,
    hemiSky: '#33456e',
    hemiGround: '#14141a',
    hemiInt: 0.3,
    fog: '#0e1424',
    fogNear: 18,
    fogFar: 120,
    envInt: 0.35,
    night: 1,
    dusk: 0,
  }),
}

function cloneLook(l: Look): Look {
  return {
    ...l,
    skyTop: l.skyTop.clone(),
    skyMid: l.skyMid.clone(),
    skyHorizon: l.skyHorizon.clone(),
    below: l.below.clone(),
    cloud: l.cloud.clone(),
    sunColor: l.sunColor.clone(),
    sunDir: l.sunDir.clone(),
    hemiSky: l.hemiSky.clone(),
    hemiGround: l.hemiGround.clone(),
    fog: l.fog.clone(),
  }
}

function copyLook(dst: Look, src: Look) {
  dst.skyTop.copy(src.skyTop)
  dst.skyMid.copy(src.skyMid)
  dst.skyHorizon.copy(src.skyHorizon)
  dst.below.copy(src.below)
  dst.cloud.copy(src.cloud)
  dst.sunColor.copy(src.sunColor)
  dst.sunDir.copy(src.sunDir)
  dst.hemiSky.copy(src.hemiSky)
  dst.hemiGround.copy(src.hemiGround)
  dst.fog.copy(src.fog)
  dst.cloudAmt = src.cloudAmt
  dst.sunInt = src.sunInt
  dst.shadow = src.shadow
  dst.hemiInt = src.hemiInt
  dst.fogNear = src.fogNear
  dst.fogFar = src.fogFar
  dst.envInt = src.envInt
  dst.night = src.night
  dst.dusk = src.dusk
}

const L = THREE.MathUtils.lerp
function lerpLook(dst: Look, a: Look, b: Look, t: number) {
  dst.skyTop.lerpColors(a.skyTop, b.skyTop, t)
  dst.skyMid.lerpColors(a.skyMid, b.skyMid, t)
  dst.skyHorizon.lerpColors(a.skyHorizon, b.skyHorizon, t)
  dst.below.lerpColors(a.below, b.below, t)
  dst.cloud.lerpColors(a.cloud, b.cloud, t)
  dst.sunColor.lerpColors(a.sunColor, b.sunColor, t)
  dst.sunDir.lerpVectors(a.sunDir, b.sunDir, t).normalize()
  dst.hemiSky.lerpColors(a.hemiSky, b.hemiSky, t)
  dst.hemiGround.lerpColors(a.hemiGround, b.hemiGround, t)
  dst.fog.lerpColors(a.fog, b.fog, t)
  dst.cloudAmt = L(a.cloudAmt, b.cloudAmt, t)
  dst.sunInt = L(a.sunInt, b.sunInt, t)
  dst.shadow = L(a.shadow, b.shadow, t)
  dst.hemiInt = L(a.hemiInt, b.hemiInt, t)
  dst.fogNear = L(a.fogNear, b.fogNear, t)
  dst.fogFar = L(a.fogFar, b.fogFar, t)
  dst.envInt = L(a.envInt, b.envInt, t)
  dst.night = L(a.night, b.night, t)
  dst.dusk = L(a.dusk, b.dusk, t)
}

// ------------------------------------------------------------------ environment map (no network)

/** A tiny scene that stands in for "the city around you" for reflections: sky gradient, sun blob, ground, a few blocks, street lights. */
function buildEnvScene(l: Look) {
  const scene = new THREE.Scene()
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(50, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: l.skyTop.clone() },
        mid: { value: l.skyMid.clone() },
        horizon: { value: l.skyHorizon.clone() },
        ground: { value: l.hemiGround.clone().lerp(l.fog, 0.35) },
        sunColor: { value: l.sunColor.clone().multiplyScalar(l.night > 0.9 ? 0.6 : 1.0) },
        sunDir: { value: l.sunDir.clone() },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 top, mid, horizon, ground, sunColor, sunDir; varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir); float h = d.y;
          vec3 c = mix(horizon, mid, smoothstep(0.0, 0.3, h)); c = mix(c, top, smoothstep(0.25, 0.9, h));
          float s = max(dot(d, sunDir), 0.0);
          c += sunColor * (pow(s, 6.0) * 0.25 + pow(s, 400.0) * 6.0);
          c = mix(c, ground, smoothstep(0.0, -0.06, h));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  )
  scene.add(sky)
  // city blocks around the horizon (dark in reflections, with lit windows at night)
  const blockMat = new THREE.MeshBasicMaterial({ color: l.fog.clone().multiplyScalar(0.45 + (1 - l.night) * 0.25) })
  const rand = (i: number) => (Math.sin(i * 91.7) * 43758.5453) % 1
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    const h = 4 + Math.abs(rand(i)) * 9
    const b = new THREE.Mesh(new THREE.BoxGeometry(8, h, 4), blockMat)
    b.position.set(Math.cos(a) * 30, h / 2 - 1, Math.sin(a) * 30)
    b.lookAt(0, h / 2 - 1, 0)
    scene.add(b)
  }
  if (l.night > 0.3) {
    const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc27a').multiplyScalar(6 * l.night) })
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), lampMat)
      const a = (i / 10) * Math.PI * 2 + 0.3
      m.position.set(Math.cos(a) * 14, 5, Math.sin(a) * 14)
      scene.add(m)
    }
  }
  return scene
}

function disposeScene(s: THREE.Scene) {
  s.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh) {
      m.geometry.dispose()
      ;(m.material as THREE.Material).dispose()
    }
  })
}

// ------------------------------------------------------------------ component

const _target = new THREE.Vector3()
const MAX_LAMPS = 4
const lampIdx = new Int32Array(MAX_LAMPS)
const lampDist = new Float32Array(MAX_LAMPS)

/** Reads the current time of day from the store (falls back to 'evening' until life.time exists). */
function useTimeOfDay(): TimeOfDay {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return useGame((s) => (s as any).life?.time ?? 'evening') as TimeOfDay
}

export function Atmosphere({ time: forced }: { time?: TimeOfDay } = {}) {
  const storeTime = useTimeOfDay()
  const time = forced ?? storeTime
  const quality = useGraphics((s) => s.quality)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)

  const sun = useRef<THREE.DirectionalLight>(null!)
  const hemi = useRef<THREE.HemisphereLight>(null!)
  const fog = useRef<THREE.Fog>(null!)
  const bg = useRef<THREE.Color>(null!)
  const lamps = useRef<(THREE.PointLight | null)[]>([])

  const blend = useMemo(() => {
    const cur = cloneLook(LOOKS[time])
    atmo.time = time
    atmo.night = cur.night
    atmo.dusk = cur.dusk
    atmo.sunDir.copy(cur.sunDir)
    return { cur, from: cloneLook(cur), to: LOOKS[time], t: 1, applied: false, env: time }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // environment maps, one per look, generated on demand through PMREM (no HDR download)
  const envs = useMemo(() => new Map<TimeOfDay, THREE.WebGLRenderTarget>(), [])
  const pmrem = useMemo(() => new THREE.PMREMGenerator(gl), [gl])
  const envFor = (t: TimeOfDay) => {
    let rt = envs.get(t)
    if (!rt) {
      const s = buildEnvScene(LOOKS[t])
      rt = pmrem.fromScene(s, 0.02, 0.1, 100)
      disposeScene(s)
      envs.set(t, rt)
    }
    return rt.texture
  }

  useEffect(() => {
    if (blend.to === LOOKS[time]) return
    copyLook(blend.from, blend.cur)
    blend.to = LOOKS[time]
    blend.t = 0
    atmo.time = time
    envFor(time) // warm the target env map now, swap it in mid-blend
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [time])

  useEffect(() => {
    scene.environment = envFor(blend.env)
    return () => {
      scene.environment = null
      for (const rt of envs.values()) rt.dispose()
      envs.clear()
      pmrem.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, pmrem])

  // shadow map size follows the quality setting
  const shadowSize = quality === 'high' ? 2048 : 1024
  useEffect(() => {
    const l = sun.current
    if (!l) return
    l.shadow.mapSize.set(shadowSize, shadowSize)
    l.shadow.map?.dispose()
    l.shadow.map = null
  }, [shadowSize])

  const knobs = cityDetailFor(quality)
  const nLamps = Math.min(MAX_LAMPS, knobs.lamps)
  const lampTick = useRef(0)

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const b = blend
    if (b.t < 1 || !b.applied) {
      b.t = Math.min(1, b.t + dt / 2)
      const s = b.t * b.t * (3 - 2 * b.t)
      lerpLook(b.cur, b.from, b.to, s)
      const c = b.cur
      // sky
      skyUniforms.top.value.copy(c.skyTop)
      skyUniforms.mid.value.copy(c.skyMid)
      skyUniforms.horizon.value.copy(c.skyHorizon)
      skyUniforms.below.value.copy(c.below)
      skyUniforms.sunColor.value.copy(c.sunColor)
      skyUniforms.cloudColor.value.copy(c.cloud)
      skyUniforms.cloudAmt.value = c.cloudAmt
      skyUniforms.night.value = c.night
      atmo.sunDir.copy(c.sunDir) // skyUniforms.sunDir shares this vector
      atmo.night = c.night
      atmo.dusk = c.dusk
      // lights / fog / background
      sun.current.color.copy(c.sunColor)
      sun.current.intensity = c.sunInt
      const sh = sun.current.shadow as THREE.LightShadow & { intensity?: number }
      if ('intensity' in sh) sh.intensity = c.shadow
      hemi.current.color.copy(c.hemiSky)
      hemi.current.groundColor.copy(c.hemiGround)
      hemi.current.intensity = c.hemiInt
      fog.current.color.copy(c.fog)
      bg.current.copy(c.skyHorizon)
      ;(scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = c.envInt
      if (s > 0.5 && b.env !== atmo.time) {
        b.env = atmo.time
        scene.environment = envFor(b.env)
      }
      applyNightBindings()
      b.applied = true
    }

    // fog: tighter on low quality (less of the city is drawn), opened up as the camera climbs so aerial views read
    const climb = Math.min(2.5, Math.max(0, (camera.position.y - 8) / 40))
    const fs = knobs.fogScale * (1 + climb)
    fog.current.near = b.cur.fogNear * fs
    fog.current.far = b.cur.fogFar * fs
    atmo.fogFar = fog.current.far
    atmo.fogColor.copy(fog.current.color)

    // sun (or moon) follows the focus (the player) so the shadow frustum covers what the camera sees
    const l = sun.current
    _target.set(cityFocus.x, 0, cityFocus.z - 4)
    l.position.copy(atmo.sunDir).multiplyScalar(60).add(_target)
    l.target.position.copy(_target)
    l.target.updateMatrixWorld()

    // a few real point lights, parked under the lamps nearest the focus (count fixed -> no shader recompiles)
    const k = Math.max(0, (atmo.night - 0.25) / 0.75)
    if (k > 0 && --lampTick.current <= 0) {
      lampTick.current = 12
      nearestLights(cityFocus.x, cityFocus.z, nLamps, lampIdx, lampDist)
      for (let i = 0; i < nLamps; i++) {
        const pl = lamps.current[i]
        const j = lampIdx[i]
        if (!pl || j < 0) continue
        pl.position.set(CITY_LIGHTS.x[j], CITY_LIGHTS.y[j] - 0.35, CITY_LIGHTS.z[j])
      }
    }
    for (let i = 0; i < nLamps; i++) {
      const pl = lamps.current[i]
      if (pl) pl.intensity = lampIdx[i] < 0 ? 0 : k * 26
    }
  })

  const half = quality === 'high' ? 30 : 24
  return (
    <>
      <color ref={bg} attach="background" args={[LOOKS[time].skyHorizon]} />
      <fog ref={fog} attach="fog" args={[LOOKS[time].fog, LOOKS[time].fogNear, LOOKS[time].fogFar]} />
      <hemisphereLight ref={hemi} args={[LOOKS[time].hemiSky, LOOKS[time].hemiGround, LOOKS[time].hemiInt]} />
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-half}
        shadow-camera-right={half}
        shadow-camera-top={half}
        shadow-camera-bottom={-half}
        shadow-camera-near={1}
        shadow-camera-far={140}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
      />
      {Array.from({ length: nLamps }).map((_, i) => (
        <pointLight
          key={`${quality}-${i}`}
          ref={(r) => {
            lamps.current[i] = r
          }}
          color="#ffc683"
          intensity={0}
          distance={13}
          decay={1.6}
        />
      ))}
      <SkyDome />
    </>
  )
}

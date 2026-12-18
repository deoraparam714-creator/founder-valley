/**
 * The founder's home at night: a dollhouse-cutaway interior rendered INSTEAD of the street while phase === 'home'.
 * Variant by lifestyle tier (PG room → 2BHK flat → gated-society apartment → villa). Owns its lights and
 * drives the camera itself: a slow cinematic drift that frames the founder at the spot of tonight's activity.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { eveningById } from '../game/evening'
import { TIERS, wellbeing, type HomeKind, type HomePose, type Life } from '../game/life'
import { useGame } from '../game/store'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { useHomeView } from './home/homeView'
import { Kit } from './home/kit'
import { makeMaterial, NO_SHADOW, RECEIVE_ONLY } from './home/materials'
import { ROOMS, type RoomDef, type Spot, type SpotName } from './home/rooms'
import { glowTexture } from './home/textures'
import { FounderModel } from './FounderModel'

/** Which spot in the home each pose happens at. */
export const POSE_SPOT: Record<HomePose, SpotName> = {
  sleep: 'bed',
  laptop: 'desk',
  phone: 'seat',
  sit: 'seat',
  smoke: 'balcony',
  cook: 'kitchen',
  workout: 'floor',
  stand: 'door',
}

/** The interior actually shown: the villa only once it is built; until then the tier-4 founder lives in the apartment. */
export function homeKindFor(life: Pick<Life, 'tier' | 'homeBuild'>): HomeKind {
  const k = TIERS[life.tier].home
  return k === 'villa' && life.homeBuild < 1 ? 'apartment' : k
}

/** Pose + spot for tonight: the chosen activity (or the hovered card), lights-out in bed, or slumped on arrival. */
function useStaging(): { pose: HomePose; spot: SpotName; focus: boolean; activity: string | null } {
  const act = useGame((s) => s.homeActivity?.id ?? null)
  const preview = useHomeView((s) => s.preview)
  const sleeping = useHomeView((s) => s.sleeping)
  if (sleeping) return { pose: 'sleep', spot: 'bed', focus: true, activity: act }
  const id = act ?? preview
  const a = id ? eveningById(id) : undefined
  if (!a) return { pose: 'sit', spot: 'seat', focus: false, activity: null }
  if (a.out) return { pose: 'stand', spot: 'door', focus: true, activity: a.id }
  return { pose: a.pose, spot: POSE_SPOT[a.pose], focus: true, activity: a.id }
}

const ry = (v: THREE.Vector3, a: number) => v.set(v.x * Math.cos(a) + v.z * Math.sin(a), v.y, -v.x * Math.sin(a) + v.z * Math.cos(a))

/** Where to look for a pose (relative to the spot, in the spot's own frame). */
const FOCUS: Record<HomePose, [number, number, number]> = {
  sleep: [0, 0.75, -0.25],
  sit: [0, 1.0, 0.1],
  phone: [0, 1.0, 0.1],
  laptop: [0, 1.05, 0.2],
  smoke: [0, 1.45, 0.2],
  cook: [0, 1.3, 0.3],
  workout: [0, 1.0, 0],
  stand: [0, 1.35, 0],
}

export function HomeInterior() {
  const life = useGame((s) => s.life)
  const origin = useGame((s) => s.founder?.origin ?? 'student')
  const kind = homeKindFor(life)
  const room = ROOMS[kind]
  const staging = useStaging()
  const spot = room.spots[staging.spot]
  const wb = wellbeing(life)

  useNightEnvironment()
  // Reset view state each time we come home.
  useEffect(() => {
    useHomeView.setState({ preview: null, sleeping: false })
    return () => useHomeView.setState({ preview: null, sleeping: false })
  }, [])

  return (
    <>
      <color attach="background" args={['#04060d']} />
      <fog attach="fog" args={['#070a16', 30, 90]} />
      <Room room={room} ownRoom={life.tier >= 1} />
      <group position={spot.pos} rotation-y={spot.rotY}>
        <FounderModel origin={origin} tier={life.tier} wellbeing={wb} pose={staging.pose} />
      </group>
      {/* FounderModel draws its own cigarette smoke; the kitchen gets steam from the cooker */}
      <Puffs spot={spot} kind={staging.pose === 'cook' ? 'steam' : null} />
      <HomeCamera room={room} spot={spot} pose={staging.pose} focus={staging.focus} />
    </>
  )
}

// ------------------------------------------------------------------ room geometry, materials and lights

let envTex: THREE.Texture | null = null
/** A dim generic room reflection so metals (steel almirah, vessels, chrome) read as metal at night. */
function useNightEnvironment() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    if (!envTex) {
      const pm = new THREE.PMREMGenerator(gl)
      const env = new RoomEnvironment()
      envTex = pm.fromScene(env, 0.04).texture
      env.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) {
          m.geometry.dispose()
          ;(m.material as THREE.Material).dispose()
        }
      })
      pm.dispose()
    }
    const prev = scene.environment
    const prevI = scene.environmentIntensity
    scene.environment = envTex
    scene.environmentIntensity = 0.16
    return () => {
      scene.environment = prev
      scene.environmentIntensity = prevI
    }
  }, [gl, scene])
}

function Room({ room, ownRoom }: { room: RoomDef; ownRoom: boolean }) {
  const { parts, mats } = useMemo(() => {
    const kit = new Kit()
    room.build(kit, { ownRoom })
    const parts = kit.build()
    const mats: Record<string, THREE.Material> = {}
    for (const p of parts) mats[p.mat] ??= makeMaterial(room.kind, p.mat)
    return { parts, mats }
  }, [room, ownRoom])
  useEffect(
    () => () => {
      parts.forEach((p) => p.geometry.dispose())
      Object.values(mats).forEach((m) => m.dispose())
    },
    [parts, mats],
  )
  const backdrop = useMemo(() => makeMaterial(room.kind, 'cityGlow'), [room.kind])
  useEffect(() => () => backdrop.dispose(), [backdrop])

  return (
    <group>
      {parts.map((p) => (
        <mesh
          key={p.mat}
          geometry={p.geometry}
          material={mats[p.mat]}
          castShadow={!NO_SHADOW.has(p.mat) && !RECEIVE_ONLY.has(p.mat)}
          receiveShadow={!NO_SHADOW.has(p.mat)}
          renderOrder={p.mat === 'glass' ? 2 : 0}
        />
      ))}
      <mesh position={room.backdrop.pos} material={backdrop}>
        <planeGeometry args={room.backdrop.size} />
      </mesh>
      {room.fan && <Fan pos={room.fan} />}
      <Lights room={room} mats={mats} />
    </group>
  )
}

const FAN_BLADE = new THREE.BoxGeometry(1.05, 0.015, 0.16)
const FAN_HUB = new THREE.CylinderGeometry(0.12, 0.12, 0.1, 14)
const FAN_MAT = new THREE.MeshStandardMaterial({ color: '#d9d4c8', roughness: 0.5 })

function Fan({ pos }: { pos: [number, number, number] }) {
  const g = useRef<THREE.Group>(null!)
  useFrame((_, dt) => {
    g.current.rotation.y += Math.min(dt, 0.05) * 7.5
  })
  return (
    <group ref={g} position={[pos[0], pos[1] - 0.46, pos[2]]}>
      <mesh geometry={FAN_HUB} material={FAN_MAT} castShadow />
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          geometry={FAN_BLADE}
          material={FAN_MAT}
          rotation={[0.08, (i * Math.PI * 2) / 3, 0]}
          position={[Math.cos((i * Math.PI * 2) / 3) * 0.62, 0, -Math.sin((i * Math.PI * 2) / 3) * 0.62]}
          castShadow
        />
      ))}
    </group>
  )
}

function Lights({ room, mats }: { room: RoomDef; mats: Record<string, THREE.Material> }) {
  const key = useRef<THREE.SpotLight>(null!)
  const hemi = useRef<THREE.HemisphereLight>(null!)
  const target = useRef<THREE.Object3D>(null!)
  const pts = useRef<(THREE.PointLight | null)[]>([])
  const dim = useRef(1)
  const scene = useThree((s) => s.scene)
  // emissive "practicals" dim together with their lights
  const glow = useMemo(
    () =>
      (['emitCool', 'emitShade', 'emitWarm'] as const)
        .map((k) => mats[k] as THREE.MeshBasicMaterial | undefined)
        .filter((m): m is THREE.MeshBasicMaterial => !!m)
        .map((m) => ({ m, base: m.color.clone() })),
    [mats],
  )

  useEffect(() => {
    key.current.target = target.current
    scene.add(target.current)
    return () => {
      scene.remove(target.current)
    }
  }, [scene])

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const sleeping = useHomeView.getState().sleeping
    dim.current = THREE.MathUtils.lerp(dim.current, sleeping ? 0.04 : 1, 1 - Math.exp(-2.2 * Math.min(dt, 0.05)))
    // tired tube light: the odd stutter
    const flick = room.tube ? (Math.sin(t * 37) * Math.sin(t * 13.3) > 0.94 ? 0.45 : 1) * (0.97 + Math.sin(t * 50) * 0.03) : 1
    key.current.intensity = room.key.intensity * dim.current * flick
    hemi.current.intensity = room.hemi[2] * (0.45 + 0.55 * dim.current)
    room.practicals.forEach((p, i) => {
      const l = pts.current[i]
      if (l) l.intensity = p.intensity * (p.room ? dim.current : sleeping ? 0.5 : 1)
    })
    for (const g of glow) g.m.color.copy(g.base).multiplyScalar(dim.current * (g.m === mats.emitCool ? flick : 1))
  })

  return (
    <>
      <hemisphereLight ref={hemi} args={room.hemi} />
      <directionalLight position={[6, 12, -24]} color="#7d95e6" intensity={room.moon} />
      <spotLight
        ref={key}
        position={room.key.pos}
        color={room.key.color}
        intensity={room.key.intensity}
        angle={room.key.angle}
        penumbra={0.85}
        decay={2}
        distance={0}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-near={0.3}
        shadow-camera-far={18}
      />
      <object3D ref={target} position={room.key.target} />
      {room.practicals.map((p, i) => (
        <pointLight
          key={i}
          ref={(l) => {
            pts.current[i] = l
          }}
          position={p.pos}
          color={p.color}
          intensity={p.intensity}
          distance={p.distance}
          decay={2}
        />
      ))}
    </>
  )
}

// ------------------------------------------------------------------ smoke / steam puffs

const N_PUFF = 9
const tmpV = new THREE.Vector3()

function Puffs({ spot, kind }: { spot: Spot; kind: 'smoke' | 'steam' | null }) {
  const group = useRef<THREE.Group>(null!)
  const mat = useMemo(
    () => new THREE.SpriteMaterial({ map: glowTexture(), color: '#c9ccd4', transparent: true, opacity: 0.3, depthWrite: false }),
    [],
  )
  const mats = useMemo(() => Array.from({ length: N_PUFF }, () => mat.clone()), [mat])
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats])

  useFrame(({ clock }) => {
    const g = group.current
    g.visible = !!kind
    if (!kind) return
    const t = clock.elapsedTime
    // source: the cigarette near the mouth, or the cooker in front of the founder
    tmpV.set(kind === 'smoke' ? 0.18 : 0, kind === 'smoke' ? 1.72 : 1.22, kind === 'smoke' ? 0.32 : 0.72)
    ry(tmpV, spot.rotY)
    g.position.set(spot.pos[0] + tmpV.x, spot.pos[1] + tmpV.y, spot.pos[2] + tmpV.z)
    g.children.forEach((c, i) => {
      const s = c as THREE.Sprite
      const life = kind === 'smoke' ? 4.5 : 2.6
      const p = ((t + (i * life) / N_PUFF) % life) / life
      // smoke only drifts out after a drag (matches the stand-in's 6 s cycle loosely)
      const on = kind === 'steam' || (t % 6) / 6 > 0.22 || p > 0.25
      s.position.set(Math.sin(i * 2.1 + t * 0.4) * 0.12 * p + p * 0.25, p * (kind === 'smoke' ? 1.1 : 0.9), Math.cos(i * 1.7) * 0.08 * p)
      const sc = 0.08 + p * (kind === 'smoke' ? 0.55 : 0.45)
      s.scale.set(sc, sc, sc)
      ;(s.material as THREE.SpriteMaterial).opacity = on ? (kind === 'smoke' ? 0.5 : 0.55) * Math.sin(p * Math.PI) : 0
    })
  })

  return (
    <group ref={group}>
      {mats.map((m, i) => (
        <sprite key={i} material={m} />
      ))}
    </group>
  )
}

// ------------------------------------------------------------------ camera

const camPos = new THREE.Vector3()
const camLook = new THREE.Vector3()
const focusV = new THREE.Vector3()
const dirV = new THREE.Vector3()
const rightV = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

function HomeCamera({ room, spot, pose, focus }: { room: RoomDef; spot: Spot; pose: HomePose; focus: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const look = useRef(new THREE.Vector3(...room.cam.look))
  const snapped = useRef<string | null>(null)

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20)
    const t = clock.elapsedTime
    const aspect = size.width / Math.max(1, size.height)
    const narrow = THREE.MathUtils.clamp(1 - aspect, 0, 0.6) // 0 landscape .. ~0.55 phone portrait
    const fov = 44 + narrow * 34
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const sleeping = useHomeView.getState().sleeping
    // the overlay sits on the left (landscape) or bottom (portrait): push the subject the other way
    const panel = sleeping ? 0 : 1

    // the founder's focus point
    const f = FOCUS[pose]
    focusV.set(f[0], f[1], f[2])
    ry(focusV, spot.rotY).add(tmpV.set(spot.pos[0], spot.pos[1], spot.pos[2]))

    if (focus) {
      // approach from the establishing camera's side, a few units out, gently orbiting
      // mostly frontal (the cutaway is open toward +z), leaning a little toward the establishing camera;
      // the bed is shot square-on so the bedroom partition never gets between camera and founder
      const bed = spot === room.spots.bed
      dirV.set(bed ? 0 : (room.cam.pos[0] - focusV.x) * 0.3, 0, room.cam.pos[2] - focusV.z).normalize()
      ry(dirV, bed ? Math.sin(t * 0.07) * 0.06 : Math.sin(t * 0.07) * 0.16 + 0.1)
      const dist = (spot === room.spots.balcony ? 5.4 : spot === room.spots.bed ? 4.6 : 4.6) * (1 + narrow * 0.75)
      camPos.copy(focusV).addScaledVector(dirV, dist)
      // through the balcony door: stay low so pendants and lintels don't block the shot
      camPos.y = focusV.y + (spot === room.spots.balcony ? 0.3 : 1.0) + narrow * 1.2 + Math.sin(t * 0.05) * 0.12
      camLook.copy(focusV)
    } else {
      // establishing: the whole room, the founder slumped on the bed/sofa
      const c = room.cam.pos
      camPos.set(c[0] + Math.sin(t * 0.06) * 0.6, c[1] + narrow * 2.2 + Math.sin(t * 0.05) * 0.1, c[2] + narrow * 6)
      camLook.set(room.cam.look[0], room.cam.look[1], room.cam.look[2]).lerp(focusV, 0.35)
    }
    // frame around the overlay: centre the subject in the part of the screen the panel leaves free
    dirV.subVectors(camLook, camPos).normalize()
    rightV.crossVectors(dirV, UP).normalize()
    const d = camPos.distanceTo(camLook)
    const tanV = Math.tan(THREE.MathUtils.degToRad(fov / 2))
    if (aspect >= 1) {
      const frac = Math.min(0.55, 490 / Math.max(1, size.width)) // panel ≈ 460 px + margin on the left
      camLook.addScaledVector(rightV, -frac * d * tanV * aspect * panel)
    } else {
      camLook.y -= 0.5 * d * tanV * panel // panel covers roughly the lower two thirds
    }

    const id = room.kind
    if (snapped.current !== id) {
      // first frame in this home: cut, don't swoop in from the street
      snapped.current = id
      camera.position.copy(camPos)
      look.current.copy(camLook)
    }
    const k = 1 - Math.exp(-(focus ? 1.5 : 1.0) * dt)
    camera.position.lerp(camPos, k)
    look.current.lerp(camLook, 1 - Math.exp(-2.0 * dt))
    camera.lookAt(look.current)
  })
  return null
}

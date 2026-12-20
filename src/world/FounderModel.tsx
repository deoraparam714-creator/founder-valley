/**
 * The founder: a procedurally modelled, procedurally animated young Bengaluru founder.
 *
 * - Outfit, phone and accessories by lifestyle tier (0 worn hoodie + slippers ... 4 tailored suit + watch).
 * - Wellbeing (0..1) drives posture (slouch, rounded shoulders, head forward), gait (heavier, dragging),
 *   skin tone (ashen), under-eye bags, stubble and messy hair.
 * - Locomotion (idle / walk / run from motion.current.speed), riding/driving, and evening home poses,
 *   all cross-faded by weight (~0.3 s) inside one useFrame. No React state per frame, no per-frame allocations.
 *
 * Built from three primitives (lofted superellipse sections), see ./founder/*. All geometry is cached per
 * (origin, tier) and shared between instances; only skin/stubble/eye-bag/ember materials are per instance.
 * Origin at the feet (standing), facing +z, ~2.05 units tall. Character's left hand is on +x.
 */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { HomePose, RideKind, Tier } from '../game/life'
import type { OriginId } from '../game/types'
import type { DriveKind } from './city/plan'
import { computeMode, HP, MODES, MP, MR, PL, type Ctx, type Mode } from './founder/anim'
import { EYE_Y, J, mouthPos, NJ } from './founder/body'
import { buildRig, makeSmokePool } from './founder/rig'

export interface FounderMotion {
  speed: number
  running: boolean
  /** what you're riding / driving (null on foot): two-wheelers and the auto ride, everything else drives */
  riding: RideKind | DriveKind | null
}

export interface FounderModelProps {
  origin: OriginId
  tier: Tier
  /** 0 wrecked .. 1 thriving */
  wellbeing: number
  /** default 'stand' = locomotion from motion */
  pose?: HomePose
  /** mutable, read every frame (speed in units/s; walk 5.2, run 8.4) */
  motion?: { current: FounderMotion }
  /** hide head/hair/headwear/collar so a camera at eye height sees nothing in the way */
  firstPerson?: boolean
}

/** Eye height above the feet in the standing rest pose (~1.91). */
export const EYE_HEIGHT: number = EYE_Y

const TAU = Math.PI * 2
const SKIN = new THREE.Color('#966046')
const FACE = new THREE.Color('#9f6a4f')
const ASH_SKIN = new THREE.Color('#857266')
const ASH_FACE = new THREE.Color('#8f7b6d')
const SCREEN_GLOW = new THREE.Color('#9cc0ff')
const EMBER = new THREE.Color('#ff5a1a')

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}
const ease = (x: number) => x * x * (3 - 2 * x)

function modeFor(pose: HomePose, riding: RideKind | DriveKind | null): Mode {
  if (pose !== 'stand') return pose
  if (riding === 'scooter' || riding === 'auto') return 'ride'
  if (riding === 'bike') return 'bike'
  if (riding) return 'drive'
  return 'loco'
}

interface Sim {
  t: number
  phase: number
  move: number
  run: number
  speed: number
  wb: number
  work: number
  weights: Float32Array
  acc: Float32Array
  tmp: Float32Array
  blinkIn: number
  blink: number
  emitIn: number
  spriteIdx: number
  init: boolean
}

const _v = new THREE.Vector3()

export function FounderModel({ origin, tier, wellbeing, pose = 'stand', motion, firstPerson = false }: FounderModelProps) {
  const rig = useMemo(() => buildRig(origin, tier), [origin, tier])
  useEffect(() => () => rig.dispose(), [rig])
  const smoke = useMemo(() => makeSmokePool(10), [])
  useEffect(() => () => smoke.dispose(), [smoke])
  const outer = useRef<THREE.Group>(null!)
  const mouthAnchor = useMemo(() => {
    const o = new THREE.Object3D()
    const [x, y, z] = mouthPos()
    o.position.set(x, y, z + 0.02)
    return o
  }, [])
  useEffect(() => {
    rig.joints[J.head].add(mouthAnchor)
    return () => {
      rig.joints[J.head].remove(mouthAnchor)
    }
  }, [rig, mouthAnchor])

  const sim = useRef<Sim>(null!)
  if (!sim.current) {
    sim.current = {
      t: Math.random() * 10,
      phase: 0,
      move: 0,
      run: 0,
      speed: 0,
      wb: wellbeing,
      work: 0,
      weights: new Float32Array(MODES.length),
      acc: new Float32Array(PL),
      tmp: new Float32Array(PL),
      blinkIn: 2,
      blink: 0,
      emitIn: 0,
      spriteIdx: 0,
      init: false,
    }
  }

  const props = useRef({ pose, wellbeing })
  props.current.pose = pose
  props.current.wellbeing = wellbeing

  useEffect(() => {
    for (const o of rig.fpHide) o.visible = !firstPerson
  }, [rig, firstPerson])

  const ctx = useMemo<Ctx>(() => ({ t: 0, phase: 0, move: 0, run: 0, d: 0, st: 0, th: 0, puff: 0, work: 0 }), [])

  useFrame((_, rawDt) => {
    const s = sim.current
    const dt = Math.min(rawDt, 1 / 20)
    s.t += dt
    s.work += dt
    const mo = motion?.current
    const riding = mo?.riding ?? null
    const mode = modeFor(props.current.pose, riding)
    const active = MODES.indexOf(mode)

    // --- inputs, smoothed
    const spIn = mode === 'loco' ? (mo?.speed ?? 0) : 0
    s.speed += (spIn - s.speed) * (1 - Math.exp(-dt * 12))
    s.wb += (props.current.wellbeing - s.wb) * (1 - Math.exp(-dt * 1.5))
    const d = smooth(0.47, 0.18, s.wb)
    const st = smooth(0.27, 0.08, s.wb)
    const th = smooth(0.62, 0.86, s.wb)
    const sp = s.speed
    const freq = (0.85 + 0.27 * sp) * (1 - 0.12 * d) * (1 + 0.05 * th)
    if (sp > 0.05) s.phase = (s.phase + TAU * freq * dt) % (TAU * 1000)
    const moveT = Math.min(1, sp / 2)
    s.move += (moveT - s.move) * (1 - Math.exp(-dt * 10))
    const runT = smooth(5.6, 8.0, sp) || (mo?.running && sp > 3 ? 0.5 : 0)
    s.run += (runT - s.run) * (1 - Math.exp(-dt * 6))

    // smoke cycle: lift (0-.12), drag (.12-.36), lower (.36-.5), rest
    const T = 6.5 + 1.5 * d
    const q = (s.t % T) / T
    const puff = q < 0.12 ? ease(q / 0.12) : q < 0.36 ? 1 : q < 0.5 ? 1 - ease((q - 0.36) / 0.14) : 0
    const inhale = q > 0.15 && q < 0.36 ? Math.sin(((q - 0.15) / 0.21) * Math.PI) : 0

    ctx.t = s.t
    ctx.phase = s.phase
    ctx.move = s.move
    ctx.run = s.run
    ctx.d = d
    ctx.st = st
    ctx.th = th
    ctx.puff = puff
    ctx.work = s.work

    // --- mode weights (cross-fade ~0.3 s)
    const w = s.weights
    if (!s.init) {
      w.fill(0)
      w[active] = 1
      s.init = true
    }
    const k = 1 - Math.exp(-dt * 11)
    let sum = 0
    for (let i = 0; i < w.length; i++) {
      w[i] += ((i === active ? 1 : 0) - w[i]) * k
      if (w[i] < 0.002) w[i] = 0
      sum += w[i]
    }
    const acc = s.acc
    acc.fill(0)
    for (let i = 0; i < w.length; i++) {
      if (!w[i]) continue
      computeMode(MODES[i], s.tmp, ctx)
      const wi = w[i] / sum
      for (let j = 0; j < PL; j++) acc[j] += s.tmp[j] * wi
    }

    // --- apply
    const jn = rig.joints
    for (let j = 0; j < NJ; j++) jn[j].rotation.set(acc[j * 3], acc[j * 3 + 1], acc[j * 3 + 2])
    jn[0].position.set(acc[HP], acc[HP + 1], acc[HP + 2])
    rig.model.position.set(acc[MP], acc[MP + 1], acc[MP + 2])
    rig.model.rotation.set(acc[MR], acc[MR + 1], acc[MR + 2])
    // breathing swell
    const br = Math.sin(s.t * TAU * (0.22 + 0.06 * d))
    jn[J.chest].scale.set(1 + 0.006 * br, 1, 1 + 0.012 * br)

    // --- look: skin, stubble, bags, hair
    const ash = Math.min(1, 0.4 * d + 0.25 * st)
    rig.mats.skin.color.copy(SKIN).lerp(ASH_SKIN, ash)
    rig.mats.face.color.copy(FACE).lerp(ASH_FACE, ash)
    const wPhone = w[MODES.indexOf('phone')] / sum
    const wLap = w[MODES.indexOf('laptop')] / sum
    const wSmoke = w[MODES.indexOf('smoke')] / sum
    const wCook = w[MODES.indexOf('cook')] / sum
    const wSleep = w[MODES.indexOf('sleep')] / sum
    rig.mats.face.emissive.copy(SCREEN_GLOW)
    rig.mats.face.emissiveIntensity = 0.16 * wPhone + 0.12 * wLap
    rig.mats.stubble.opacity = Math.min(0.7, rig.stubbleBase * 0.7 + 0.5 * d + 0.15 * st)
    rig.mats.bags.opacity = Math.min(0.75, 0.55 * d + 0.25 * st + (tier === 0 ? 0.08 : 0))
    if (rig.hair?.morphTargetInfluences) rig.hair.morphTargetInfluences[0] = Math.min(1, rig.messBase + 0.65 * d)

    // blink (eyes shut while sleeping)
    s.blinkIn -= dt
    if (s.blinkIn <= 0) {
      s.blink = 0.16
      s.blinkIn = 2 + Math.random() * 3.5
    }
    s.blink = Math.max(0, s.blink - dt)
    const closed = Math.max(wSleep, s.blink > 0 ? Math.sin((s.blink / 0.16) * Math.PI) : 0, 0.18 * d)
    for (const lid of rig.lids) lid.rotation.x = 0.12 + 1.35 * closed

    // --- props
    rig.props.phone.visible = wPhone > 0.35
    rig.props.laptop.visible = wLap > 0.35
    rig.props.cig.visible = wSmoke > 0.35
    rig.props.ladle.visible = wCook > 0.35
    if (rig.props.phone.visible) {
      const m = rig.props.phoneScreen.material as THREE.MeshStandardMaterial
      if (m.emissiveMap) m.emissiveMap.offset.y = (m.emissiveMap.offset.y + dt * 0.06 * Math.max(0, Math.sin(s.work * 2.2)) ** 2) % 1
    }
    rig.mats.tip.emissive.copy(EMBER)
    rig.mats.tip.emissiveIntensity = 0.8 + 3.2 * inhale

    // --- smoke wisps (pooled sprites in the outer group's space)
    const sprites = smoke.sprites
    if (wSmoke > 0.35) {
      s.emitIn -= dt
      const exhaling = q > 0.4 && q < 0.62
      if (s.emitIn <= 0) {
        const fromMouth = exhaling
        s.emitIn = fromMouth ? 0.09 : 0.55
        const sp2 = sprites[s.spriteIdx++ % sprites.length]
        if (fromMouth) mouthAnchor.getWorldPosition(_v)
        else rig.props.cig.children[0].localToWorld(_v.copy(rig.props.cigTip))
        outer.current.worldToLocal(_v)
        sp2.position.copy(_v)
        const u = sp2.userData as { t: number; life: number; vx: number; vz: number; big: number }
        u.t = 0
        u.life = fromMouth ? 2.2 : 2.8
        u.vx = (Math.random() - 0.5) * 0.08
        u.vz = fromMouth ? 0.18 : (Math.random() - 0.5) * 0.05
        u.big = fromMouth ? 1.6 : 1
        sp2.visible = true
      }
    }
    for (const sp2 of sprites) {
      if (!sp2.visible) continue
      const u = sp2.userData as { t: number; life: number; vx: number; vz: number; big: number }
      u.t += dt
      const f = u.t / u.life
      if (f >= 1) {
        sp2.visible = false
        continue
      }
      sp2.position.x += u.vx * dt + Math.sin(u.t * 2 + u.life * 9) * 0.02 * dt
      sp2.position.y += (0.16 + 0.08 * f) * dt
      sp2.position.z += u.vz * dt * (1 - f)
      sp2.scale.setScalar((0.05 + 0.32 * f) * u.big)
      sp2.material.opacity = (f < 0.15 ? f / 0.15 : 1 - (f - 0.15) / 0.85) * 0.38
    }
  })

  return (
    <group ref={outer}>
      <primitive object={rig.model} />
      <primitive object={smoke.grp} />
    </group>
  )
}

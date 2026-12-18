import { useKeyboardControls } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { create } from 'zustand'
import { TIERS, wellbeing, type RideKind } from '../game/life'
import { useGame } from '../game/store'
import type { VenueId } from '../game/types'
import { FounderModel, type FounderMotion } from './FounderModel'
import { BOUNDS, DOORS, HOME_DOOR, OBSTACLES, RIDE_Z, SPAWN } from './layout'
import { player, resetPlayer, stick } from './playerState'
import { usePOV } from './pov'
import { SEAT, Vehicle } from './Vehicles'

export type Controls = 'forward' | 'back' | 'left' | 'right' | 'sprint'

/** Screen fade used for door transitions. */
export const useFx = create<{ fade: boolean; setFade: (v: boolean) => void }>((set) => ({
  fade: false,
  setFade: (fade) => set({ fade }),
}))

const WALK = 5.2
const RUN = 8.4
const TURN = 2.3 // rad/s, first-person turning
const RIDE_MAX: Record<Exclude<RideKind, 'bus'>, number> = { scooter: 11, bike: 13, suv: 15, luxury: 17 }
const RIDE_ACCEL = 8
const NPC_SPOTS = [
  { x: -12.2, z: -2.6 },
  { x: 3.6, z: -1.6 },
  { x: 12.6, z: -2.2 },
]
/** Every door the player can walk into: the three venues and home. */
const ALL_DOORS: { venue: VenueId | 'home'; x: number; z: number }[] = [...DOORS, { venue: 'home', ...HOME_DOOR }]
const COLLIDERS = [...OBSTACLES, ...NPC_SPOTS.map((n) => ({ ...n, r: 0.55 }))]

function angleLerp(a: number, b: number, t: number) {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

const tmpDir = new THREE.Vector3()
const tmpTarget = new THREE.Vector3()

function rideKindFor(tier: number): Exclude<RideKind, 'bus'> | null {
  const r = TIERS[tier]?.ride
  return r && r !== 'bus' ? r : null
}

export function Player() {
  const root = useRef<THREE.Group>(null!)
  const rider = useRef<THREE.Group>(null!)
  const vehicle = useRef<THREE.Group>(null!)
  const shadow = useRef<THREE.Mesh>(null!)
  const puffs = useRef<THREE.Group>(null!)
  const motion = useRef<FounderMotion>({ speed: 0, running: false, riding: null })
  const vehMotion = useRef({ speed: 0 })
  const phaseT = useRef(0)
  const lastStep = useRef(0)
  const puffIdx = useRef(0)
  const [, get] = useKeyboardControls<Controls>()
  const founder = useGame((s) => s.founder)
  const phase = useGame((s) => s.phase)
  const tier = useGame((s) => s.life.tier)
  const wb = useGame((s) => Math.round(wellbeing(s.life) * 20) / 20)
  const pov = usePOV((s) => s.pov)
  const rideKind = rideKindFor(tier)

  // Reset on a new run; stand outside the right door when coming back out.
  // (The street unmounts while you're at home, so a fresh mount after walking in the gate means: new morning.)
  const prevPhase = useRef(player.entering?.venue === 'home' ? 'home' : phase)
  useEffect(() => {
    const prev = prevPhase.current
    prevPhase.current = phase
    if (phase === 'title') resetPlayer()
    if (phase !== 'street') return
    if (prev === phase && !player.entering) return
    if (prev === 'title' || prev === 'debrief') {
      resetPlayer()
      player.doorCooldown = 'home'
    } else if (prev === 'home') {
      // a new morning, outside the gate
      resetPlayer()
      player.pos.set(SPAWN.x, 0, SPAWN.z)
      player.doorCooldown = 'home'
    } else if (prev === 'venue' || prev === 'vc' || prev === 'ending') {
      const venue = player.entering?.venue ?? useGame.getState().venue
      const door = ALL_DOORS.find((d) => d.venue === venue)
      if (door) {
        player.pos.set(door.x, 0, door.z + 2.4)
        player.heading = 0
        player.vel.set(0, 0, 0)
        player.doorCooldown = door.venue
      }
      player.entering = null
      player.ride = null
    }
  }, [phase])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20)
    const g = useGame.getState()
    const fp = usePOV.getState().pov === 'first'
    const canMove = g.phase === 'street' && !player.entering && !g.morning
    const k = get()
    const kind = rideKindFor(g.life.tier)
    const fit = wellbeing(g.life)
    // a wrecked founder drags their feet
    const pace = 0.8 + 0.2 * Math.min(1, fit / 0.6)
    const dir = tmpDir.set(0, 0, 0)
    let speed = (k.sprint ? RUN : WALK) * pace
    let manual = false

    if (fp) {
      // first person: forward/back along where you look, left/right turns
      const turn = (k.right ? 1 : 0) - (k.left ? 1 : 0) + (stick.active ? stick.x : 0)
      let fwd = (k.forward ? 1 : 0) - (k.back ? 1 : 0)
      if (!fwd && stick.active && Math.abs(stick.z) > 0.15) fwd = -stick.z
      if (canMove && Math.abs(turn) > 0.05) {
        player.heading -= THREE.MathUtils.clamp(turn, -1, 1) * TURN * dt
        manual = true
      }
      if (Math.abs(fwd) > 0.05) {
        dir.set(Math.sin(player.heading), 0, Math.cos(player.heading)).multiplyScalar(Math.sign(fwd))
        if (stick.active) speed = (Math.abs(fwd) > 0.92 ? RUN : WALK * Math.min(1, 0.3 + Math.abs(fwd))) * pace
        if (fwd < 0) speed *= 0.6
        manual = true
      }
    } else {
      dir.set((k.right ? 1 : 0) - (k.left ? 1 : 0), 0, (k.back ? 1 : 0) - (k.forward ? 1 : 0))
      if (dir.lengthSq() > 0) {
        dir.normalize()
        manual = true
      } else if (stick.active) {
        // touch joystick: analog walk, full push = hurry
        const m = Math.min(1, Math.hypot(stick.x, stick.z))
        if (m > 0.15) {
          manual = true
          dir.set(stick.x / m, 0, stick.z / m)
          speed = (m > 0.92 ? RUN : WALK * Math.min(1, 0.3 + m)) * pace
          // thumbs are imprecise: pushing up near a door eases you into it
          if (dir.z < -0.5) {
            const door = ALL_DOORS.find((d) => Math.abs(d.x - player.pos.x) < 2.4 && player.pos.z - d.z < 4)
            if (door) {
              dir.x += THREE.MathUtils.clamp((door.x - player.pos.x) * 0.9, -0.9, 0.9)
              dir.normalize()
            }
          }
        }
      }
    }

    // ---- riding your own vehicle to a far door ----
    if (manual && player.ride?.phase === 'drive') {
      // can't steer the cinematic ride; ignore input until you arrive
      manual = false
      dir.set(0, 0, 0)
    }
    if (manual) player.auto = null
    if (!player.ride && player.auto && canMove && kind) {
      const last = player.auto.points[player.auto.points.length - 1]
      if (Math.abs(last.x - player.pos.x) > 9) {
        player.ride = { phase: 'mount', t: 0, toX: last.x, v: 0 }
        useFx.getState().setFade(true)
      }
    }
    const ride = player.ride
    if (ride) {
      ride.t += dt
      if (ride.phase === 'mount' && ride.t > 0.32) {
        player.pos.set(player.pos.x, 0, RIDE_Z)
        player.heading = ride.toX > player.pos.x ? Math.PI / 2 : -Math.PI / 2
        player.vel.set(0, 0, 0)
        ride.phase = 'drive'
        ride.t = 0
        useFx.getState().setFade(false)
      } else if (ride.phase === 'drive') {
        const rem = ride.toX - player.pos.x
        const max = RIDE_MAX[kind ?? 'scooter']
        const brake = (ride.v * ride.v) / (2 * RIDE_ACCEL)
        ride.v = Math.abs(rem) - 0.3 <= brake ? Math.max(1.2, ride.v - RIDE_ACCEL * 1.3 * dt) : Math.min(max, ride.v + RIDE_ACCEL * dt)
        const step = Math.min(Math.abs(rem), ride.v * dt) * Math.sign(rem)
        player.pos.x += step
        player.vel.set(step / Math.max(dt, 1e-4), 0, 0)
        if (Math.abs(rem) < 0.25) {
          ride.phase = 'dismount'
          ride.t = 0
          ride.v = 0
          player.vel.set(0, 0, 0)
          useFx.getState().setFade(true)
        }
      } else if (ride.phase === 'dismount' && ride.t > 0.32) {
        player.pos.set(ride.toX, 0, 2.2)
        player.heading = Math.PI
        player.ride = null
        if (player.auto) player.auto.points = player.auto.points.slice(-1)
        useFx.getState().setFade(false)
      }
    } else if (!manual && player.auto && canMove) {
      // autopilot: head for the next waypoint, hurrying
      const p = player.auto.points[0]
      const dx = p.x - player.pos.x
      const dz = p.z - player.pos.z
      const d = Math.hypot(dx, dz)
      if (d < 0.35 && player.auto.points.length > 1) player.auto.points.shift()
      else if (d > 0.05) {
        dir.set(dx / d, 0, dz / d)
        speed = RUN * pace * Math.min(1, 0.35 + d / 2)
      }
    }

    const riding = !!player.ride
    if (!riding) {
      if (!canMove) dir.set(0, 0, 0)
      const target = tmpTarget.copy(dir).multiplyScalar(speed)
      // weighty acceleration, quicker braking
      const rate = target.lengthSq() > 0 ? 7 : 10
      player.vel.lerp(target, 1 - Math.exp(-rate * dt))
      player.pos.addScaledVector(player.vel, dt)

      // world bounds
      player.pos.x = THREE.MathUtils.clamp(player.pos.x, BOUNDS.minX, BOUNDS.maxX)
      player.pos.z = THREE.MathUtils.clamp(player.pos.z, BOUNDS.minZ, BOUNDS.maxZ)
      // circular obstacles + NPCs
      for (const o of COLLIDERS) {
        const dx = player.pos.x - o.x
        const dz = player.pos.z - o.z
        const d = Math.hypot(dx, dz)
        const min = o.r + 0.35
        if (d < min && d > 0.0001) {
          player.pos.x = o.x + (dx / d) * min
          player.pos.z = o.z + (dz / d) * min
        }
      }
    }

    const sp = Math.hypot(player.vel.x, player.vel.z)
    // third person (and autopilot) faces where you're going; first person faces where you look
    const steerByVelocity = !fp || (!!player.auto && !manual)
    if (sp > 0.3 && steerByVelocity && !riding)
      player.heading = angleLerp(player.heading, Math.atan2(player.vel.x, player.vel.z), 1 - Math.exp(-12 * dt))

    // door triggers
    if (canMove && !riding) {
      for (const d of ALL_DOORS) {
        const dist = Math.hypot(player.pos.x - d.x, player.pos.z - d.z)
        if (player.doorCooldown === d.venue) {
          if (dist > 2.2) player.doorCooldown = null
          continue
        }
        if (dist < 1.25) {
          const ok = g.canEnter(d.venue)
          if (ok !== true) {
            // closed: say why, step back, don't nag again until you've walked away
            g.showToast(ok)
            player.doorCooldown = d.venue
            player.auto = null
            player.vel.set(0, 0, 3)
            break
          }
          player.entering = { venue: d.venue, x: d.x, z: d.z, t: 0 }
          player.auto = null
          useFx.getState().setFade(true)
          setTimeout(() => {
            if (d.venue === 'home') useGame.getState().enterHome()
            else useGame.getState().enterVenue(d.venue)
            setTimeout(() => useFx.getState().setFade(false), 60)
          }, 420)
          break
        }
      }
    }
    if (player.entering) {
      // walk into the doorway
      player.entering.t += dt
      player.pos.z = THREE.MathUtils.lerp(player.pos.z, player.entering.z - 0.6, 1 - Math.exp(-4 * dt))
      player.pos.x = THREE.MathUtils.lerp(player.pos.x, player.entering.x, 1 - Math.exp(-6 * dt))
      player.heading = angleLerp(player.heading, Math.PI, 1 - Math.exp(-10 * dt))
    }

    // ---- drive the model ----
    const driving = riding && player.ride!.phase === 'drive'
    motion.current.speed = driving ? 0 : player.entering ? Math.max(sp, 2.5) : sp
    motion.current.running = sp > (WALK + RUN) / 2
    motion.current.riding = driving ? kind : null
    vehMotion.current.speed = driving ? sp : 0
    root.current.position.set(player.pos.x, 0, player.pos.z)
    root.current.rotation.y = player.heading
    vehicle.current.visible = driving
    const seat = driving && kind ? SEAT[kind] : null
    rider.current.position.set(0, seat ? seat.y : 0, seat ? seat.z : 0)
    rider.current.visible = !(seat && seat.hideRider)
    shadow.current.visible = !driving
    phaseT.current += dt * (4 + sp * 1.45)
    const s = Math.sin(phaseT.current)
    shadow.current.scale.setScalar(1 - Math.abs(s) * 0.1 * Math.min(1, sp / WALK))

    // footstep dust
    const step = Math.floor(phaseT.current / Math.PI)
    if (sp > 2.5 && !riding && step !== lastStep.current) {
      lastStep.current = step
      const p = puffs.current.children[puffIdx.current++ % puffs.current.children.length] as THREE.Mesh
      p.position.set(player.pos.x + (step % 2 ? 0.15 : -0.15), 0.08, player.pos.z)
      p.userData.t = 0
      p.visible = true
    }
    for (const c of puffs.current.children) {
      if (!c.visible) continue
      c.userData.t += dt
      const t = c.userData.t / 0.6
      if (t >= 1) {
        c.visible = false
        continue
      }
      c.position.y = 0.08 + t * 0.35
      c.scale.setScalar(0.12 + t * 0.35)
      ;((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - t)
    }
  })

  const fpOnStreet = pov === 'first' && phase === 'street'

  return (
    <>
      <group ref={root}>
        <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <circleGeometry args={[0.45, 24]} />
          <meshBasicMaterial color="#111" transparent opacity={0.28} depthWrite={false} />
        </mesh>
        <group ref={vehicle} visible={false}>
          {rideKind && <Vehicle key={rideKind} kind={rideKind} motion={vehMotion} />}
        </group>
        <group ref={rider}>
          <FounderModel
            origin={founder?.origin ?? 'student'}
            tier={tier}
            wellbeing={wb}
            motion={motion}
            firstPerson={fpOnStreet}
          />
        </group>
      </group>
      <group ref={puffs}>
        {Array.from({ length: 10 }).map((_, i) => (
          <mesh key={i} visible={false}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshBasicMaterial color="#d9cbb8" transparent opacity={0.3} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </>
  )
}

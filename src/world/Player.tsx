/**
 * The founder in the street: walking anywhere in the city (collision from city/collide.ts), the four original
 * walk-in doors, the tap-to-go autopilot, and driving any vehicle of the fleet (drive/fleet.ts): your own ride
 * and every rental. While you drive, the vehicle's body is the truth and `player.pos/heading/vel` follow it.
 */
import { useKeyboardControls } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { create } from 'zustand'
import { wellbeing } from '../game/life'
import { useGame } from '../game/store'
import type { VenueId } from '../game/types'
import { MASK, resolveCircle, setGroup } from './city/collide'
import { bump, honk, setEngine } from './drive/audio'
import { currentVehicle, exitVehicle, fleetById, OWN, resetFleet, syncPlayerToVehicle, tickFleet, useDrive } from './drive/fleet'
import { driveInput, touchDrive } from './drive/input'
import { stepVehicle } from './drive/physics'
import { SPECS } from './drive/specs'
import { collideTraffic, playerBody } from './drive/traffic'
import { FounderModel, type FounderMotion } from './FounderModel'
import { DOORS, HOME_DOOR, OBSTACLES, SPAWN } from './layout'
import { player, resetPlayer, stick } from './playerState'
import { camState, usePOV } from './pov'
import { Vehicle, type VehicleMotion } from './Vehicles'

export type Controls = 'forward' | 'back' | 'left' | 'right' | 'sprint' | 'brake' | 'horn'

/** Screen fade used for door transitions. */
export const useFx = create<{ fade: boolean; setFade: (v: boolean) => void }>((set) => ({
  fade: false,
  setFade: (fade) => set({ fade }),
}))

const WALK = 5.2
const RUN = 8.4
const TURN = 2.3 // rad/s, first-person turning
const BODY_R = 0.35
const NPC_SPOTS = [
  { x: -12.2, z: -2.6 },
  { x: 3.6, z: -1.6 },
  { x: 12.6, z: -2.2 },
]
/** Every door the player can walk into: the three venues and home. */
const ALL_DOORS: { venue: VenueId | 'home'; x: number; z: number }[] = [...DOORS, { venue: 'home', ...HOME_DOOR }]

// The original street's lamps, trees, stalls and parked autos, and the three people chatting on the pavement.
setGroup(
  'layout:obstacles',
  OBSTACLES.map((o) => ({ t: 'circle' as const, x: o.x, z: o.z, r: o.r, mask: MASK.both })),
)
setGroup(
  'layout:npcs',
  NPC_SPOTS.map((n) => ({ t: 'circle' as const, x: n.x, z: n.z, r: 0.55, mask: MASK.walk })),
)

function angleLerp(a: number, b: number, t: number) {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

const tmpDir = new THREE.Vector3()
const tmpTarget = new THREE.Vector3()
const DRIVER_SHIRT = '#36507a'

/** One vehicle drawn on its own (your ride, the rental you are driving), placed from its live body each frame. */
function useBodyMotion() {
  return useRef<VehicleMotion>({ speed: 0, steer: 0, lean: 0, pitch: 0 })
}

export function Player() {
  const root = useRef<THREE.Group>(null!)
  const tilt = useRef<THREE.Group>(null!)
  const seat = useRef<THREE.Group>(null!)
  const shadow = useRef<THREE.Mesh>(null!)
  const puffs = useRef<THREE.Group>(null!)
  const ownRoot = useRef<THREE.Group>(null)
  const rentRoot = useRef<THREE.Group>(null)
  const motion = useRef<FounderMotion>({ speed: 0, running: false, riding: null })
  const ownMotion = useBodyMotion()
  const rentMotion = useBodyMotion()
  const phaseT = useRef(0)
  const lastStep = useRef(0)
  const puffIdx = useRef(0)
  const hornHeld = useRef(0)
  const bumpCool = useRef(0)
  const engineOn = useRef(false)
  const stuck = useRef({ t: 0, x: 0, z: 0, side: 0 })
  const [, get] = useKeyboardControls<Controls>()
  const founder = useGame((s) => s.founder)
  const phase = useGame((s) => s.phase)
  const tier = useGame((s) => s.life.tier)
  const wb = useGame((s) => Math.round(wellbeing(s.life) * 20) / 20)
  const pov = usePOV((s) => s.pov)
  const ownKind = useDrive((s) => s.ownKind)
  const current = useDrive((s) => s.current)
  const curD = current ? fleetById(current) : null
  const rental = curD && curD.owner === 'rental' ? curD : null
  const drivingOwn = current === 'own'

  // Reset on a new run; stand outside the right door when coming back out.
  // (The street unmounts while you're at home, so a fresh mount after walking in the gate means: new morning.)
  const prevPhase = useRef(player.entering?.venue === 'home' ? 'home' : phase)
  useEffect(() => {
    const prev = prevPhase.current
    prevPhase.current = phase
    if (phase === 'title') {
      resetPlayer()
      resetFleet()
    }
    if (phase !== 'street') return
    if (prev === phase && !player.entering) return
    if (prev === 'title' || prev === 'debrief') {
      resetPlayer()
      resetFleet()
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

  // never leave the engine humming when the street goes away
  useEffect(() => () => setEngine(false), [])

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20)
    const g = useGame.getState()
    tickFleet()
    const fp = usePOV.getState().pov === 'first'
    const canMove = g.phase === 'street' && !player.entering && !g.morning && !g.place
    const k = get()

    // the tap-to-go autopilot walks: leave the vehicle parked first
    if (player.auto && currentVehicle()) exitVehicle()
    const veh = currentVehicle()

    if (veh) {
      // ------------------------------------------------------------ driving
      const sp = SPECS[veh.kind]
      const b = veh.body
      const exiting = useDrive.getState().exiting
      let thr = 0
      let brk = 0
      let steer = 0
      let hb = false
      let horn = false
      if (canMove && !exiting) {
        thr = Math.max(k.forward ? 1 : 0, touchDrive.gas)
        brk = Math.max(k.back ? 1 : 0, touchDrive.brake)
        steer = THREE.MathUtils.clamp((k.left ? 1 : 0) - (k.right ? 1 : 0) + touchDrive.steer, -1, 1)
        hb = k.brake || touchDrive.handbrake
        horn = k.horn || touchDrive.horn
      } else {
        // stopping to get out (or a panel opened): brake to a halt
        if (b.speed > 0.4) brk = 1
        else if (b.speed < -0.4) thr = 1
        else hb = true
      }
      driveInput.throttle = thr
      driveInput.brake = brk
      driveInput.steer = steer
      driveInput.handbrake = hb
      driveInput.horn = horn
      // sub-step fast vehicles so thin things (poles, pillars) aren't skipped
      const n = Math.min(4, Math.max(1, Math.ceil((Math.abs(b.speed) * dt) / 0.6)))
      let impact = 0
      for (let i = 0; i < n; i++) {
        const r = stepVehicle(b, driveInput, dt / n)
        if (r.impact > impact) impact = r.impact
      }
      bumpCool.current -= dt
      if (impact > 0.05) {
        camState.shake = Math.max(camState.shake, Math.min(1, impact * 1.6))
        if (bumpCool.current <= 0) {
          bump(impact)
          bumpCool.current = 0.3
        }
      }
      syncPlayerToVehicle()
      // horn: a tap honks, holding keeps honking
      if (horn) {
        hornHeld.current -= dt
        if (hornHeld.current <= 0) {
          honk(sp.horn.kind, sp.horn.hz, { volume: 0.9 })
          hornHeld.current = 0.55
        }
      } else hornHeld.current = 0
      // a soft engine hum following the revs
      setEngine(true, sp.engine[0] + (sp.engine[1] - sp.engine[0]) * b.rpm, b.rpm, thr)
      engineOn.current = true
      if (exiting && Math.abs(b.speed) < 0.6) exitVehicle()
      playerBody.driving = true
      playerBody.r = sp.width / 2
      playerBody.len = sp.length
    } else {
      // ------------------------------------------------------------ on foot
      if (engineOn.current) {
        setEngine(false)
        engineOn.current = false
      }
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
        // third person: relative to the camera (on the original street that's the classic side-on view)
        const yaw = camState.yaw
        const fX = Math.sin(yaw)
        const fZ = Math.cos(yaw)
        const rX = -fZ
        const rZ = fX
        const ix = (k.right ? 1 : 0) - (k.left ? 1 : 0)
        const iz = (k.back ? 1 : 0) - (k.forward ? 1 : 0)
        if (ix || iz) {
          dir.set(rX * ix - fX * iz, 0, rZ * ix - fZ * iz).normalize()
          manual = true
        } else if (stick.active) {
          // touch joystick: analog walk, full push = hurry
          const m = Math.min(1, Math.hypot(stick.x, stick.z))
          if (m > 0.15) {
            manual = true
            const sx = stick.x / m
            const sz = stick.z / m
            dir.set(rX * sx - fX * sz, 0, rZ * sx - fZ * sz)
            speed = (m > 0.92 ? RUN : WALK * Math.min(1, 0.3 + m)) * pace
            // thumbs are imprecise: pushing toward a door eases you into it
            if (dir.z < -0.5) {
              const door = ALL_DOORS.find((d) => Math.abs(d.x - player.pos.x) < 2.4 && player.pos.z - d.z < 4 && player.pos.z > d.z)
              if (door) {
                dir.x += THREE.MathUtils.clamp((door.x - player.pos.x) * 0.9, -0.9, 0.9)
                dir.normalize()
              }
            }
          }
        }
      }

      if (manual) player.auto = null
      if (!manual && player.auto && canMove) {
        // autopilot: head for the next waypoint, hurrying; sidestep if something is in the way
        const p = player.auto.points[0]
        const dx = p.x - player.pos.x
        const dz = p.z - player.pos.z
        const d = Math.hypot(dx, dz)
        if (d < 0.35 && player.auto.points.length > 1) player.auto.points.shift()
        else if (d > 0.05) {
          dir.set(dx / d, 0, dz / d)
          speed = RUN * pace * Math.min(1, 0.35 + d / 2)
          const s = stuck.current
          s.t += dt
          if (s.t > 0.5) {
            const moved = Math.hypot(player.pos.x - s.x, player.pos.z - s.z)
            s.side = moved < 0.6 ? 0.8 : Math.max(0, s.side - 0.5)
            s.t = 0
            s.x = player.pos.x
            s.z = player.pos.z
          }
          if (s.side > 0) {
            // slide around the obstacle (to the right of the path)
            dir.set(dir.x - dir.z * 1.4, 0, dir.z + dir.x * 1.4).normalize()
          }
        }
      }

      if (!canMove) dir.set(0, 0, 0)
      const target = tmpTarget.copy(dir).multiplyScalar(speed)
      // weighty acceleration, quicker braking
      const rate = target.lengthSq() > 0 ? 7 : 10
      player.vel.lerp(target, 1 - Math.exp(-rate * dt))
      player.pos.addScaledVector(player.vel, dt)
      if (!player.entering) {
        // the city (buildings, street props, parked vehicles), then traffic
        resolveCircle(player.pos, BODY_R, MASK.walk)
        collideTraffic(player.pos, BODY_R, 0)
      }

      const spd = Math.hypot(player.vel.x, player.vel.z)
      // third person (and autopilot) faces where you're going; first person faces where you look
      const steerByVelocity = !fp || (!!player.auto && !manual)
      if (spd > 0.3 && steerByVelocity) player.heading = angleLerp(player.heading, Math.atan2(player.vel.x, player.vel.z), 1 - Math.exp(-12 * dt))

      // door triggers (the four walk-in doors of the original street)
      if (canMove) {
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
      playerBody.driving = false
      playerBody.r = 0.45
      playerBody.len = 0.6
    }
    playerBody.x = player.pos.x
    playerBody.z = player.pos.z
    playerBody.h = player.heading

    // ------------------------------------------------------------ place the models
    const now = currentVehicle()
    const sp = Math.hypot(player.vel.x, player.vel.z)
    const r = root.current
    if (now) {
      const s = SPECS[now.kind]
      const b = now.body
      r.position.set(b.x, 0, b.z)
      r.rotation.y = b.heading
      tilt.current.rotation.set(s.twoWheeler ? 0 : b.pitch, 0, -b.lean)
      seat.current.position.set(s.seat.x, s.seat.y, s.seat.z)
      seat.current.scale.setScalar(s.seat.scale)
      seat.current.visible = s.seat.show
      shadow.current.visible = false
      motion.current.speed = 0
      motion.current.running = false
      motion.current.riding = now.kind
    } else {
      r.position.set(player.pos.x, 0, player.pos.z)
      r.rotation.y = player.heading
      tilt.current.rotation.set(0, 0, 0)
      seat.current.position.set(0, 0, 0)
      seat.current.scale.setScalar(1)
      seat.current.visible = true
      shadow.current.visible = true
      motion.current.speed = player.entering ? Math.max(sp, 2.5) : sp
      motion.current.running = sp > (WALK + RUN) / 2
      motion.current.riding = null
    }
    // your own ride (parked or driven) and the rental you're driving
    if (ownRoot.current && OWN.active) {
      const b = OWN.body
      ownRoot.current.position.set(b.x, 0, b.z)
      ownRoot.current.rotation.y = b.heading
      const m = ownMotion.current
      m.speed = b.speed
      m.steer = b.steer
      m.lean = b.lean
      m.pitch = b.pitch
    }
    if (rentRoot.current && now && now.owner === 'rental') {
      const b = now.body
      rentRoot.current.position.set(b.x, 0, b.z)
      rentRoot.current.rotation.y = b.heading
      const m = rentMotion.current
      m.speed = b.speed
      m.steer = b.steer
      m.lean = b.lean
      m.pitch = b.pitch
    }

    phaseT.current += dt * (4 + sp * 1.45)
    const s = Math.sin(phaseT.current)
    shadow.current.scale.setScalar(1 - Math.abs(s) * 0.1 * Math.min(1, sp / WALK))

    // footstep dust
    const step = Math.floor(phaseT.current / Math.PI)
    if (sp > 2.5 && !now && step !== lastStep.current) {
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
    void state
  })

  const fpOnStreet = pov === 'first' && phase === 'street'
  const curSpec = curD ? SPECS[curD.kind] : null
  // a car's cabin is too small for the full founder: a seated driver silhouette sits behind the glass instead
  const silhouette = curSpec && !curSpec.seat.show && !fpOnStreet ? DRIVER_SHIRT : false

  return (
    <>
      <group ref={root}>
        <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <circleGeometry args={[0.45, 24]} />
          <meshBasicMaterial color="#111" transparent opacity={0.28} depthWrite={false} />
        </mesh>
        <group ref={tilt}>
          <group ref={seat}>
            <FounderModel
              origin={founder?.origin ?? 'student'}
              tier={tier}
              wellbeing={wb}
              motion={motion}
              firstPerson={fpOnStreet}
            />
          </group>
        </group>
      </group>
      {ownKind && (
        <group ref={ownRoot} position={[OWN.body.x, 0, OWN.body.z]} rotation={[0, OWN.body.heading, 0]}>
          <Vehicle
            key={ownKind}
            kind={ownKind}
            look="own"
            motion={ownMotion}
            plate={OWN.plate}
            driver={drivingOwn ? silhouette : false}
            cockpit={drivingOwn && fpOnStreet}
          />
        </group>
      )}
      {rental && (
        <group ref={rentRoot} position={[rental.body.x, 0, rental.body.z]} rotation={[0, rental.body.heading, 0]}>
          <Vehicle
            key={rental.id}
            kind={rental.kind}
            look="shared"
            paint={rental.paint}
            motion={rentMotion}
            plate={rental.plate}
            driver={silhouette}
            cockpit={fpOnStreet}
          />
        </group>
      )}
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

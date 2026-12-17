import { RoundedBox, useKeyboardControls } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { create } from 'zustand'
import { useGame } from '../game/store'
import { ORIGINS } from '../game/origins'
import { BOUNDS, DOORS, OBSTACLES } from './layout'
import { player, resetPlayer, stick } from './playerState'

export type Controls = 'forward' | 'back' | 'left' | 'right' | 'sprint'

/** Screen fade used for door transitions. */
export const useFx = create<{ fade: boolean; setFade: (v: boolean) => void }>((set) => ({
  fade: false,
  setFade: (fade) => set({ fade }),
}))

const WALK = 5.2
const RUN = 8.4
const NPC_SPOTS = [
  { x: -12.2, z: -2.6 },
  { x: 3.6, z: -1.6 },
  { x: 12.6, z: -2.2 },
]

function angleLerp(a: number, b: number, t: number) {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

export function Player() {
  const root = useRef<THREE.Group>(null!)
  const body = useRef<THREE.Group>(null!)
  const armL = useRef<THREE.Group>(null!)
  const armR = useRef<THREE.Group>(null!)
  const legL = useRef<THREE.Group>(null!)
  const legR = useRef<THREE.Group>(null!)
  const shadow = useRef<THREE.Mesh>(null!)
  const puffs = useRef<THREE.Group>(null!)
  const phaseT = useRef(0)
  const lastStep = useRef(0)
  const puffIdx = useRef(0)
  const [, get] = useKeyboardControls<Controls>()
  const founder = useGame((s) => s.founder)
  const phase = useGame((s) => s.phase)
  const origin = ORIGINS[founder?.origin ?? 'student']

  // Reset on new run; reposition in front of the door when coming back out.
  const prevPhase = useRef(phase)
  useEffect(() => {
    const prev = prevPhase.current
    prevPhase.current = phase
    if (phase === 'street' && (prev === 'title' || prev === 'debrief')) resetPlayer()
    if (phase === 'street' && (prev === 'venue' || prev === 'vc')) {
      const venue = useGame.getState().venue ?? player.entering?.venue
      const door = DOORS.find((d) => d.venue === (player.entering?.venue ?? venue))
      if (door) {
        player.pos.set(door.x, 0, door.z + 2.4)
        player.heading = 0
        player.vel.set(0, 0, 0)
        player.doorCooldown = door.venue
      }
      player.entering = null
    }
    if (phase === 'title') resetPlayer()
  }, [phase])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20)
    const g = useGame.getState()
    const canMove = g.phase === 'street' && !player.entering
    const k = get()
    const dir = new THREE.Vector3((k.right ? 1 : 0) - (k.left ? 1 : 0), 0, (k.back ? 1 : 0) - (k.forward ? 1 : 0))
    let speed = k.sprint ? RUN : WALK
    if (dir.lengthSq() > 0) dir.normalize()
    else if (stick.active) {
      // touch joystick: analog walk, full push = hurry
      const m = Math.min(1, Math.hypot(stick.x, stick.z))
      if (m > 0.15) {
        dir.set(stick.x / m, 0, stick.z / m)
        speed = m > 0.92 ? RUN : WALK * Math.min(1, 0.3 + m)
        // thumbs are imprecise: pushing up near a door eases you into it
        if (dir.z < -0.5) {
          const door = DOORS.find((d) => Math.abs(d.x - player.pos.x) < 2.4 && player.pos.z - d.z < 4)
          if (door) {
            dir.x += THREE.MathUtils.clamp((door.x - player.pos.x) * 0.9, -0.9, 0.9)
            dir.normalize()
          }
        }
      }
    }
    if (dir.lengthSq() > 0 || (stick.active && Math.hypot(stick.x, stick.z) > 0.15)) player.auto = null
    else if (player.auto && canMove) {
      // autopilot: head for the next waypoint, hurrying
      const p = player.auto.points[0]
      const dx = p.x - player.pos.x
      const dz = p.z - player.pos.z
      const d = Math.hypot(dx, dz)
      if (d < 0.35 && player.auto.points.length > 1) player.auto.points.shift()
      else if (d > 0.05) {
        dir.set(dx / d, 0, dz / d)
        speed = RUN * Math.min(1, 0.35 + d / 2)
      }
    }
    if (!canMove) dir.set(0, 0, 0)
    const target = dir.multiplyScalar(speed)
    // weighty acceleration, quicker braking
    const rate = target.lengthSq() > 0 ? 7 : 10
    player.vel.lerp(target, 1 - Math.exp(-rate * dt))
    player.pos.addScaledVector(player.vel, dt)

    // world bounds
    player.pos.x = THREE.MathUtils.clamp(player.pos.x, BOUNDS.minX, BOUNDS.maxX)
    player.pos.z = THREE.MathUtils.clamp(player.pos.z, BOUNDS.minZ, BOUNDS.maxZ)
    // circular obstacles + NPCs
    for (const o of [...OBSTACLES, ...NPC_SPOTS.map((n) => ({ ...n, r: 0.55 }))]) {
      const dx = player.pos.x - o.x
      const dz = player.pos.z - o.z
      const d = Math.hypot(dx, dz)
      const min = o.r + 0.35
      if (d < min && d > 0.0001) {
        player.pos.x = o.x + (dx / d) * min
        player.pos.z = o.z + (dz / d) * min
      }
    }

    const sp = Math.hypot(player.vel.x, player.vel.z)
    if (sp > 0.3) player.heading = angleLerp(player.heading, Math.atan2(player.vel.x, player.vel.z), 1 - Math.exp(-12 * dt))

    // door triggers
    if (canMove) {
      for (const d of DOORS) {
        const dist = Math.hypot(player.pos.x - d.x, player.pos.z - d.z)
        if (player.doorCooldown === d.venue) {
          if (dist > 2.2) player.doorCooldown = null
          continue
        }
        if (dist < 1.25) {
          player.entering = { venue: d.venue, x: d.x, z: d.z, t: 0 }
          player.auto = null
          useFx.getState().setFade(true)
          setTimeout(() => {
            useGame.getState().enterVenue(d.venue)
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

    // animate
    const moving = Math.min(1, sp / WALK) + (player.entering ? 0.6 : 0)
    phaseT.current += dt * (4 + sp * 1.45)
    const s = Math.sin(phaseT.current)
    root.current.position.set(player.pos.x, 0, player.pos.z)
    root.current.rotation.y = player.heading
    body.current.position.y = 0.05 + Math.abs(s) * 0.11 * moving + Math.sin(phaseT.current * 0.5) * 0.015 * (1 - moving)
    body.current.rotation.z = s * 0.04 * moving
    body.current.rotation.x = Math.min(0.18, sp * 0.018)
    armL.current.rotation.x = s * 0.8 * moving
    armR.current.rotation.x = -s * 0.8 * moving
    legL.current.rotation.x = -s * 0.75 * moving
    legR.current.rotation.x = s * 0.75 * moving
    shadow.current.scale.setScalar(1 - Math.abs(s) * 0.12 * moving)

    // footstep dust
    const step = Math.floor(phaseT.current / Math.PI)
    if (sp > 2.5 && step !== lastStep.current) {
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
      ;((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - t)
    }
  })

  const hoodie = origin.color
  const accent = origin.accent
  const student = (founder?.origin ?? 'student') === 'student'

  return (
    <>
      <group ref={root}>
        <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <circleGeometry args={[0.5, 24]} />
          <meshBasicMaterial color="#1b1530" transparent opacity={0.35} depthWrite={false} />
        </mesh>
        <group ref={body}>
          {/* legs */}
          {[
            [legL, -0.17],
            [legR, 0.17],
          ].map(([ref, x], i) => (
            <group key={i} ref={ref as React.RefObject<THREE.Group>} position={[x as number, 0.72, 0]}>
              <mesh position={[0, -0.33, 0]} castShadow>
                <capsuleGeometry args={[0.12, 0.42, 4, 8]} />
                <meshStandardMaterial color="#2e2950" />
              </mesh>
              <mesh position={[0, -0.64, 0.06]} castShadow>
                <boxGeometry args={[0.22, 0.12, 0.34]} />
                <meshStandardMaterial color="#fff4e6" />
              </mesh>
            </group>
          ))}
          {/* torso */}
          <mesh position={[0, 1.15, 0]} castShadow>
            <capsuleGeometry args={[0.36, 0.45, 6, 14]} />
            <meshStandardMaterial color={hoodie} roughness={0.7} />
          </mesh>
          {/* hoodie pocket stripe */}
          <mesh position={[0, 1.02, 0.33]}>
            <boxGeometry args={[0.42, 0.14, 0.06]} />
            <meshStandardMaterial color={accent} />
          </mesh>
          {/* arms */}
          {[
            [armL, -0.47],
            [armR, 0.47],
          ].map(([ref, x], i) => (
            <group key={i} ref={ref as React.RefObject<THREE.Group>} position={[x as number, 1.42, 0]}>
              <mesh position={[0, -0.3, 0]} castShadow>
                <capsuleGeometry args={[0.1, 0.42, 4, 8]} />
                <meshStandardMaterial color={hoodie} roughness={0.7} />
              </mesh>
              <mesh position={[0, -0.6, 0]}>
                <sphereGeometry args={[0.1, 10, 10]} />
                <meshStandardMaterial color="#a8683a" />
              </mesh>
            </group>
          ))}
          {/* head */}
          <RoundedBox args={[0.62, 0.54, 0.56]} radius={0.16} smoothness={4} position={[0, 1.93, 0]} castShadow>
            <meshStandardMaterial color="#b07447" roughness={0.55} />
          </RoundedBox>
          <RoundedBox args={[0.5, 0.24, 0.1]} radius={0.06} position={[0, 1.95, 0.26]}>
            <meshStandardMaterial color="#1b1530" roughness={0.2} metalness={0.4} />
          </RoundedBox>
          {[-0.11, 0.11].map((x) => (
            <mesh key={x} position={[x, 1.95, 0.32]}>
              <boxGeometry args={[0.08, 0.06, 0.02]} />
              <meshBasicMaterial color={accent} toneMapped={false} />
            </mesh>
          ))}
          {student ? (
            <>
              {/* backwards cap + backpack */}
              <mesh position={[0, 2.2, 0]} castShadow>
                <sphereGeometry args={[0.31, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
                <meshStandardMaterial color={accent} />
              </mesh>
              <mesh position={[0, 2.2, -0.36]} rotation={[0.15, 0, 0]}>
                <boxGeometry args={[0.36, 0.04, 0.26]} />
                <meshStandardMaterial color={accent} />
              </mesh>
              <RoundedBox args={[0.5, 0.58, 0.24]} radius={0.08} position={[0, 1.2, -0.38]} castShadow>
                <meshStandardMaterial color="#3a2b5c" />
              </RoundedBox>
            </>
          ) : (
            <>
              {/* headphones + laptop sleeve */}
              <mesh position={[0, 2.08, 0]} rotation={[0, 0, 0]}>
                <torusGeometry args={[0.35, 0.04, 8, 20, Math.PI]} />
                <meshStandardMaterial color="#1b1530" />
              </mesh>
              {[-0.34, 0.34].map((x) => (
                <mesh key={x} position={[x, 1.93, 0]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.12, 0.12, 0.08, 14]} />
                  <meshStandardMaterial color={accent} />
                </mesh>
              ))}
              <mesh position={[0, 2.22, 0]}>
                <cylinderGeometry args={[0.015, 0.015, 0.22, 6]} />
                <meshStandardMaterial color="#1b1530" />
              </mesh>
              <mesh position={[0, 2.35, 0]}>
                <sphereGeometry args={[0.05, 8, 8]} />
                <meshBasicMaterial color={accent} toneMapped={false} />
              </mesh>
            </>
          )}
        </group>
      </group>
      <group ref={puffs}>
        {Array.from({ length: 10 }).map((_, i) => (
          <mesh key={i} visible={false}>
            <sphereGeometry args={[1, 8, 6]} />
            <meshBasicMaterial color="#f6dccb" transparent opacity={0.4} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </>
  )
}

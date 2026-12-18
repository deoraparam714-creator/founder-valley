import * as THREE from 'three'
import { SPAWN } from './layout'

/** Mutable, frame-rate state shared between player, camera and NPCs (kept out of React). */
export const player = {
  pos: new THREE.Vector3(SPAWN.x, 0, SPAWN.z),
  vel: new THREE.Vector3(),
  heading: Math.PI / 2, // facing +x
  doorCooldown: null as null | string,
  entering: null as null | { venue: string; x: number; z: number; t: number },
  /** Tap-to-go autopilot: waypoints along a clear lane, ending in a door. Manual input cancels it. */
  auto: null as null | { venue: string; points: { x: number; z: number }[] },
  /** Riding your own vehicle to a far door (tier ≥ 1). */
  ride: null as null | {
    phase: 'mount' | 'drive' | 'dismount'
    t: number
    toX: number
    v: number
  },
}

export function resetPlayer() {
  player.pos.set(SPAWN.x, 0, SPAWN.z)
  player.vel.set(0, 0, 0)
  player.heading = Math.PI / 2
  player.doorCooldown = null
  player.entering = null
  player.auto = null
  player.ride = null
}

/** Virtual joystick output, written by the touch layer: x right, z toward the camera, magnitude 0..1. */
export const stick = { x: 0, z: 0, active: false }

export function releaseStick() {
  stick.active = false
  stick.x = 0
  stick.z = 0
}

/** Walk to a venue's door along the clear sidewalk lane (z = 2.2), then straight up into it. */
export function goTo(venue: string, door: { x: number; z: number }) {
  const LANE = 2.2
  const pts: { x: number; z: number }[] = []
  if (Math.abs(player.pos.x - door.x) > 0.5) {
    pts.push({ x: player.pos.x, z: LANE }, { x: door.x, z: LANE })
  }
  pts.push({ x: door.x, z: door.z - 0.2 })
  player.auto = { venue, points: pts }
}

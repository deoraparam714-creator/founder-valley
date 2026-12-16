import * as THREE from 'three'
import { SPAWN } from './layout'

/** Mutable, frame-rate state shared between player, camera and NPCs (kept out of React). */
export const player = {
  pos: new THREE.Vector3(SPAWN.x, 0, SPAWN.z),
  vel: new THREE.Vector3(),
  heading: Math.PI / 2, // facing +x
  doorCooldown: null as null | string,
  entering: null as null | { venue: string; x: number; z: number; t: number },
}

export function resetPlayer() {
  player.pos.set(SPAWN.x, 0, SPAWN.z)
  player.vel.set(0, 0, 0)
  player.heading = Math.PI / 2
  player.doorCooldown = null
  player.entering = null
}

/** Virtual joystick output, written by the touch layer: x right, z toward the camera, magnitude 0..1. */
export const stick = { x: 0, z: 0, active: false }

export function releaseStick() {
  stick.active = false
  stick.x = 0
  stick.z = 0
}

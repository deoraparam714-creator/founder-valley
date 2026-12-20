import * as THREE from 'three'
import { SPAWN } from './layout'
import { camState } from './pov'

/** Mutable, frame-rate state shared between player, camera and NPCs (kept out of React). */
export const player = {
  pos: new THREE.Vector3(SPAWN.x, 0, SPAWN.z),
  vel: new THREE.Vector3(),
  heading: Math.PI / 2, // facing +x
  doorCooldown: null as null | string,
  entering: null as null | { venue: string; x: number; z: number; t: number },
  /** Tap-to-go autopilot: waypoints along a clear lane, ending in a door. Manual input cancels it. */
  auto: null as null | { venue: string; points: { x: number; z: number }[] },
  /** In a vehicle you are driving (null on foot). Maintained by the driving system (drive/fleet.ts). */
  vehicle: null as null | { id: string; kind: string },
  /** performance.now() of the last teleport (fast travel, metro): cameras snap instead of easing */
  teleportedAt: 0,
  /**
   * Legacy: the old cinematic "ride to a far door" (replaced by real driving). Always null now; kept so code
   * that still reads it (e.g. the parked ride on the home plot) keeps working.
   */
  ride: null as null | {
    phase: 'mount' | 'drive' | 'dismount'
    t: number
    toX: number
    v: number
  },
}

/**
 * Fast travel: put the founder at (x, z) facing `heading`, on foot. The driving system notices the
 * `teleportedAt` change and leaves the vehicle parked where it was; the camera snaps behind the founder.
 */
export function teleport(x: number, z: number, heading = player.heading) {
  player.pos.set(x, 0, z)
  player.vel.set(0, 0, 0)
  player.heading = heading
  player.auto = null
  player.ride = null
  player.entering = null
  player.doorCooldown = null
  player.teleportedAt = performance.now()
  camState.yaw = heading
  camState.lookYaw = 0
}

export function resetPlayer() {
  player.pos.set(SPAWN.x, 0, SPAWN.z)
  player.vel.set(0, 0, 0)
  player.heading = Math.PI / 2
  player.doorCooldown = null
  player.entering = null
  player.auto = null
  player.ride = null
  player.vehicle = null
  player.teleportedAt = performance.now()
  // the original street view: looking north at the shop fronts
  camState.yaw = Math.PI
  camState.lookYaw = 0
}

/** Virtual joystick output, written by the touch layer: x right, z toward the camera, magnitude 0..1. */
export const stick = { x: 0, z: 0, active: false }

export function releaseStick() {
  stick.active = false
  stick.x = 0
  stick.z = 0
}

/** The sidewalk lane the autopilot walks along on 80 Feet Road (clear of lamps, trees and stalls). */
const LANE = -0.75

/**
 * Walk to a venue's door on 80 Feet Road: along the sidewalk, then straight up into it. From elsewhere in the
 * city (or from behind a wheel) you are first put on the sidewalk near the door; any vehicle stays parked.
 */
export function goTo(venue: string, door: { x: number; z: number }) {
  const far = Math.abs(player.pos.x) > 56 || player.pos.z < -5 || player.pos.z > 12
  if (far) teleport(door.x + (player.pos.x < door.x ? -3 : 3), LANE, Math.PI)
  const pts: { x: number; z: number }[] = []
  if (Math.abs(player.pos.x - door.x) > 0.5) {
    pts.push({ x: player.pos.x, z: LANE }, { x: door.x, z: LANE })
  }
  pts.push({ x: door.x, z: door.z - 0.2 })
  player.auto = { venue, points: pts }
}

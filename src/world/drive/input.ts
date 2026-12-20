/**
 * Driving input. The touch layer (DriveControls) writes `touchDrive`; Player.tsx merges it with the keyboard
 * (W gas, S brake then reverse, A/D steer, Space handbrake, H horn) into `driveInput` every frame.
 */

/** Written by the on-screen controls. steer: -1 (right) .. +1 (left); pedals 0..1. */
export const touchDrive = { steer: 0, gas: 0, brake: 0, handbrake: false, horn: false, active: false }

/** The merged input the physics reads (steer + = left). */
export const driveInput = { throttle: 0, brake: 0, steer: 0, handbrake: false, horn: false }

export function releaseTouchDrive() {
  touchDrive.steer = 0
  touchDrive.gas = 0
  touchDrive.brake = 0
  touchDrive.handbrake = false
  touchDrive.horn = false
  touchDrive.active = false
}

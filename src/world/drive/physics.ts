/**
 * Arcade vehicle physics: a kinematic bicycle model with speed-dependent steering, a little drift (sideways slip
 * that grip removes over time; the handbrake lets it slide), two-wheelers leaning into turns, cars rolling and
 * pitching, and forgiving collisions: walls scrape and slow you, traffic only bumps (it brakes and honks).
 * No damage, ever. Allocates nothing.
 */
import { MASK, resolveCircle } from '../city/collide'
import { collideTraffic } from './traffic'
import { SPECS } from './specs'

export interface VehicleBody {
  kind: keyof typeof SPECS
  x: number
  z: number
  /** heading: 0 faces +z, π/2 faces +x */
  heading: number
  /** world velocity */
  vx: number
  vz: number
  /** signed speed along the heading (m/s), for wheels and the speedometer */
  speed: number
  /** front wheel angle (rad, + = left) */
  steer: number
  /** lean (two-wheelers) / roll (cars), + = toward the vehicle's left */
  lean: number
  pitch: number
  /** 0..1 engine load for the hum */
  rpm: number
}

export interface DriveControlsIn {
  throttle: number
  brake: number
  /** + = left */
  steer: number
  handbrake: boolean
}

const G = 9.81
const _c = { x: 0, z: 0 }
const res = { impact: 0, nx: 0, nz: 0 }

function angleTo(a: number, b: number) {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

/** Advance one vehicle. Returns the collision result of this step (impact 0..1, normal). */
export function stepVehicle(v: VehicleBody, inp: DriveControlsIn, dt: number) {
  const sp = SPECS[v.kind]
  res.impact = 0
  const sh = Math.sin(v.heading)
  const ch = Math.cos(v.heading)
  // forward f = (sh, ch), left l = (ch, -sh)
  let vf = v.vx * sh + v.vz * ch
  let vl = v.vx * ch - v.vz * sh

  // ---- longitudinal
  const thr = inp.throttle
  const brk = inp.brake
  let a = 0
  let driving = false
  if (thr > 0.01) {
    if (vf < -0.4) a += sp.brake * thr // rolling backwards: W brakes first
    else {
      const r = Math.max(0, vf) / sp.top
      a += sp.accel * thr * Math.max(0, 1 - r * r * r)
      driving = true
    }
  }
  if (brk > 0.01) {
    if (vf > 0.4) a -= sp.brake * brk
    else {
      // stopped (or nearly): S reverses
      const r = Math.max(0, -vf) / sp.reverse
      a -= sp.accel * 0.75 * brk * Math.max(0, 1 - r * r)
      driving = true
    }
  }
  if (inp.handbrake) a -= Math.sign(vf) * Math.min(7.5, Math.abs(vf) / Math.max(dt, 1e-3))
  const before = vf
  vf += a * dt
  // rolling resistance, engine braking when coasting, a little air drag: always against the motion
  const drag = (0.55 + (thr < 0.01 && brk < 0.01 ? 0.65 : 0) + 0.0012 * vf * vf) * dt
  if (Math.abs(vf) <= drag) {
    if (!driving) vf = 0
  } else vf -= Math.sign(vf) * drag
  // braking / drag never flips the direction by itself
  if (!driving && before !== 0 && Math.sign(vf) !== Math.sign(before)) vf = 0

  // ---- steering: speed-dependent lock, rate-limited
  const speedAbs = Math.abs(vf)
  const limit = Math.max(sp.lock * 0.13, Math.min(sp.lock, Math.atan((sp.wheelbase * sp.aLat) / Math.max(1, speedAbs * speedAbs))))
  const target = Math.max(-1, Math.min(1, inp.steer)) * limit
  const rate = (Math.abs(target) < Math.abs(v.steer) ? 5.5 : 3.2) * (sp.twoWheeler ? 1.3 : 1)
  const ds = target - v.steer
  v.steer += Math.sign(ds) * Math.min(Math.abs(ds), rate * dt)

  // ---- yaw (bicycle model) and slip
  let yawRate = (vf * Math.tan(v.steer)) / sp.wheelbase
  if (inp.handbrake && !sp.twoWheeler && speedAbs > 4) yawRate *= 1.35
  const grip = inp.handbrake ? sp.grip * (sp.twoWheeler ? 0.45 : 0.16) : sp.grip
  vl *= Math.exp(-grip * dt)
  v.heading += yawRate * dt
  if (v.heading > Math.PI) v.heading -= Math.PI * 2
  if (v.heading < -Math.PI) v.heading += Math.PI * 2
  // velocity stays in the old frame: next step it shows up as slip relative to the new heading
  v.vx = sh * vf + ch * vl
  v.vz = ch * vf - sh * vl

  // ---- move
  v.x += v.vx * dt
  v.z += v.vz * dt

  // ---- collisions: the world (walls scrape), then traffic (bumps)
  const nf = Math.sin(v.heading)
  const nc = Math.cos(v.heading)
  let hitN = false
  let nx = 0
  let nz = 0
  let depth = 0
  for (const cc of sp.circles) {
    _c.x = v.x + nf * cc.off
    _c.z = v.z + nc * cc.off
    const ox = _c.x
    const oz = _c.z
    const n = resolveCircle(_c, cc.r, MASK.drive)
    let tx = n ? n.nx : 0
    let tz = n ? n.nz : 0
    const t = collideTraffic(_c, cc.r, Math.min(1, speedAbs / 6))
    if (t) {
      tx = t.nx
      tz = t.nz
    }
    if (n || t) {
      const dx = _c.x - ox
      const dz = _c.z - oz
      v.x += dx
      v.z += dz
      const d = Math.hypot(dx, dz)
      if (d > depth) {
        depth = d
        nx = tx
        nz = tz
      }
      hitN = true
    }
  }
  if (hitN) {
    const vn = v.vx * nx + v.vz * nz
    if (vn < 0) {
      // remove the part going into the obstacle (a small bounce), scrape the rest
      v.vx -= 1.15 * vn * nx
      v.vz -= 1.15 * vn * nz
      const imp = Math.min(1, -vn / 12)
      const keep = Math.exp(-dt * 1.5) * (1 - Math.min(0.5, imp * 0.8))
      v.vx *= keep
      v.vz *= keep
      res.impact = imp
      res.nx = nx
      res.nz = nz
      // glancing blows swing the nose along the wall (scraping along it); head-on ones just stop you
      let tX = -nz
      let tZ = nx
      if (tX * nf + tZ * nc < 0) {
        tX = -tX
        tZ = -tZ
      }
      const oblique = 1 - Math.abs(nf * nx + nc * nz)
      if (vf > 1) v.heading += angleTo(v.heading, Math.atan2(tX, tZ)) * Math.min(0.3, 0.04 + imp * 0.5) * oblique
    } else {
      // resting against something: gentle friction
      const keep = Math.exp(-dt * 1.2)
      v.vx *= keep
      v.vz *= keep
    }
  }

  // ---- outputs: signed speed, lean / roll, pitch, rpm
  const fx = Math.sin(v.heading)
  const fz = Math.cos(v.heading)
  v.speed = v.vx * fx + v.vz * fz
  const latAcc = v.speed * yawRate
  let leanT: number
  if (sp.twoWheeler) leanT = Math.max(-sp.lean, Math.min(sp.lean, Math.atan(latAcc / G)))
  else leanT = Math.max(-sp.lean, Math.min(sp.lean, -latAcc * (sp.kind === 'auto' ? 0.03 : 0.007)))
  v.lean += (leanT - v.lean) * Math.min(1, dt * (sp.twoWheeler ? 6 : 5))
  const pitchT = Math.max(-0.045, Math.min(0.045, -a * (sp.twoWheeler ? 0.0025 : 0.004)))
  v.pitch += (pitchT - v.pitch) * Math.min(1, dt * 5)
  const sr = Math.abs(v.speed) / sp.top
  const gears = sp.twoWheeler && sp.kind === 'scooter' ? 1 : 4
  const g = Math.min(gears - 1, Math.floor(sr * gears))
  const inGear = gears === 1 ? sr : sr * gears - g
  const rpmT = Math.min(1, 0.12 + 0.7 * inGear + 0.2 * thr)
  v.rpm += (rpmT - v.rpm) * Math.min(1, dt * 6)
  return res
}

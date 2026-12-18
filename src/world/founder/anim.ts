/**
 * Procedural pose library for the founder. Every mode writes a flat pose vector (joint eulers + hips/model transforms);
 * the component blends the active modes by weight, so switching poses cross-fades instead of snapping.
 */
import { J, LEG, NJ } from './body'

export type Mode = 'loco' | 'ride' | 'bike' | 'drive' | 'sit' | 'sleep' | 'smoke' | 'phone' | 'workout' | 'laptop' | 'cook'
export const MODES: Mode[] = ['loco', 'ride', 'bike', 'drive', 'sit', 'sleep', 'smoke', 'phone', 'workout', 'laptop', 'cook']

export const HP = NJ * 3 // hips position (3)
export const MP = HP + 3 // model position (3)
export const MR = MP + 3 // model rotation (3)
export const PL = MR + 3

export interface Ctx {
  t: number
  /** locomotion cycle phase (radians) */
  phase: number
  /** 0 idle .. 1 walking */
  move: number
  /** 0 walk .. 1 run */
  run: number
  /** decline 0..1 (wellbeing below ~0.45), strong decline 0..1 (below ~0.25), thriving 0..1 */
  d: number
  st: number
  th: number
  /** smoke cycle: 0..1 hand-at-mouth amount */
  puff: number
  /** typing / scrolling / stirring clocks */
  work: number
}

const TAU = Math.PI * 2

function setJ(o: Float32Array, j: number, x: number, y: number, z: number) {
  o[j * 3] = x
  o[j * 3 + 1] = y
  o[j * 3 + 2] = z
}
function addJ(o: Float32Array, j: number, x: number, y: number, z: number) {
  o[j * 3] += x
  o[j * 3 + 1] += y
  o[j * 3 + 2] += z
}

/**
 * side: +1 left (+x), -1 right. flex > 0 raises the arm forward, abd > 0 lifts it out sideways,
 * twist rotates the upper arm about its axis, elbow > 0 bends the forearm forward, pron rotates the forearm.
 */
function arm(o: Float32Array, side: number, flex: number, abd: number, twist: number, elbow: number, pron = 0, wrist = 0, wristDev = 0) {
  const a = side > 0 ? J.armL : J.armR
  setJ(o, a, -flex, side * twist, side * abd)
  setJ(o, a + 1, -elbow, side * pron, 0)
  setJ(o, a + 2, wrist, 0, side * wristDev)
}
/** flex > 0 swings the thigh forward; knee > 0 bends; ankle > 0 points the toes down. */
function leg(o: Float32Array, side: number, flex: number, abd: number, knee: number, ankle: number, twist = 0) {
  const th = side > 0 ? J.thighL : J.thighR
  setJ(o, th, -flex, side * twist, side * abd)
  setJ(o, th + 1, knee, 0, 0)
  setJ(o, th + 2, ankle, 0, -side * abd)
}

function rest(o: Float32Array) {
  o.fill(0)
  o[HP + 1] = 1.04
  arm(o, 1, 0.02, 0.05, 0, 0.14)
  arm(o, -1, 0.02, 0.05, 0, 0.14)
}

/** Lowest point of a foot (heel or toe) relative to the hips joint, using the sagittal-plane chain. */
function footLow(o: Float32Array, side: number) {
  const th = side > 0 ? J.thighL : J.thighR
  const a = o[0] + o[th * 3]
  const k = a + o[(th + 1) * 3]
  const f = k + o[(th + 2) * 3]
  const ca = Math.cos(o[th * 3 + 2])
  const ankleY = -LEG.hipDrop - (LEG.thigh * Math.cos(a) + LEG.shin * Math.cos(k)) * ca
  const c = Math.cos(f)
  const s = Math.sin(f)
  const heel = -LEG.ankle * c + 0.075 * s
  const toe = -LEG.ankle * c - 0.235 * s
  return ankleY + Math.min(heel, toe)
}
function pinToGround(o: Float32Array) {
  o[HP + 1] = -Math.min(footLow(o, 1), footLow(o, -1))
}

const bump = (p: number, c: number, w: number) => {
  let x = (p - c) % TAU
  if (x > Math.PI) x -= TAU
  if (x < -Math.PI) x += TAU
  if (Math.abs(x) >= w) return 0
  const k = Math.cos((x / w) * Math.PI * 0.5)
  return k * k
}

/** Slouch / rounded shoulders / head forward for low wellbeing; chest-up for thriving. Applies to upright modes. */
function posture(o: Float32Array, c: Ctx, k = 1) {
  const d = c.d * k
  const st = c.st * k
  const th = c.th * k
  addJ(o, J.spine, 0.09 * d + 0.1 * st - 0.03 * th, 0, 0)
  addJ(o, J.chest, 0.1 * d + 0.12 * st - 0.04 * th, 0, 0)
  addJ(o, J.neck, 0.16 * d + 0.12 * st, 0, 0)
  addJ(o, J.head, -0.06 * d + 0.12 * st + 0.02 * th, 0, 0)
  // rounded, dropped shoulders
  addJ(o, J.clavL, 0, -0.16 * d - 0.08 * st + 0.05 * th, -0.05 * d - 0.04 * st)
  addJ(o, J.clavR, 0, 0.16 * d + 0.08 * st - 0.05 * th, 0.05 * d + 0.04 * st)
}

function breathe(o: Float32Array, c: Ctx, amt = 1) {
  const b = Math.sin(c.t * TAU * (0.22 + 0.06 * c.d)) * amt
  addJ(o, J.chest, -0.012 * b, 0, 0)
  addJ(o, J.clavL, 0, 0, 0.012 * b)
  addJ(o, J.clavR, 0, 0, -0.012 * b)
  addJ(o, J.neck, 0.008 * b, 0, 0)
}

function idleHead(o: Float32Array, c: Ctx, amt = 1) {
  const t = c.t
  addJ(o, J.head, 0.03 * Math.sin(t * 0.31) * amt, (0.18 * Math.sin(t * 0.23) * Math.sin(t * 0.11 + 1) + 0.05 * Math.sin(t * 0.7)) * amt, 0.02 * Math.sin(t * 0.17) * amt)
}

/* ------------------------------------------------------------------ modes */

export function poseLoco(o: Float32Array, c: Ctx) {
  rest(o)
  const m = c.move
  const im = 1 - m
  const r = c.run * m
  const p = c.phase
  const t = c.t

  // --- idle: weight shift + breathing
  const sway = Math.sin(t * TAU * 0.085) * 0.8 + Math.sin(t * TAU * 0.031) * 0.2
  const dx = 0.022 * sway * im
  o[HP] = dx
  o[2] = -0.03 * sway * im // hips roll toward the loaded leg
  for (const side of [1, -1]) {
    const relaxed = Math.max(0, -side * sway) * im
    leg(o, side, 0.02 + 0.06 * relaxed, 0.035 - (side * dx) / 0.95 + 0.03 * side * o[2], 0.04 + 0.16 * relaxed + 0.06 * c.d, -0.02 + 0.06 * relaxed)
  }
  addJ(o, J.spine, 0, 0, 0.02 * sway * im)
  addJ(o, J.chest, 0, 0, 0.01 * sway * im)
  idleHead(o, c, im)
  breathe(o, c, im)

  // --- walk / run cycle
  if (m > 0.001) {
    const fL = Math.sin(p)
    const fR = -fL
    const drag = 1 - 0.45 * c.d - 0.25 * c.st
    const A = (0.42 + 0.2 * c.run) * (1 - 0.25 * c.d) * (1 + 0.08 * c.th)
    for (const side of [1, -1]) {
      const ph = side > 0 ? p : p + Math.PI
      const f = Math.sin(ph)
      const flex = A * f + 0.25 * c.run * Math.max(0, f)
      const swing = Math.pow(Math.max(0, Math.cos(ph - 0.35)), 1.4)
      const knee = 0.06 + (0.62 + 0.95 * c.run) * swing * drag + 0.22 * c.run * (1 - swing) + 0.08 * c.d
      const pitch = -0.22 * bump(ph, Math.PI / 2 - 0.15, 0.9) * drag + (0.42 + 0.2 * c.run) * bump(ph, 1.5 * Math.PI + 0.45, 0.85) * drag
      const ankle = flex - knee + pitch
      const th = side > 0 ? J.thighL : J.thighR
      // blend into the idle leg pose
      o[th * 3] = o[th * 3] * im + -flex * m
      o[(th + 1) * 3] = o[(th + 1) * 3] * im + knee * m
      o[(th + 2) * 3] = o[(th + 2) * 3] * im + ankle * m
      o[th * 3 + 2] = o[th * 3 + 2] * im + side * 0.025 * m
      o[(th + 2) * 3 + 2] = o[(th + 2) * 3 + 2] * im - side * 0.025 * m
    }
    // arms counter-swing
    const B = (0.38 + 0.32 * c.run) * (1 - 0.5 * c.d) * (1 + 0.25 * c.th)
    for (const side of [1, -1]) {
      const f = side > 0 ? fR : fL
      const flex = B * f + 0.12 * c.run + 0.08 * c.d
      const elbow = 0.22 + 1.15 * c.run + 0.3 * Math.max(0, f) * (1 - c.run) + 0.12 * c.d
      const a = side > 0 ? J.armL : J.armR
      o[a * 3] = o[a * 3] * im + -flex * m
      o[a * 3 + 2] = o[a * 3 + 2] * im + side * (0.1 + 0.08 * c.run) * m
      o[(a + 1) * 3] = o[(a + 1) * 3] * im + -elbow * m
      o[(a + 1) * 3 + 1] = side * 0.3 * c.run * m
    }
    // torso twist: pelvis follows the legs, shoulders follow the arms
    o[1] += -0.12 * fL * m * (1 - 0.3 * c.run)
    addJ(o, J.spine, (0.04 + 0.14 * c.run) * m, 0.1 * fL * m, 0)
    addJ(o, J.chest, 0.02 * m, 0.11 * fL * m, 0)
    addJ(o, J.neck, -0.03 * c.run * m, 0, 0)
    addJ(o, J.head, -0.03 * c.run * m + 0.02 * Math.sin(p * 2) * m, -0.12 * fL * m, 0)
    o[2] += 0.035 * Math.cos(p * 2) * m * (1 - c.run) // hip drop on the swing side
    o[HP] += 0.012 * Math.cos(p) * m * (1 - c.run)
  }
  posture(o, c)
  pinToGround(o)
  // run has a flight phase; thriving walk has a little extra spring
  o[HP + 1] += r * 0.06 * Math.abs(Math.sin(p)) + m * c.th * 0.012 * Math.abs(Math.cos(p)) - m * c.d * 0.01
}

/** Scooter / motorcycle. Seat contact (bottom of the pelvis) at the model origin. */
export function poseRide(o: Float32Array, c: Ctx, bike: boolean) {
  rest(o)
  o[HP + 1] = 0.11
  o[0] = bike ? 0.12 : -0.04
  addJ(o, J.spine, bike ? 0.14 : 0.08, 0, 0)
  addJ(o, J.chest, bike ? 0.06 : 0.04, 0, 0)
  addJ(o, J.neck, -0.06, 0, 0)
  addJ(o, J.head, bike ? -0.18 : -0.06, 0, 0)
  const hx = o[0]
  for (const side of [1, -1]) {
    if (bike) leg(o, side, 1.25 - hx, 0.2, 1.75, -0.15)
    else leg(o, side, 1.42 - hx, 0.12, 1.42, 0.0)
    arm(o, side, bike ? 0.95 : 0.85, 0.22, 0.25, bike ? 0.35 : 0.55, -0.6, 0.15, 0.2)
  }
  // a little road sway
  const s = Math.sin(c.t * 1.7) * 0.015
  addJ(o, J.spine, 0, 0, s)
  addJ(o, J.head, 0, Math.sin(c.t * 0.4) * 0.12, -s)
  breathe(o, c, 0.6)
}

/** Car seat: seat contact at origin, reclined, hands on a wheel ~0.55 ahead at shoulder-low height. */
export function poseDrive(o: Float32Array, c: Ctx) {
  rest(o)
  o[HP + 1] = 0.11
  o[0] = -0.2
  addJ(o, J.spine, 0.02, 0, 0)
  addJ(o, J.chest, 0.02, 0, 0)
  addJ(o, J.neck, 0.08, 0, 0)
  addJ(o, J.head, 0.06, 0, 0)
  const steer = Math.sin(c.t * 0.6) * 0.06
  for (const side of [1, -1]) {
    leg(o, side, 1.3 + 0.2, 0.1, 1.05, -0.3)
    arm(o, side, 0.95 + side * steer, 0.3, 0.2, 0.55, -0.5, 0.1, 0)
  }
  breathe(o, c, 0.6)
  idleHead(o, c, 0.4)
}

function sitBase(o: Float32Array, c: Ctx) {
  rest(o)
  o[HP + 1] = 0.6
  o[HP + 2] = 0
  o[0] = -0.06
  for (const side of [1, -1]) leg(o, side, 1.5 + o[0] * -1 - 0.06, 0.1, 1.52, 0.0, side * 0.04)
  addJ(o, J.spine, 0.1 + 0.18 * c.d + 0.12 * c.st, 0, 0)
  addJ(o, J.chest, 0.06 + 0.12 * c.d, 0, 0)
  addJ(o, J.neck, 0.04 + 0.12 * c.d, 0, 0)
  addJ(o, J.clavL, 0, -0.1 * c.d, -0.04 * c.d)
  addJ(o, J.clavR, 0, 0.1 * c.d, 0.04 * c.d)
  breathe(o, c)
}

export function poseSit(o: Float32Array, c: Ctx) {
  sitBase(o, c)
  for (const side of [1, -1]) arm(o, side, 0.42, 0.1, 0.25, 0.95, -0.4, 0.25, 0)
  idleHead(o, c)
}

export function posePhone(o: Float32Array, c: Ctx) {
  sitBase(o, c)
  addJ(o, J.spine, 0.12, 0, 0)
  addJ(o, J.neck, 0.32, 0, 0)
  addJ(o, J.head, 0.3, 0, 0)
  const scroll = Math.max(0, Math.sin(c.work * 2.2)) ** 3
  // right hand holds the phone, left hand cradles under it
  arm(o, -1, 0.42, 0.06, 0.45, 1.68, -1.25, -0.25 + 0.04 * scroll, 0.1)
  arm(o, 1, 0.42, 0.04, 0.5, 1.55, -1.2, -0.2, 0)
  addJ(o, J.head, 0.02 * scroll, 0.03 * Math.sin(c.t * 0.5), 0)
}

export function poseLaptop(o: Float32Array, c: Ctx) {
  sitBase(o, c)
  addJ(o, J.spine, 0.1, 0, 0)
  addJ(o, J.neck, 0.22, 0, 0)
  addJ(o, J.head, 0.22, 0.05 * Math.sin(c.t * 0.4), 0)
  const w = c.work * 9
  for (const side of [1, -1]) {
    const tap = Math.max(0, Math.sin(w + (side > 0 ? 0 : 1.7))) ** 4
    arm(o, side, 0.32, 0.05, 0.3, 1.25, -1.35, 0.25 - 0.12 * tap, 0)
    addJ(o, side > 0 ? J.handL : J.handR, 0, 0, 0)
  }
  const burst = Math.sin(c.t * 0.9) > -0.3 ? 1 : 0
  addJ(o, J.foreL, 0.03 * Math.sin(w * 0.5) * burst, 0, 0)
  addJ(o, J.foreR, 0.03 * Math.sin(w * 0.5 + 1) * burst, 0, 0)
}

/** Lying on the back; head toward -z, feet toward +z; back resting at y ~0.55. */
export function poseSleep(o: Float32Array, c: Ctx) {
  rest(o)
  o[HP + 1] = 0
  o[MP + 1] = 0.66
  o[MR] = -Math.PI / 2
  addJ(o, J.neck, 0.18, 0, 0)
  addJ(o, J.head, 0.08, 0.25, 0.05)
  leg(o, 1, 0.22, 0.06, 0.4, 0.45)
  leg(o, -1, 0.0, 0.08, 0.06, 0.5)
  arm(o, 1, 0.55, 0.12, 0.3, 1.55, -0.6, 0.1)
  arm(o, -1, 0.05, 0.16, 0.2, 0.3, 0, 0.1)
  // slow deep breathing
  const b = Math.sin(c.t * TAU * 0.16)
  addJ(o, J.chest, -0.03 * b, 0, 0)
  addJ(o, J.spine, -0.01 * b, 0, 0)
}

/** Standing at a railing, smoking with the right hand. c.puff 0..1 brings the hand to the mouth. */
export function poseSmoke(o: Float32Array, c: Ctx) {
  rest(o)
  const sway = Math.sin(c.t * TAU * 0.07)
  o[HP] = 0.015 * sway
  for (const side of [1, -1]) leg(o, side, 0.03, 0.05, 0.05 + 0.06 * Math.max(0, -side * sway), 0.0)
  addJ(o, J.spine, 0.1, 0.05, 0)
  addJ(o, J.chest, 0.04, 0.05, 0)
  // left forearm resting on the railing in front
  arm(o, 1, 0.75, 0.15, -0.1, 0.95, -0.8, 0.1, 0)
  // right hand: low (waist) <-> mouth
  const u = c.puff
  arm(o, -1, 0.18 + 0.12 * u, 0.12 + 0.3 * u, 0.5 + 0.2 * u, 1.35 + 1.0 * u, -0.6 - 0.6 * u, -0.25 - 0.15 * u, 0.1)
  addJ(o, J.head, -0.08 * u, -0.1 * u + 0.1, 0)
  addJ(o, J.neck, 0.05, 0, 0)
  posture(o, c)
  breathe(o, c, 1 - u)
  idleHead(o, c, 0.6 * (1 - u))
  pinToGround(o)
}

/** Jumping jacks. */
export function poseWorkout(o: Float32Array, c: Ctx) {
  rest(o)
  const f = 1.05 * (1 - 0.3 * c.d)
  const ph = c.work * TAU * f
  const open = (1 - Math.cos(ph)) / 2
  const effort = 1 - 0.35 * c.d
  for (const side of [1, -1]) {
    leg(o, side, 0.02, 0.04 + 0.26 * open * effort, 0.1 + 0.12 * Math.abs(Math.sin(ph)), 0.1)
    arm(o, side, 0.1 * open, 0.12 + 2.75 * open * effort, 0.3 * open, 0.2 + 0.15 * (1 - open), 0, 0)
  }
  addJ(o, J.spine, 0.04 + 0.08 * c.d, 0, 0)
  addJ(o, J.head, -0.05 * open, 0, 0)
  pinToGround(o)
  o[HP + 1] += 0.09 * effort * Math.abs(Math.sin(ph))
}

/** Standing at a stove, stirring with a ladle (right hand), left hand steadying the pot. */
export function poseCook(o: Float32Array, c: Ctx) {
  rest(o)
  const w = c.work * TAU * 0.7
  for (const side of [1, -1]) leg(o, side, 0.02, 0.06, 0.05, 0)
  addJ(o, J.spine, 0.12, -0.05, 0)
  addJ(o, J.chest, 0.04, -0.03, 0)
  addJ(o, J.neck, 0.18, 0, 0)
  addJ(o, J.head, 0.22, 0.1, 0)
  arm(o, -1, 0.55 + 0.1 * Math.sin(w), 0.22 + 0.08 * Math.cos(w), 0.4, 1.15 + 0.12 * Math.cos(w), -0.9, -0.3, 0)
  arm(o, 1, 0.55, 0.15, 0.2, 1.1, -0.6, 0.1, 0)
  posture(o, c, 0.7)
  breathe(o, c)
  pinToGround(o)
}

export function computeMode(mode: Mode, o: Float32Array, c: Ctx) {
  switch (mode) {
    case 'loco':
      return poseLoco(o, c)
    case 'ride':
      return poseRide(o, c, false)
    case 'bike':
      return poseRide(o, c, true)
    case 'drive':
      return poseDrive(o, c)
    case 'sit':
      return poseSit(o, c)
    case 'sleep':
      return poseSleep(o, c)
    case 'smoke':
      return poseSmoke(o, c)
    case 'phone':
      return posePhone(o, c)
    case 'workout':
      return poseWorkout(o, c)
    case 'laptop':
      return poseLaptop(o, c)
    case 'cook':
      return poseCook(o, c)
  }
}

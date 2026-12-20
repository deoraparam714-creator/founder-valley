/**
 * Driving specs for every DriveKind: handling (arcade, forgiving), size, collision circles, where the founder sits,
 * where the cockpit camera goes, chase-camera framing, and the flavour bits (names, rental prices, horn pitch).
 *
 * Units: metres, seconds, radians. Speeds in m/s (km/h = m/s × 3.6). Vehicle-local frame: facing +z, origin on the
 * ground at the vehicle centre; cars are right-hand drive, so the driver sits at x < 0.
 */
import type { DriveKind } from '../city/plan'

export interface DriveSpec {
  kind: DriveKind
  /** "Scooter", "Goods truck" */
  name: string
  /** top speed forward (m/s) */
  top: number
  /** acceleration from standstill (m/s²); fades toward top speed */
  accel: number
  /** service brake deceleration (m/s²) */
  brake: number
  /** top speed in reverse (m/s) */
  reverse: number
  /** front wheel steering lock (rad) */
  lock: number
  /** lateral acceleration the tyres hold before steering is limited (m/s²): speed-dependent steering */
  aLat: number
  /** how fast sideways slip dies away (1/s): high = grippy, low = drifty */
  grip: number
  wheelbase: number
  length: number
  width: number
  height: number
  /** collision circles along the length (vehicle-local z offset, radius) */
  circles: { off: number; r: number }[]
  twoWheeler: boolean
  /** max lean into turns (two-wheelers) or body roll (cars, the auto) in rad */
  lean: number
  /** founder hips (vehicle-local). `show`: the founder is drawn seated; otherwise a small driver silhouette */
  seat: { x: number; y: number; z: number; show: boolean; scale: number }
  /** first-person eye (vehicle-local) */
  eye: { x: number; y: number; z: number }
  /** chase camera: distance behind, height above the ground, look-at height */
  cam: { dist: number; height: number; look: number }
  /** rental price per hour, in rupees (pure flavour) */
  rent: number
  /** horn: base pitch (Hz) and character */
  horn: { hz: number; kind: 'beep' | 'dual' | 'air' | 'bulb' }
  /** engine hum pitch at idle and at top speed (Hz) */
  engine: [number, number]
}

const S = (s: DriveSpec) => s

export const SPECS: Record<DriveKind, DriveSpec> = {
  scooter: S({
    kind: 'scooter',
    name: 'Scooter',
    top: 60 / 3.6,
    accel: 4.2,
    brake: 8,
    reverse: 1.6,
    lock: 0.62,
    aLat: 9,
    grip: 13,
    wheelbase: 1.17,
    length: 1.86,
    width: 0.74,
    height: 1.36,
    circles: [
      { off: 0.5, r: 0.42 },
      { off: -0.5, r: 0.42 },
    ],
    twoWheeler: true,
    lean: 0.55,
    seat: { x: 0, y: 0.9, z: -0.36, show: true, scale: 1 },
    eye: { x: 0, y: 2.55, z: -0.1 },
    cam: { dist: 4.6, height: 2.5, look: 1.5 },
    rent: 49,
    horn: { hz: 620, kind: 'beep' },
    engine: [95, 230],
  }),
  bike: S({
    kind: 'bike',
    name: 'Motorcycle',
    top: 80 / 3.6,
    accel: 5.2,
    brake: 8.5,
    reverse: 1.6,
    lock: 0.55,
    aLat: 10,
    grip: 13,
    wheelbase: 1.46,
    length: 2.2,
    width: 0.8,
    height: 1.42,
    circles: [
      { off: 0.62, r: 0.44 },
      { off: -0.6, r: 0.44 },
    ],
    twoWheeler: true,
    lean: 0.6,
    seat: { x: 0, y: 1.0, z: -0.2, show: true, scale: 1 },
    eye: { x: 0, y: 2.62, z: 0.08 },
    cam: { dist: 5, height: 2.6, look: 1.5 },
    rent: 79,
    horn: { hz: 520, kind: 'beep' },
    engine: [55, 160],
  }),
  auto: S({
    kind: 'auto',
    name: 'Auto-rickshaw',
    top: 45 / 3.6,
    accel: 2.7,
    brake: 6.5,
    reverse: 2.5,
    lock: 0.62,
    aLat: 6.5,
    grip: 10,
    wheelbase: 1.88,
    length: 2.8,
    width: 1.4,
    height: 2.3,
    circles: [
      { off: 0.7, r: 0.7 },
      { off: -0.65, r: 0.72 },
    ],
    twoWheeler: false,
    lean: 0.13,
    seat: { x: 0, y: 1.02, z: 0.3, show: true, scale: 0.9 },
    eye: { x: 0, y: 2.0, z: 0.55 },
    cam: { dist: 6.2, height: 3.0, look: 1.6 },
    rent: 99,
    horn: { hz: 440, kind: 'bulb' },
    engine: [70, 150],
  }),
  hatch: S({
    kind: 'hatch',
    name: 'Hatchback',
    top: 90 / 3.6,
    accel: 4.3,
    brake: 9,
    reverse: 5,
    lock: 0.6,
    aLat: 10.5,
    grip: 9,
    wheelbase: 2.42,
    length: 3.8,
    width: 1.68,
    height: 1.42,
    circles: [
      { off: 1.05, r: 0.86 },
      { off: -1.05, r: 0.86 },
    ],
    twoWheeler: false,
    lean: 0.05,
    seat: { x: -0.4, y: 0.56, z: -0.22, show: false, scale: 0.8 },
    eye: { x: -0.4, y: 1.24, z: -0.05 },
    cam: { dist: 7, height: 3.0, look: 1.3 },
    rent: 149,
    horn: { hz: 410, kind: 'dual' },
    engine: [48, 140],
  }),
  suv: S({
    kind: 'suv',
    name: 'SUV',
    top: 100 / 3.6,
    accel: 4.6,
    brake: 9,
    reverse: 5,
    lock: 0.56,
    aLat: 10,
    grip: 8.5,
    wheelbase: 2.6,
    length: 4.35,
    width: 1.9,
    height: 1.68,
    circles: [
      { off: 1.3, r: 0.95 },
      { off: 0, r: 0.95 },
      { off: -1.3, r: 0.95 },
    ],
    twoWheeler: false,
    lean: 0.06,
    seat: { x: -0.4, y: 0.72, z: -0.28, show: false, scale: 0.8 },
    eye: { x: -0.4, y: 1.45, z: -0.1 },
    cam: { dist: 7.6, height: 3.2, look: 1.4 },
    rent: 249,
    horn: { hz: 380, kind: 'dual' },
    engine: [42, 125],
  }),
  luxury: S({
    kind: 'luxury',
    name: 'Luxury sedan',
    top: 120 / 3.6,
    accel: 6.2,
    brake: 10,
    reverse: 5.5,
    lock: 0.52,
    aLat: 12,
    grip: 9,
    wheelbase: 3.0,
    length: 5.08,
    width: 2.0,
    height: 1.46,
    circles: [
      { off: 1.55, r: 1.0 },
      { off: 0, r: 1.0 },
      { off: -1.55, r: 1.0 },
    ],
    twoWheeler: false,
    lean: 0.04,
    seat: { x: -0.4, y: 0.58, z: -0.32, show: false, scale: 0.8 },
    eye: { x: -0.4, y: 1.28, z: -0.15 },
    cam: { dist: 8, height: 3.0, look: 1.3 },
    rent: 999,
    horn: { hz: 360, kind: 'dual' },
    engine: [38, 120],
  }),
  truck: S({
    kind: 'truck',
    name: 'Goods truck',
    top: 60 / 3.6,
    accel: 2.1,
    brake: 6,
    reverse: 3.5,
    lock: 0.6,
    aLat: 5.5,
    grip: 8,
    wheelbase: 4.45,
    length: 7.6,
    width: 2.4,
    height: 3.3,
    circles: [
      { off: 2.6, r: 1.2 },
      { off: 1.3, r: 1.2 },
      { off: 0, r: 1.2 },
      { off: -1.3, r: 1.2 },
      { off: -2.6, r: 1.2 },
    ],
    twoWheeler: false,
    lean: 0.05,
    seat: { x: -0.55, y: 1.5, z: 2.75, show: false, scale: 0.95 },
    eye: { x: -0.55, y: 2.35, z: 2.95 },
    cam: { dist: 11.5, height: 4.6, look: 2.2 },
    rent: 399,
    horn: { hz: 250, kind: 'air' },
    engine: [32, 85],
  }),
  bus: S({
    kind: 'bus',
    name: 'City bus',
    top: 55 / 3.6,
    accel: 1.9,
    brake: 5.5,
    reverse: 3,
    lock: 0.66,
    aLat: 5,
    grip: 8,
    wheelbase: 5.7,
    length: 10.4,
    width: 2.5,
    height: 3.15,
    circles: [
      { off: 3.95, r: 1.25 },
      { off: 2.63, r: 1.25 },
      { off: 1.32, r: 1.25 },
      { off: 0, r: 1.25 },
      { off: -1.32, r: 1.25 },
      { off: -2.63, r: 1.25 },
      { off: -3.95, r: 1.25 },
    ],
    twoWheeler: false,
    lean: 0.045,
    seat: { x: -0.72, y: 1.2, z: 4.3, show: false, scale: 1 },
    eye: { x: -0.72, y: 2.25, z: 4.55 },
    cam: { dist: 14, height: 5.2, look: 2.4 },
    rent: 1499,
    horn: { hz: 230, kind: 'air' },
    engine: [30, 80],
  }),
}

export const DRIVE_KINDS = Object.keys(SPECS) as DriveKind[]

const dense: Partial<Record<DriveKind, { off: number; r: number }[]>> = {}
/**
 * Tighter collision circles for a parked vehicle (people shouldn't squeeze between a car's two circles):
 * radius = half the width, spaced at most one radius apart along the length.
 */
export function bodyCircles(kind: DriveKind) {
  let c = dense[kind]
  if (!c) {
    const s = SPECS[kind]
    const r = s.width / 2
    const span = Math.max(0, s.length / 2 - r)
    const n = Math.max(1, Math.ceil((span * 2) / r) + 1)
    c = []
    for (let i = 0; i < n; i++) c.push({ off: n === 1 ? 0 : -span + (2 * span * i) / (n - 1), r })
    dense[kind] = c
  }
  return c
}

/** Rupees, Indian digit grouping (for toasts; HTML only, never 3D text). */
export function rupees(n: number) {
  return '₹' + n.toLocaleString('en-IN')
}

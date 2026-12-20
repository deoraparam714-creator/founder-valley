/**
 * The drivable fleet: every rental spot in the plan (GoKey Rentals, Highway Truck Rentals) plus the founder's own
 * ride for their lifestyle tier, parked in front of home on 80 Feet Road. Each one is an interactable
 * ("Rent & ride · Scooter · GoKey Rentals"); acting on it gets you in.
 *
 *   FLEET / fleetById(id)       the registry (live position in `body`)
 *   enterVehicle(id)            get in (from anywhere: the founder is moved to the seat)
 *   requestExit()               E / "Get out": brakes to a stop, then steps out beside the vehicle
 *   exitVehicle()               step out right now (parks where it stands)
 *   currentVehicle()            the Drivable you are in, or null
 *   useDrive                    React-side state (what you drive, your own ride's kind)
 *
 * Renting is pure flavour: a toast, no money changes hands, every vehicle is rented or your own. When you get
 * out, the vehicle stays parked exactly where you left it, and you can get back in. Each new day GoKey quietly
 * collects its vehicles and your own ride is back outside home.
 */
import { create } from 'zustand'
import { TIERS } from '../../game/life'
import { useGame } from '../../game/store'
import { blocked, MASK, setGroup, type Shape } from '../city/collide'
import { onRoad, RENTALS, type DriveKind } from '../city/plan'
import { setExitHandler, setInteractables, type Interactable } from '../interact'
import { player } from '../playerState'
import type { VehicleBody } from './physics'
import { bodyCircles, rupees, SPECS } from './specs'
import { collideTraffic, trafficObstacles } from './traffic'

export type Owner = 'rental' | 'own'

export interface PlateLook {
  text: string
  /** private: black on white. rental: yellow on black (self-drive). commercial: black on yellow. */
  style: 'private' | 'rental' | 'commercial'
}

export interface Drivable {
  /** 'own', or the rental spot id (`${standId}:${i}`) */
  id: string
  kind: DriveKind
  owner: Owner
  /** "GoKey Rentals", "Highway Truck Rentals" ('' for your own ride) */
  brand: string
  /** rental stand id (null for your own ride) */
  stand: string | null
  /** where it lives (it is back here every morning) */
  home: { x: number; z: number; heading: number }
  /** body colour (hex) for the shared look; your own ride has its own paint */
  paint: string
  plate: PlateLook
  /** live state: where it is parked, or where you are driving it */
  body: VehicleBody
  /** rented already today (the second time it's just "Ride") */
  rented: boolean
  /** false: not in the world (your own ride while you only have a bus pass) */
  active: boolean
  item: Interactable
}

/* ------------------------------------------------------------------ the registry */

const GOKEY_PAINT: Partial<Record<DriveKind, string>> = {
  scooter: '#ff8a2b',
  bike: '#e8701c',
  hatch: '#ff8a2b',
  suv: '#ecebe6',
  luxury: '#17191d',
}
const TRUCK_PAINT = ['#1d3f8a', '#e2711d', '#b3261e']

const twoWheeler = (k: DriveKind) => SPECS[k].twoWheeler

function body(kind: DriveKind, x: number, z: number, heading: number): VehicleBody {
  // parked two-wheelers rest on their side stand, leaning a little to the left
  return { kind, x, z, heading, vx: 0, vz: 0, speed: 0, steer: 0, lean: twoWheeler(kind) ? 0.12 : 0, pitch: 0, rpm: 0 }
}

function makeItem(d: Omit<Drivable, 'item'>): Drivable {
  const full = d as Drivable
  full.item = {
    id: `vehicle:${d.id}`,
    kind: 'vehicle',
    x: d.body.x,
    z: d.body.z,
    r: SPECS[d.kind].width / 2 + 1.15,
    label: '',
    verb: '',
    act: () => enterVehicle(d.id),
    enabled: () => full.active && current !== full,
  }
  relabel(full)
  return full
}

/** Your own ride (kind follows your lifestyle tier; inactive on a bus pass). */
export const OWN_HOME = { x: -27, z: 2.5, heading: Math.PI / 2 }

const OWN_PLATES: Partial<Record<DriveKind, string>> = {
  scooter: 'KA 05 HX 3172',
  bike: 'KA 03 MR 8841',
  suv: 'KA 51 N 4420',
  luxury: 'KA 01 MZ 0001',
}

export const FLEET: Drivable[] = []
let rentalNo = 0
let truckNo = 0
for (const st of RENTALS) {
  const brand = st.name.split(' · ')[0]
  const trucks = brand.startsWith('Highway')
  for (const sp of st.spots) {
    const commercial = sp.kind === 'auto' || sp.kind === 'truck' || sp.kind === 'bus'
    const paint = sp.kind === 'truck' ? TRUCK_PAINT[truckNo++ % TRUCK_PAINT.length] : (GOKEY_PAINT[sp.kind] ?? '#d9d9d4')
    const n = rentalNo++
    FLEET.push(
      makeItem({
        id: sp.id,
        kind: sp.kind,
        owner: 'rental',
        brand,
        stand: st.id,
        home: { x: sp.x, z: sp.z, heading: sp.heading },
        paint,
        plate: {
          text: trucks ? `KA 02 HT ${7301 + n * 53}` : `KA 01 GK ${4107 + n * 37}`,
          style: commercial ? 'commercial' : 'rental',
        },
        body: body(sp.kind, sp.x, sp.z, sp.heading),
        rented: false,
        active: true,
      }),
    )
  }
}

export const OWN: Drivable = makeItem({
  id: 'own',
  kind: 'scooter',
  owner: 'own',
  brand: '',
  stand: null,
  home: { ...OWN_HOME },
  paint: '#8c5450',
  plate: { text: OWN_PLATES.scooter!, style: 'private' },
  body: body('scooter', OWN_HOME.x, OWN_HOME.z, OWN_HOME.heading),
  rented: false,
  active: false,
})
FLEET.push(OWN)

const BY_ID = new Map(FLEET.map((d) => [d.id, d]))
export function fleetById(id: string) {
  return BY_ID.get(id) ?? null
}

/* ------------------------------------------------------------------ React-side state */

export interface DriveUI {
  /** fleet id of the vehicle you are in (null on foot) */
  current: string | null
  kind: DriveKind | null
  owner: Owner | null
  /** "Scooter", "Your compact SUV" */
  name: string
  /** "GoKey Rentals" ('' for your own) */
  brand: string
  /** braking to a stop before stepping out */
  exiting: boolean
  /** your own ride's kind (null on a bus pass) */
  ownKind: DriveKind | null
  /** bumps whenever something is parked somewhere new (enter, exit, a new day) */
  version: number
}

export const useDrive = create<DriveUI>(() => ({
  current: null,
  kind: null,
  owner: null,
  name: '',
  brand: '',
  exiting: false,
  ownKind: null,
  version: 0,
}))

/* ------------------------------------------------------------------ labels */

function ownLabel(kind: DriveKind) {
  const t = TIERS.find((x) => x.ride === kind)
  const s = t ? t.rideLabel : SPECS[kind].name
  return 'Your ' + s.charAt(0).toLowerCase() + s.slice(1)
}

/** Name for the HUD. */
export function displayName(d: Drivable) {
  return d.owner === 'own' ? ownLabel(d.kind) : SPECS[d.kind].name
}

function relabel(d: Drivable) {
  const two = twoWheeler(d.kind)
  if (d.owner === 'own') {
    d.item.label = ownLabel(d.kind)
    d.item.verb = two ? 'Ride' : 'Drive'
  } else {
    d.item.label = `${SPECS[d.kind].name} · ${d.brand}`
    d.item.verb = d.rented ? (two ? 'Ride' : 'Drive') : two ? 'Rent & ride' : 'Rent & drive'
  }
  d.item.r = SPECS[d.kind].width / 2 + 1.15
}

setInteractables(
  'vehicles',
  FLEET.map((d) => d.item),
)

/* ------------------------------------------------------------------ parked solids */

/** Colliders for everything parked (people and vehicles bump into them) + obstacles for traffic on roads. */
function rebuildParked() {
  const shapes: Shape[] = []
  trafficObstacles.length = 0
  for (const d of FLEET) {
    if (!d.active || d === current) continue
    const b = d.body
    const fx = Math.sin(b.heading)
    const fz = Math.cos(b.heading)
    const road = onRoad(b.x, b.z, 0.5)
    for (const c of bodyCircles(d.kind)) {
      const x = b.x + fx * c.off
      const z = b.z + fz * c.off
      shapes.push({ t: 'circle', x, z, r: c.r, mask: MASK.both })
      if (road) trafficObstacles.push({ x, z, r: c.r })
    }
  }
  setGroup('drive:parked', shapes)
  useDrive.setState((s) => ({ version: s.version + 1 }))
}

/* ------------------------------------------------------------------ getting in and out */

let current: Drivable | null = null
/** player.teleportedAt when we got in: a later teleport leaves the vehicle parked */
let seenTeleport = 0

export function currentVehicle() {
  return current
}

function toast(text: string) {
  useGame.getState().showToast(text)
}

const OWN_LINES: Partial<Record<DriveKind, string>> = {
  scooter: 'Your second-hand scooter starts on the second kick. Helmet on.',
  bike: 'Your cruiser thumps awake. Helmet on, sunglasses optional.',
  suv: 'Your compact SUV. Seatbelt on, mirrors set.',
  luxury: 'The German sedan purrs. Seatbelt on.',
}

function rentToast(d: Drivable) {
  const sp = SPECS[d.kind]
  const price = `${rupees(sp.rent)} an hour, billed to your imaginary wallet.`
  if (d.kind === 'bus') return `Rented a whole city bus from ${d.brand}: ${price} No passengers today.`
  if (d.kind === 'truck') return `Rented via ${d.brand}: ${price} It's heavy and wide, go easy.`
  const brand = d.brand.replace(/ Rentals$/, '')
  return `Rented via ${brand}: ${price}${sp.twoWheeler ? ' Helmet on.' : ''}`
}

/** Get into a fleet vehicle (from anywhere: the founder is moved to it). Returns false if it can't be used. */
export function enterVehicle(id: string): boolean {
  const d = BY_ID.get(id)
  const g = useGame.getState()
  if (!d || !d.active || current || g.phase !== 'street' || g.place || player.entering) return false
  current = d
  seenTeleport = player.teleportedAt
  const b = d.body
  b.vx = b.vz = b.speed = 0
  b.steer = 0
  player.auto = null
  player.ride = null
  player.doorCooldown = null
  player.vel.set(0, 0, 0)
  player.pos.set(b.x, 0, b.z)
  player.heading = b.heading
  player.vehicle = { id: d.id, kind: d.kind }
  if (d.owner === 'rental' && !d.rented) {
    d.rented = true
    toast(rentToast(d))
    relabel(d)
  } else if (d.owner === 'own' && !d.rented) {
    d.rented = true
    const line = OWN_LINES[d.kind]
    if (line) toast(line)
  }
  rebuildParked()
  useDrive.setState({
    current: d.id,
    kind: d.kind,
    owner: d.owner,
    name: displayName(d),
    brand: d.brand,
    exiting: false,
  })
  return true
}

const _p = { x: 0, z: 0 }

function freeForPerson(x: number, z: number) {
  if (blocked(x, z, 0.36, MASK.walk)) return false
  _p.x = x
  _p.z = z
  return !collideTraffic(_p, 0.4, 0)
}

/** Where the founder steps out: the driver's side first, then the other side, behind, ahead, further out. */
function exitSpot(d: Drivable, out: { x: number; z: number }) {
  const sp = SPECS[d.kind]
  const b = d.body
  const fx = Math.sin(b.heading)
  const fz = Math.cos(b.heading)
  // right-hand side of the vehicle: (-cos h, sin h). Cars are right-hand drive; riders hop off to the left.
  const rx = -Math.cos(b.heading)
  const rz = Math.sin(b.heading)
  const first = sp.twoWheeler || d.kind === 'auto' ? -1 : 1
  const side = sp.width / 2 + 0.55
  const end = sp.length / 2 + 0.55
  for (const k of [1, 1.8, 2.8]) {
    for (const s of [first, -first]) {
      for (const along of [sp.twoWheeler ? 0 : sp.seat.z, 0, sp.length * 0.3, -sp.length * 0.3]) {
        const x = b.x + rx * s * side * k + fx * along
        const z = b.z + rz * s * side * k + fz * along
        if (freeForPerson(x, z)) {
          out.x = x
          out.z = z
          return true
        }
      }
    }
    for (const s of [-1, 1]) {
      const x = b.x + fx * s * end * k
      const z = b.z + fz * s * end * k
      if (freeForPerson(x, z)) {
        out.x = x
        out.z = z
        return true
      }
    }
  }
  // last resort: a ring search
  for (let rad = 2; rad <= 10; rad += 1) {
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2
      const x = b.x + Math.sin(ang) * (rad + sp.length / 2)
      const z = b.z + Math.cos(ang) * (rad + sp.length / 2)
      if (freeForPerson(x, z)) {
        out.x = x
        out.z = z
        return true
      }
    }
  }
  return false
}

const _spot = { x: 0, z: 0 }

/**
 * Step out now: the vehicle stays parked where it is, the founder stands beside it.
 * `keepPlayer`: the player has already been moved (a teleport): just leave the vehicle behind.
 */
export function exitVehicle(keepPlayer = false) {
  const d = current
  if (!d) return false
  const b = d.body
  b.vx = b.vz = b.speed = 0
  b.steer = 0
  b.rpm = 0
  b.pitch = 0
  if (twoWheeler(d.kind)) b.lean = 0.12
  else b.lean = 0
  if (!keepPlayer) {
    if (!exitSpot(d, _spot)) {
      _spot.x = b.x + Math.sin(b.heading) * (SPECS[d.kind].length / 2 + 0.8)
      _spot.z = b.z + Math.cos(b.heading) * (SPECS[d.kind].length / 2 + 0.8)
    }
    player.pos.set(_spot.x, 0, _spot.z)
    player.heading = b.heading
    player.vel.set(0, 0, 0)
  }
  player.vehicle = null
  current = null
  rebuildParked()
  useDrive.setState({ current: null, kind: null, owner: null, name: '', brand: '', exiting: false })
  return true
}

/** E / F / "Get out": brake to a stop first if moving, then step out (Player finishes it via the exiting flag). */
export function requestExit() {
  if (!current) return
  if (Math.abs(current.body.speed) < 1.2) exitVehicle()
  else useDrive.setState({ exiting: true })
}
setExitHandler(requestExit)

/* ------------------------------------------------------------------ resets */

function park(d: Drivable, x: number, z: number, heading: number) {
  const b = d.body
  b.x = x
  b.z = z
  b.heading = heading
  b.vx = b.vz = b.speed = b.steer = b.pitch = b.rpm = 0
  b.lean = twoWheeler(d.kind) ? 0.12 : 0
}

function setOwnKind(kind: DriveKind | null) {
  const d = OWN
  if (current === d) return
  d.active = !!kind
  if (kind) {
    d.kind = kind
    d.body.kind = kind
    d.plate.text = OWN_PLATES[kind] ?? 'KA 05 FV 2026'
  }
  park(d, OWN_HOME.x, OWN_HOME.z, OWN_HOME.heading)
  relabel(d)
  useDrive.setState({ ownKind: kind })
}

function ownKindForTier(tier: number): DriveKind | null {
  const r = TIERS[tier]?.ride
  return r && r !== 'bus' ? r : null
}

let lastDay = -1
let lastTier = -1

/** A fresh day (or a new run): rentals back at their stands, your ride back outside home. */
export function resetFleet() {
  if (current) exitVehicle(true)
  for (const d of FLEET) {
    if (d.owner === 'own') continue
    park(d, d.home.x, d.home.z, d.home.heading)
    d.rented = false
    relabel(d)
  }
  const g = useGame.getState()
  lastDay = g.life.day
  lastTier = g.life.tier
  OWN.rented = false
  setOwnKind(ownKindForTier(g.life.tier))
  rebuildParked()
}

/**
 * Once per frame (Player calls it): teleports and resets leave the vehicle parked, a new day resets the fleet,
 * and every parked vehicle's prompt point slides along its length toward the founder.
 */
export function tickFleet() {
  const g = useGame.getState()
  if (current && (player.teleportedAt !== seenTeleport || !player.vehicle)) {
    // fast travel / a reset moved the founder: the vehicle stays where it was
    exitVehicle(true)
  }
  if (!current && (g.life.day !== lastDay || g.life.tier !== lastTier)) resetFleet()
  const px = player.pos.x
  const pz = player.pos.z
  for (const d of FLEET) {
    if (!d.active || d === current) continue
    const b = d.body
    const sp = SPECS[d.kind]
    const fx = Math.sin(b.heading)
    const fz = Math.cos(b.heading)
    const half = Math.max(0, sp.length / 2 - sp.width / 2)
    let t = (px - b.x) * fx + (pz - b.z) * fz
    if (t > half) t = half
    else if (t < -half) t = -half
    d.item.x = b.x + fx * t
    d.item.z = b.z + fz * t
  }
}

/** Keep the founder's position in step with the vehicle you drive (Player calls it after the physics step). */
export function syncPlayerToVehicle() {
  const d = current
  if (!d) return
  const b = d.body
  player.pos.set(b.x, 0, b.z)
  player.heading = b.heading
  player.vel.set(b.vx, 0, b.vz)
  if (player.vehicle && player.vehicle.kind !== d.kind) player.vehicle = { id: d.id, kind: d.kind }
}

rebuildParked()

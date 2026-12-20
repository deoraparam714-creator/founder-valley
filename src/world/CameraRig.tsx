/**
 * The street camera.
 *  - walking, third person: the classic follow camera (on the original street: looking north at the shop
 *    fronts), but it works anywhere in the city: it looks along `camState.yaw` and pulls in when a building
 *    would block the view. Desktop: drag with the mouse to swing it round.
 *  - walking, first person: eye height, mouse-drag look (unchanged).
 *  - driving: a chase camera behind the vehicle (looks ahead with speed, wider lens at speed, a small shake
 *    when you scrape something), or the cockpit / rider's-eye view in first person.
 *  - title, venue doors, ending: unchanged set pieces.
 * It snaps (no easing) after a teleport.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../game/store'
import { LOTS, onRoad, PLACE_GEO, STREET_BLOCK, WORLD_BOUNDS } from './city/plan'
import { currentVehicle } from './drive/fleet'
import { SPECS } from './drive/specs'
import { EYE_HEIGHT } from './FounderModel'
import { DOORS, HOME_DOOR } from './layout'
import { player } from './playerState'
import { camState, look as fpLook, usePOV } from './pov'

const tmpPos = new THREE.Vector3()
const tmpLook = new THREE.Vector3()

const ALL_DOORS = [...DOORS, { venue: 'home' as const, ...HOME_DOOR }]

/* ------------------------------------------------------------------ building heights, for occlusion */

const CELL = 2
const GX0 = WORLD_BOUNDS.x0 - 12
const GZ0 = WORLD_BOUNDS.z0 - 12
const GW = Math.ceil((WORLD_BOUNDS.x1 - WORLD_BOUNDS.x0 + 24) / CELL)
const GH = Math.ceil((WORLD_BOUNDS.z1 - WORLD_BOUNDS.z0 + 24) / CELL)
const HEIGHTS = new Float32Array(GW * GH)

function fillRect(x0: number, z0: number, x1: number, z1: number, h: number) {
  const i0 = Math.max(0, Math.ceil((x0 - GX0) / CELL - 0.5))
  const i1 = Math.min(GW - 1, Math.floor((x1 - GX0) / CELL - 0.5))
  const j0 = Math.max(0, Math.ceil((z0 - GZ0) / CELL - 0.5))
  const j1 = Math.min(GH - 1, Math.floor((z1 - GZ0) / CELL - 0.5))
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const at = j * GW + i
      if (HEIGHTS[at] < h) HEIGHTS[at] = h
    }
}
for (const l of LOTS) fillRect(l.x0, l.z0, l.x1, l.z1, l.h)
for (const p of PLACE_GEO) if (p.lot && p.solid) fillRect(p.lot.x0, p.lot.z0, p.lot.x1, p.lot.z1, 9)
// the original street's shop fronts and towers, behind the building line
fillRect(STREET_BLOCK.x0, STREET_BLOCK.z0, STREET_BLOCK.x1, STREET_BLOCK.z1, 8)

function heightAt(x: number, z: number) {
  const i = Math.floor((x - GX0) / CELL)
  const j = Math.floor((z - GZ0) / CELL)
  if (i < 0 || j < 0 || i >= GW || j >= GH) return 0
  return HEIGHTS[j * GW + i]
}

/** How much of the way from the subject (sx, sy, sz) to the camera (cx, cy, cz) is clear of buildings (0..1). */
function clearFraction(sx: number, sy: number, sz: number, cx: number, cy: number, cz: number) {
  const dx = cx - sx
  const dy = cy - sy
  const dz = cz - sz
  const len = Math.hypot(dx, dz)
  if (len < 0.5) return 1
  const steps = Math.ceil(len / 0.8)
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    if (heightAt(sx + dx * t, sz + dz * t) > sy + dy * t - 0.3) return Math.max(0.12, t - 0.9 / len)
  }
  return 1
}

/* ------------------------------------------------------------------ mouse drag (desktop) */

const drag = { on: false }

/** First person: look around (on foot it turns you; in a vehicle it's a glance that springs back).
 *  Third person: swing the camera round (on foot it stays; in a vehicle it springs back behind you). */
function useMouseLook(el: HTMLElement) {
  useEffect(() => {
    let last: null | { x: number; y: number } = null
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      last = { x: e.clientX, y: e.clientY }
      drag.on = true
    }
    const move = (e: PointerEvent) => {
      if (!last) return
      const dx = e.clientX - last.x
      const dy = e.clientY - last.y
      last = { x: e.clientX, y: e.clientY }
      const fp = usePOV.getState().pov === 'first'
      const driving = !!currentVehicle()
      if (fp) {
        if (driving) camState.lookYaw = THREE.MathUtils.clamp(camState.lookYaw - dx * 0.0055, -1.8, 1.8)
        else player.heading -= dx * 0.0055
        fpLook.pitch = THREE.MathUtils.clamp(fpLook.pitch - dy * 0.004, -0.9, 0.7)
      } else if (driving) camState.lookYaw = THREE.MathUtils.clamp(camState.lookYaw - dx * 0.005, -2.6, 2.6)
      else camState.yaw -= dx * 0.005
    }
    const up = () => {
      last = null
      drag.on = false
    }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [el])
}

function angleLerp(a: number, b: number, t: number) {
  let d = b - a
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

/** Eased third-person follow camera (or first person), chase / cockpit cameras, and the set pieces. */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const dom = useThree((s) => s.gl.domElement)
  const bob = useRef(0)
  useMouseLook(dom)
  const look = useRef(new THREE.Vector3(0, 2, -5))
  const lookAhead = useRef(0)
  const lift = useRef(0)
  const ideal = useRef(new THREE.Vector3(0, 8, 24))
  const occl = useRef(1)
  const camOff = useRef(new THREE.Vector3())
  const lookOff = useRef(new THREE.Vector3())
  const fovNow = useRef(50)
  const mode = useRef<'walk' | 'chase' | 'cockpit' | 'eye' | 'other'>('other')
  const seenTp = useRef(-1)
  const lastSub = useRef(new THREE.Vector2(NaN, NaN))

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20)
    const g = useGame.getState()
    if (g.phase === 'home') return // the interior drives its own camera
    const t = clock.elapsedTime
    let rate = 3.2
    // Portrait screens: widen the lens and step back so the street still reads side to side.
    const aspect = size.width / Math.max(1, size.height)
    const narrow = THREE.MathUtils.clamp(1 - aspect, 0, 0.6) // 0 on landscape, ~0.55 on a phone
    const street = g.phase === 'street' && !player.entering
    const firstPerson = usePOV.getState().pov === 'first' && street
    const veh = street ? currentVehicle() : null
    const spec = veh ? SPECS[veh.kind] : null
    const speedR = veh && spec ? Math.min(1, Math.abs(veh.body.speed) / spec.top) : 0
    const fovT = veh
      ? firstPerson
        ? 70 + narrow * 20 + speedR * 8
        : 55 + narrow * 28 + speedR * 12
      : firstPerson
        ? 68 + narrow * 22
        : 50 + narrow * 34
    fovNow.current += (fovT - fovNow.current) * (1 - Math.exp(-4 * dt))
    if (Math.abs(fovNow.current - fovT) < 0.02) fovNow.current = fovT
    if (Math.abs(camera.fov - fovNow.current) > 0.01) {
      camera.fov = fovNow.current
      camera.updateProjectionMatrix()
    }
    const back = 1 + narrow * 0.9

    // a teleport (or getting into a vehicle across town): snap instead of easing
    const subX = veh ? veh.body.x : player.pos.x
    const subZ = veh ? veh.body.z : player.pos.z
    // (only between street views: the swoop in from the title or out of a door still eases)
    const jumped =
      mode.current !== 'other' &&
      (player.teleportedAt !== seenTp.current || !(Math.hypot(subX - lastSub.current.x, subZ - lastSub.current.y) < 25))
    seenTp.current = player.teleportedAt
    lastSub.current.set(subX, subZ)

    // collision shake
    camState.shake *= Math.exp(-5 * dt)
    const sh = camState.shake * 0.16
    const shx = sh * (Math.sin(t * 53) + Math.sin(t * 31.7) * 0.6)
    const shy = sh * (Math.sin(t * 47.3) * 0.7 + Math.sin(t * 23.1) * 0.4)
    // a glance (driving) springs back when the mouse lets go
    if (!drag.on || !veh) camState.lookYaw *= Math.exp(-(veh ? 2.5 : 8) * dt)

    if (g.phase === 'title') {
      mode.current = 'other'
      const a = Math.sin(t * 0.06) * 0.75
      tmpPos.set(Math.sin(a) * 30 * back, 7.5 + Math.sin(t * 0.11) * 1.2, -4 + Math.cos(a) * 26 * back)
      tmpLook.set(Math.sin(a) * 6, 5, -8)
      rate = 1.2
    } else if (g.phase === 'venue' || g.phase === 'vc' || player.entering) {
      mode.current = 'other'
      const door = ALL_DOORS.find((d) => d.venue === (player.entering?.venue ?? g.venue)) ?? DOORS[0]
      tmpPos.set(door.x + 1.2, 2.4 + narrow * 2, door.z + 6.2 * back)
      tmpLook.set(door.x, 2.4, door.z - 3)
      rate = 2.2
    } else if (g.phase === 'ending' || g.phase === 'debrief') {
      mode.current = 'other'
      tmpPos.set(player.pos.x - 4, 12 + Math.sin(t * 0.1), player.pos.z + 22)
      tmpLook.set(player.pos.x, 9, -40)
      rate = 0.6
    } else if (veh && spec && firstPerson) {
      // ---- cockpit / rider's eye: rigidly in the vehicle
      mode.current = 'cockpit'
      const b = veh.body
      const h = b.heading
      const c = Math.cos(h)
      const s = Math.sin(h)
      const e = spec.eye
      // two-wheelers lean the rider's head into the turn
      const leanX = spec.twoWheeler ? -Math.sin(b.lean) * (e.y - 0.3) : 0
      const ex = e.x + leanX
      const ey = spec.twoWheeler ? 0.3 + (e.y - 0.3) * Math.cos(b.lean) : e.y
      tmpPos.set(b.x + ex * c + e.z * s, ey, b.z - ex * s + e.z * c)
      const yaw = h + camState.lookYaw
      const p = fpLook.pitch - 0.04
      tmpLook.set(tmpPos.x + Math.sin(yaw) * Math.cos(p) * 10, ey + Math.sin(p) * 10, tmpPos.z + Math.cos(yaw) * Math.cos(p) * 10)
      camera.position.set(tmpPos.x + shx * 0.3, tmpPos.y + shy * 0.3, tmpPos.z)
      look.current.copy(tmpLook)
      camera.lookAt(look.current)
      if (spec.twoWheeler) camera.rotateZ(b.lean * 0.6)
      camState.yaw = h
      return
    } else if (veh && spec) {
      // ---- chase camera, relative to the vehicle so speed never makes it lag
      const b = veh.body
      if (mode.current !== 'chase' || jumped) {
        if (jumped) camState.yaw = b.heading
        camOff.current.set(camera.position.x - b.x, camera.position.y, camera.position.z - b.z)
        lookOff.current.set(look.current.x - b.x, look.current.y, look.current.z - b.z)
      }
      mode.current = 'chase'
      // swing in behind the vehicle (quicker at speed); reversing doesn't flip it round
      if (b.speed > -0.8) camState.yaw = angleLerp(camState.yaw, b.heading, 1 - Math.exp(-(1.6 + 3.2 * speedR) * dt))
      const yaw = camState.yaw + camState.lookYaw
      const dist = spec.cam.dist * (1 + 0.16 * speedR) * (1 + narrow * 0.5)
      const height = spec.cam.height + narrow * 1.8 + speedR * 0.25
      const ahead = 1.2 + Math.max(0, b.speed) * 0.32
      const ox = -Math.sin(yaw) * dist
      const oz = -Math.cos(yaw) * dist
      const lx = Math.sin(b.heading) * ahead
      const lz = Math.cos(b.heading) * ahead
      const k = jumped ? 1 : 1 - Math.exp(-7 * dt)
      camOff.current.x += (ox - camOff.current.x) * k
      camOff.current.y += (height - camOff.current.y) * k
      camOff.current.z += (oz - camOff.current.z) * k
      const kl = jumped ? 1 : 1 - Math.exp(-9 * dt)
      lookOff.current.x += (lx - lookOff.current.x) * kl
      lookOff.current.y += (spec.cam.look - lookOff.current.y) * kl
      lookOff.current.z += (lz - lookOff.current.z) * kl
      // pull in if a building is in the way
      const sy = spec.cam.look
      const f = clearFraction(b.x, sy, b.z, b.x + camOff.current.x, camOff.current.y, b.z + camOff.current.z)
      occl.current = jumped || f < occl.current ? f : occl.current + (f - occl.current) * (1 - Math.exp(-2 * dt))
      const o = occl.current
      camera.position.set(
        b.x + camOff.current.x * o + shx,
        sy + (camOff.current.y - sy) * o + (1 - o) * 1.2 + shy,
        b.z + camOff.current.z * o,
      )
      look.current.set(b.x + lookOff.current.x, lookOff.current.y, b.z + lookOff.current.z)
      camera.lookAt(look.current)
      return
    } else if (firstPerson) {
      // ---- on foot, first person: eye height, a little head bob when walking
      mode.current = 'eye'
      const sp = Math.hypot(player.vel.x, player.vel.z)
      bob.current += dt * (4 + sp * 1.45)
      const eye = EYE_HEIGHT + Math.abs(Math.sin(bob.current)) * 0.05 * Math.min(1, sp / 5)
      const h = player.heading
      const p = fpLook.pitch
      tmpPos.set(player.pos.x + Math.sin(h) * 0.18, eye, player.pos.z + Math.cos(h) * 0.18)
      tmpLook.set(tmpPos.x + Math.sin(h) * Math.cos(p) * 10, eye + Math.sin(p) * 10, tmpPos.z + Math.cos(h) * Math.cos(p) * 10)
      if (jumped) {
        camera.position.copy(tmpPos)
        look.current.copy(tmpLook)
      } else {
        camera.position.lerp(tmpPos, 1 - Math.exp(-25 * dt))
        look.current.lerp(tmpLook, 1 - Math.exp(-18 * dt))
      }
      camera.lookAt(look.current)
      camState.yaw = h
      return
    } else {
      // ---- on foot, third person: the classic follow camera, along camState.yaw
      const fresh = mode.current !== 'walk'
      mode.current = 'walk'
      const yaw = camState.yaw
      const fX = Math.sin(yaw)
      const fZ = Math.cos(yaw)
      const rX = -fZ
      const rZ = fX
      const lateral = player.vel.x * rX + player.vel.z * rZ
      lookAhead.current = THREE.MathUtils.lerp(lookAhead.current, lateral * 0.32, 1 - Math.exp(-2 * dt))
      // on the road, lift the camera so passing buses don't block the view
      lift.current += ((onRoad(player.pos.x, player.pos.z) ? 1.7 : 0) - lift.current) * (1 - Math.exp(-1.5 * dt))
      const la = lookAhead.current
      tmpPos.set(
        player.pos.x - fX * 12.5 * back + rX * la * 0.6,
        5.2 + narrow * 5 + lift.current,
        player.pos.z - fZ * 12.5 * back + rZ * la * 0.6,
      )
      tmpLook.set(player.pos.x + fX * 4 + rX * la, 2.7 + narrow * 1.5, player.pos.z + fZ * 4 + rZ * la)
      if (fresh) ideal.current.copy(camera.position)
      if (jumped) {
        ideal.current.copy(tmpPos)
        look.current.copy(tmpLook)
      } else {
        ideal.current.lerp(tmpPos, 1 - Math.exp(-rate * dt))
        look.current.lerp(tmpLook, 1 - Math.exp(-rate * dt))
      }
      const sy = 1.6
      const f = clearFraction(player.pos.x, sy, player.pos.z, ideal.current.x, ideal.current.y, ideal.current.z)
      occl.current = jumped || f < occl.current ? f : occl.current + (f - occl.current) * (1 - Math.exp(-2 * dt))
      const o = occl.current
      camera.position.set(
        player.pos.x + (ideal.current.x - player.pos.x) * o,
        sy + (ideal.current.y - sy) * o + (1 - o) * 1.5,
        player.pos.z + (ideal.current.z - player.pos.z) * o,
      )
      camera.lookAt(look.current)
      return
    }
    const k = jumped ? 1 : 1 - Math.exp(-rate * dt)
    camera.position.lerp(tmpPos, k)
    look.current.lerp(tmpLook, k)
    camera.lookAt(look.current)
  })
  return null
}

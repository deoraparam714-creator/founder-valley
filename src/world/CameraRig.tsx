import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../game/store'
import { EYE_HEIGHT } from './FounderModel'
import { DOORS, HOME_DOOR } from './layout'
import { player } from './playerState'
import { look as fpLook, usePOV } from './pov'
import { SEAT } from './Vehicles'
import { TIERS } from '../game/life'

const tmpPos = new THREE.Vector3()
const tmpLook = new THREE.Vector3()

const ALL_DOORS = [...DOORS, { venue: 'home' as const, ...HOME_DOOR }]

/** Desktop: drag with the mouse to look around in first person. */
function useMouseLook(el: HTMLElement) {
  useEffect(() => {
    let drag: null | { x: number; y: number } = null
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || usePOV.getState().pov !== 'first') return
      drag = { x: e.clientX, y: e.clientY }
    }
    const move = (e: PointerEvent) => {
      if (!drag) return
      player.heading -= (e.clientX - drag.x) * 0.0055
      fpLook.pitch = THREE.MathUtils.clamp(fpLook.pitch - (e.clientY - drag.y) * 0.004, -0.9, 0.7)
      drag = { x: e.clientX, y: e.clientY }
    }
    const up = () => (drag = null)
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

/** Eased third-person follow camera (or first person) with title, venue and ending modes. */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const dom = useThree((s) => s.gl.domElement)
  const bob = useRef(0)
  useMouseLook(dom)
  const look = useRef(new THREE.Vector3(0, 2, -5))
  const lookAhead = useRef(0)

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20)
    const g = useGame.getState()
    if (g.phase === 'home') return // the interior drives its own camera
    const t = clock.elapsedTime
    let rate = 3.2
    // Portrait screens: widen the lens and step back so the street still reads side to side.
    const aspect = size.width / Math.max(1, size.height)
    const narrow = THREE.MathUtils.clamp(1 - aspect, 0, 0.6) // 0 on landscape, ~0.55 on a phone
    const firstPerson = usePOV.getState().pov === 'first' && g.phase === 'street' && !player.entering
    const fov = firstPerson ? 68 + narrow * 22 : 50 + narrow * 34
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const back = 1 + narrow * 0.9

    if (g.phase === 'title') {
      const a = Math.sin(t * 0.06) * 0.75
      tmpPos.set(Math.sin(a) * 30 * back, 7.5 + Math.sin(t * 0.11) * 1.2, -4 + Math.cos(a) * 26 * back)
      tmpLook.set(Math.sin(a) * 6, 5, -8)
      rate = 1.2
    } else if (g.phase === 'venue' || g.phase === 'vc' || player.entering) {
      const door = ALL_DOORS.find((d) => d.venue === (player.entering?.venue ?? g.venue)) ?? DOORS[0]
      tmpPos.set(door.x + 1.2, 2.4 + narrow * 2, door.z + 6.2 * back)
      tmpLook.set(door.x, 2.4, door.z - 3)
      rate = 2.2
    } else if (g.phase === 'ending' || g.phase === 'debrief') {
      tmpPos.set(player.pos.x - 4, 12 + Math.sin(t * 0.1), player.pos.z + 22)
      tmpLook.set(player.pos.x, 9, -40)
      rate = 0.6
    } else if (firstPerson) {
      // eye height (seat height when riding), a little head bob when walking
      const sp = Math.hypot(player.vel.x, player.vel.z)
      const kind = TIERS[g.life.tier]?.ride
      const seated = player.ride?.phase === 'drive' && kind && kind !== 'bus'
      bob.current += dt * (4 + sp * 1.45)
      const eye = seated ? SEAT[kind].y + EYE_HEIGHT * 0.5 : EYE_HEIGHT + Math.abs(Math.sin(bob.current)) * 0.05 * Math.min(1, sp / 5)
      const h = player.heading
      const p = fpLook.pitch
      tmpPos.set(player.pos.x + Math.sin(h) * 0.18, eye, player.pos.z + Math.cos(h) * 0.18)
      tmpLook.set(tmpPos.x + Math.sin(h) * Math.cos(p) * 10, eye + Math.sin(p) * 10, tmpPos.z + Math.cos(h) * Math.cos(p) * 10)
      camera.position.lerp(tmpPos, 1 - Math.exp(-25 * dt))
      look.current.lerp(tmpLook, 1 - Math.exp(-18 * dt))
      camera.lookAt(look.current)
      return
    } else {
      lookAhead.current = THREE.MathUtils.lerp(lookAhead.current, player.vel.x * 0.32, 1 - Math.exp(-2 * dt))
      // near the road, lift the camera so passing buses don't block the view
      const lift = Math.max(0, player.pos.z - 1.5) * 0.7
      tmpPos.set(player.pos.x + lookAhead.current * 0.6, 5.2 + narrow * 5 + lift, player.pos.z + 12.5 * back)
      tmpLook.set(player.pos.x + lookAhead.current, 2.7 + narrow * 1.5, player.pos.z - 4)
    }
    const k = 1 - Math.exp(-rate * dt)
    camera.position.lerp(tmpPos, k)
    look.current.lerp(tmpLook, k)
    camera.lookAt(look.current)
  })
  return null
}

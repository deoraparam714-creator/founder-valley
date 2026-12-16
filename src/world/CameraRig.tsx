import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../game/store'
import { DOORS } from './layout'
import { player } from './playerState'

const tmpPos = new THREE.Vector3()
const tmpLook = new THREE.Vector3()

/** Eased third-person follow camera with title, venue and ending modes. */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const look = useRef(new THREE.Vector3(0, 2, -5))
  const lookAhead = useRef(0)

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20)
    const g = useGame.getState()
    const t = clock.elapsedTime
    let rate = 3.2
    // Portrait screens: widen the lens and step back so the street still reads side to side.
    const aspect = size.width / Math.max(1, size.height)
    const narrow = THREE.MathUtils.clamp(1 - aspect, 0, 0.6) // 0 on landscape, ~0.55 on a phone
    const fov = 50 + narrow * 34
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
      const door = DOORS.find((d) => d.venue === (player.entering?.venue ?? g.venue)) ?? DOORS[0]
      tmpPos.set(door.x + 1.2, 2.4 + narrow * 2, door.z + 6.2 * back)
      tmpLook.set(door.x, 2.4, door.z - 3)
      rate = 2.2
    } else if (g.phase === 'ending' || g.phase === 'debrief') {
      tmpPos.set(player.pos.x - 4, 12 + Math.sin(t * 0.1), player.pos.z + 22)
      tmpLook.set(player.pos.x, 9, -40)
      rate = 0.6
    } else {
      lookAhead.current = THREE.MathUtils.lerp(lookAhead.current, player.vel.x * 0.32, 1 - Math.exp(-2 * dt))
      tmpPos.set(player.pos.x + lookAhead.current * 0.6, 5.2 + narrow * 5, player.pos.z + 12.5 * back)
      tmpLook.set(player.pos.x + lookAhead.current, 2.7 + narrow * 1.5, player.pos.z - 4)
    }
    const k = 1 - Math.exp(-rate * dt)
    camera.position.lerp(tmpPos, k)
    look.current.lerp(tmpLook, k)
    camera.lookAt(look.current)
  })
  return null
}

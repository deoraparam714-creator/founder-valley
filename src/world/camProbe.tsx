import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

/** Where the camera looks, for 2D UI outside the canvas (minimap rotation, compass). Mutable, read any time. */
export const camInfo = { yaw: 0, x: 0, z: 0 }

const dir = new THREE.Vector3()

/** Writes camInfo every frame. Mount once inside the Canvas. */
export function CameraProbe() {
  const camera = useThree((s) => s.camera)
  useFrame(() => {
    camera.getWorldDirection(dir)
    // map angle: 0 = looking north (-z), +π/2 = looking east (+x)
    if (dir.x * dir.x + dir.z * dir.z > 1e-6) camInfo.yaw = Math.atan2(dir.x, -dir.z)
    camInfo.x = camera.position.x
    camInfo.z = camera.position.z
  })
  return null
}

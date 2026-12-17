import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { Buildings } from './Buildings'
import { CameraRig } from './CameraRig'
import { PALETTE } from './layout'
import { Props } from './Props'
import { NPCs } from './NPCs'
import { Player } from './Player'
import { player } from './playerState'
import { SkyDome, Skyline } from './Sky'
import { Street } from './Street'

/** Warm low sun from the west; its shadow frustum follows the player. */
function SunLight() {
  const light = useRef<THREE.DirectionalLight>(null!)
  useFrame(() => {
    const l = light.current
    l.position.set(player.pos.x - 22, 26, player.pos.z + 16)
    l.target.position.set(player.pos.x, 0, player.pos.z - 4)
    l.target.updateMatrixWorld()
  })
  return (
    <directionalLight
      ref={light}
      color="#ffb27a"
      intensity={2.4}
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-34}
      shadow-camera-right={34}
      shadow-camera-top={30}
      shadow-camera-bottom={-22}
      shadow-camera-near={1}
      shadow-camera-far={90}
      shadow-bias={-0.0006}
      shadow-normalBias={0.03}
    />
  )
}

export function World() {
  return (
    <>
      <color attach="background" args={[PALETTE.skyHorizon]} />
      <fog attach="fog" args={[PALETTE.fog, 38, 170]} />
      <hemisphereLight args={['#ffd6b8', '#40305a', 0.85]} />
      <ambientLight color="#8a6ab0" intensity={0.25} />
      <SunLight />
      <SkyDome />
      <Skyline />
      <Street />
      <Buildings />
      <Props />
      <NPCs />
      <Player />
      <CameraRig />
    </>
  )
}

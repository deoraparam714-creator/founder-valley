import { KeyboardControls, type KeyboardControlsEntry } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Suspense, useMemo } from 'react'
import * as THREE from 'three'
import { useGame } from './game/store'
import { Debrief } from './ui/Debrief'
import { EndScreen } from './ui/EndScreen'
import { Fade } from './ui/Fade'
import { hasWebGL, NoWebGL, WebGLBoundary } from './ui/NoWebGL'
import { HUD } from './ui/HUD'
import { Title } from './ui/Title'
import { useIsTouch } from './ui/touch'
import { TouchStick } from './ui/TouchStick'
import { VCScene } from './ui/VCScene'
import { VenueModal } from './ui/VenueModal'
import { MentorNews, StreetIntro } from './ui/Mentor'
import type { Controls } from './world/Player'
import { World } from './world/World'

const WEBGL = hasWebGL()

export default function App() {
  const phase = useGame((s) => s.phase)
  const touch = useIsTouch()
  const map = useMemo<KeyboardControlsEntry<Controls>[]>(
    () => [
      { name: 'forward', keys: ['KeyW', 'ArrowUp'] },
      { name: 'back', keys: ['KeyS', 'ArrowDown'] },
      { name: 'left', keys: ['KeyA', 'ArrowLeft'] },
      { name: 'right', keys: ['KeyD', 'ArrowRight'] },
      { name: 'sprint', keys: ['ShiftLeft', 'ShiftRight'] },
    ],
    [],
  )
  const inRun = phase === 'street' || phase === 'venue' || phase === 'vc'
  if (!WEBGL) return <NoWebGL />

  return (
    <WebGLBoundary>
    <KeyboardControls map={map}>
      <div className="relative h-full w-full select-none">
        <Canvas
          shadows="percentage"
          dpr={[1, 2]}
          camera={{ fov: 50, near: 0.1, far: 1000, position: [0, 8, 24] }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
          className="!absolute inset-0"
        >
          <Suspense fallback={null}>
            <World />
          </Suspense>
        </Canvas>
        <div className="vignette pointer-events-none absolute inset-0" />
        {phase === 'street' && touch && <TouchStick />}
        {inRun && <HUD />}
        {phase === 'venue' && <VenueModal />}
        {phase === 'vc' && <VCScene />}
        {inRun && <MentorNews />}
        {phase === 'street' && <StreetIntro />}
        {phase === 'title' && <Title />}
        {phase === 'ending' && <EndScreen />}
        {phase === 'debrief' && <Debrief />}
        <Fade />
      </div>
    </KeyboardControls>
    </WebGLBoundary>
  )
}

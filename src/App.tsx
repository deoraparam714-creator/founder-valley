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
import { HomeScreen, MorningReveal } from './ui/HomeScreen'
import { dprFor, PostFX, useGraphics } from './world/graphics'
import type { Controls } from './world/Player'
import { World } from './world/World'

const WEBGL = hasWebGL()

export default function App() {
  const phase = useGame((s) => s.phase)
  const touch = useIsTouch()
  const quality = useGraphics((s) => s.quality)
  const morning = useGame((s) => s.morning)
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
          dpr={dprFor(quality)}
          camera={{ fov: 50, near: 0.1, far: 1000, position: [0, 8, 24] }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
          className="!absolute inset-0"
        >
          <Suspense fallback={null}>
            <World />
            <PostFX />
          </Suspense>
        </Canvas>
        <div className="vignette pointer-events-none absolute inset-0" />
        {phase === 'street' && touch && !morning && <TouchStick />}
        {inRun && <HUD />}
        {phase === 'venue' && <VenueModal />}
        {phase === 'vc' && <VCScene />}
        {inRun && <MentorNews />}
        {phase === 'street' && !morning && <StreetIntro />}
        {phase === 'home' && <HomeScreen />}
        {phase === 'street' && morning && <MorningReveal />}
        {phase === 'title' && <Title />}
        {phase === 'ending' && <EndScreen />}
        {phase === 'debrief' && <Debrief />}
        <Fade />
      </div>
    </KeyboardControls>
    </WebGLBoundary>
  )
}

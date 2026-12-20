import { KeyboardControls, PerformanceMonitor, type KeyboardControlsEntry } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useState } from 'react'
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
import { PlacePanel } from './ui/place/PlacePanel'
import { InteractPrompt } from './ui/InteractPrompt'
import { DriveControls } from './ui/DriveControls'
import { DriveHUD } from './ui/DriveHUD'
import { MapScreen } from './ui/map/MapScreen'
import { StoryTracker } from './ui/story/Story'
import { MentorNews, StreetIntro } from './ui/Mentor'
import { HomeScreen, MorningReveal } from './ui/HomeScreen'
import { dprFor, PostFX, useGraphics } from './world/graphics'
import type { Controls } from './world/Player'
import { World } from './world/World'
import { releaseTouchDrive } from './world/drive/input'
import { releaseStick } from './world/playerState'

/** Every key the movement map listens to. */
const MOVE_KEYS = ['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown', 'KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyH']

/**
 * Let go of every movement key and touch control. If the window loses focus while a key is held
 * (clicking a screen recorder, switching tabs), the browser never sends the key-up, and the founder
 * would keep walking forever; the same can happen when a panel opens mid-stride.
 */
function releaseAllControls() {
  for (const code of MOVE_KEYS) window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code }))
  releaseStick()
  releaseTouchDrive()
}

const WEBGL = hasWebGL()

export default function App() {
  const phase = useGame((s) => s.phase)
  const touch = useIsTouch()
  const quality = useGraphics((s) => s.quality)
  const morning = useGame((s) => s.morning)
  const place = useGame((s) => s.place)
  const map = useMemo<KeyboardControlsEntry<Controls>[]>(
    () => [
      { name: 'forward', keys: ['KeyW', 'ArrowUp'] },
      { name: 'back', keys: ['KeyS', 'ArrowDown'] },
      { name: 'left', keys: ['KeyA', 'ArrowLeft'] },
      { name: 'right', keys: ['KeyD', 'ArrowRight'] },
      { name: 'sprint', keys: ['ShiftLeft', 'ShiftRight'] },
      { name: 'brake', keys: ['Space'] },
      { name: 'horn', keys: ['KeyH'] },
    ],
    [],
  )
  const inRun = phase === 'street' || phase === 'venue' || phase === 'vc'
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) releaseAllControls()
    }
    window.addEventListener('blur', releaseAllControls)
    window.addEventListener('pagehide', releaseAllControls)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('blur', releaseAllControls)
      window.removeEventListener('pagehide', releaseAllControls)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [])
  // a place panel, a venue or a scene change also starts with hands off the controls
  useEffect(() => {
    releaseAllControls()
  }, [place, phase])
  // Smoothness first: resolution follows the frame rate between the quality's floor and ceiling,
  // and if it keeps sinking even so, graphics drop to LOW (the GFX toggle can put it back).
  const [perf, setPerf] = useState(1)
  const [lo, hi] = dprFor(quality)
  const deviceDpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1
  const dpr = Math.round((lo + (Math.max(lo, Math.min(hi, deviceDpr)) - lo) * perf) * 20) / 20
  if (!WEBGL) return <NoWebGL />

  return (
    <WebGLBoundary>
    <KeyboardControls map={map}>
      <div className="relative h-full w-full select-none">
        <Canvas
          shadows="percentage"
          dpr={dpr}
          camera={{ fov: 50, near: 0.1, far: 1000, position: [0, 8, 24] }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
          className="!absolute inset-0"
        >
          <PerformanceMonitor
            factor={1}
            flipflops={3}
            onChange={({ factor }) => setPerf(Math.round(factor * 10) / 10)}
            onFallback={() => {
              if (useGraphics.getState().quality === 'high') useGraphics.getState().setQuality('low')
            }}
          >
            <Suspense fallback={null}>
              <World />
              <PostFX />
            </Suspense>
          </PerformanceMonitor>
        </Canvas>
        <div className="vignette pointer-events-none absolute inset-0" />
        {phase === 'street' && touch && !morning && !place && <TouchStick />}
        {phase === 'street' && touch && !morning && !place && <DriveControls />}
        {phase === 'street' && !morning && !place && <InteractPrompt />}
        {phase === 'street' && !morning && !place && <DriveHUD />}
        {phase === 'street' && place && <PlacePanel />}
        {phase === 'street' && !place && <MapScreen />}
        <StoryTracker />
        {inRun && <HUD />}
        {phase === 'venue' && <VenueModal />}
        {phase === 'vc' && <VCScene />}
        {inRun && !place && <MentorNews />}
        {phase === 'street' && !morning && !place && <StreetIntro />}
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

import { Component, type ReactNode } from 'react'

export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

export function NoWebGL() {
  return (
    <div className="grid h-full place-items-center bg-ink px-8 text-center">
      <div className="max-w-lg">
        <h1 className="font-display text-[56px] leading-none font-black">
          Founder <span className="text-coral italic">Valley</span>
        </h1>
        <p className="mt-6 text-[17px] leading-relaxed text-cream/80">
          This street is drawn in 3D, and this browser couldn't start WebGL. Turn on hardware acceleration (Chrome: Settings → System), or open
          the game in a desktop browser, then reload.
        </p>
      </div>
    </div>
  )
}

/** If the 3D layer fails at runtime (lost context, driver issue), show the fallback instead of a blank page. */
export class WebGLBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <NoWebGL /> : this.props.children
  }
}

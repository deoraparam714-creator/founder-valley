import { useEffect, useRef, useState } from 'react'
import { useDrive } from '../world/drive/fleet'
import { releaseStick, stick } from '../world/playerState'

const R = 58 // px the knob can travel

/**
 * Floating virtual joystick for touch screens: put a finger down anywhere on the street and drag.
 * Sits under the HUD; writes to the shared `stick` the Player reads each frame.
 * Hidden while driving (DriveControls takes over).
 */
export function TouchStick() {
  const driving = useDrive((s) => s.current !== null)
  useEffect(() => {
    if (driving) releaseStick()
  }, [driving])
  if (driving) return null
  return <Stick />
}

function Stick() {
  const pointer = useRef<number | null>(null)
  const origin = useRef({ x: 0, y: 0 })
  const [ui, setUi] = useState<null | { ox: number; oy: number; kx: number; ky: number }>(null)
  const [used, setUsed] = useState(false)

  useEffect(() => releaseStick, [])

  const update = (cx: number, cy: number) => {
    let dx = cx - origin.current.x
    let dy = cy - origin.current.y
    const d = Math.hypot(dx, dy)
    if (d > R) {
      // drag the base along so the stick never "runs out"
      origin.current.x += (dx / d) * (d - R)
      origin.current.y += (dy / d) * (d - R)
      dx = (dx / d) * R
      dy = (dy / d) * R
    }
    stick.x = dx / R
    stick.z = dy / R
    setUi({ ox: origin.current.x, oy: origin.current.y, kx: dx, ky: dy })
  }

  const end = (e: React.PointerEvent) => {
    if (e.pointerId !== pointer.current) return
    pointer.current = null
    releaseStick()
    setUi(null)
  }

  return (
    <div
      data-testid="touch-stick"
      className="absolute inset-0 z-10"
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        if (pointer.current !== null) return
        pointer.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        origin.current = { x: e.clientX, y: e.clientY }
        stick.active = true
        stick.x = 0
        stick.z = 0
        setUsed(true)
        setUi({ ox: e.clientX, oy: e.clientY, kx: 0, ky: 0 })
      }}
      onPointerMove={(e) => e.pointerId === pointer.current && update(e.clientX, e.clientY)}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      {ui ? (
        <div className="pointer-events-none absolute" style={{ left: ui.ox, top: ui.oy }}>
          <div className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-cream/35 bg-ink/25 backdrop-blur-[1px]" style={{ width: R * 2 + 24, height: R * 2 + 24 }} />
          <div
            className="absolute h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cream/85 shadow-[0_6px_24px_rgba(27,21,48,0.45)]"
            style={{ left: ui.kx, top: ui.ky }}
          />
        </div>
      ) : (
        !used && (
          // ghost hint until the first touch
          <div className="pointer-events-none absolute bottom-28 left-1/2 -translate-x-1/2 text-center">
            <div className="relative mx-auto h-28 w-28 rounded-full border-2 border-dashed border-cream/40">
              <div className="stick-hint absolute top-1/2 left-1/2 h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cream/70" />
            </div>
            <div className="mt-2 font-mono text-[11px] font-bold tracking-[0.18em] text-cream/80">DRAG TO WALK</div>
          </div>
        )
      )}
    </div>
  )
}

import { useEffect, useRef } from 'react'
import { currentVehicle, useDrive } from '../world/drive/fleet'
import { useSound } from '../world/drive/audio'
import { SPECS } from '../world/drive/specs'
import { useIsTouch } from './touch'

/**
 * While driving: a compact speedometer (km/h) and what you're driving. Renders nothing on foot.
 * Desktop: bottom-right card with the keys; touch: a small pill above the steering pad.
 * The number is written straight into the DOM every animation frame (no React re-render per frame).
 */
export function DriveHUD() {
  const current = useDrive((s) => s.current)
  const name = useDrive((s) => s.name)
  const brand = useDrive((s) => s.brand)
  const kind = useDrive((s) => s.kind)
  const exiting = useDrive((s) => s.exiting)
  const sound = useSound((s) => s.on)
  const toggleSound = useSound((s) => s.toggle)
  const touch = useIsTouch()
  const num = useRef<HTMLSpanElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const gear = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!current) return
    let raf = 0
    let last = -1
    let lastR = ''
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const v = currentVehicle()
      if (!v) return
      const kmh = Math.round(Math.abs(v.body.speed) * 3.6)
      if (kmh !== last && num.current) {
        num.current.textContent = String(kmh)
        last = kmh
      }
      const top = SPECS[v.kind].top * 3.6
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, kmh / top)})`
      const r = v.body.speed < -0.3 ? 'R' : kmh < 1 ? 'N' : 'D'
      if (r !== lastR && gear.current) {
        gear.current.textContent = r
        lastR = r
      }
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [current])

  if (!current || !kind) return null
  const label = brand ? `${name} · ${brand.replace(/ Rentals$/, '')}` : name

  if (touch)
    return (
      <div
        data-testid="drive-hud"
        className="glass pointer-events-none fixed bottom-[112px] left-[60px] z-20 flex items-baseline gap-1.5 rounded-full py-1.5 pr-3 pl-3"
      >
        <span ref={num} className="font-mono text-[20px] leading-none font-bold text-cream">
          0
        </span>
        <span className="font-mono text-[9px] font-bold tracking-wider text-cream/55">KM/H</span>
        <span ref={gear} className="ml-1 font-mono text-[10px] font-bold text-gold">
          N
        </span>
        <span className="ml-1 max-w-[120px] truncate text-[10px] text-cream/70">{exiting ? 'Stopping…' : label}</span>
      </div>
    )

  return (
    <div data-testid="drive-hud" className="glass pointer-events-auto fixed right-5 bottom-5 z-20 w-[230px] rounded-2xl px-4 py-3">
      <div className="flex items-baseline justify-between">
        <div className="flex items-baseline gap-1.5">
          <span ref={num} className="font-mono text-[34px] leading-none font-bold text-cream tabular-nums">
            0
          </span>
          <span className="font-mono text-[10px] font-bold tracking-wider text-cream/55">KM/H</span>
        </div>
        <span ref={gear} className="font-mono text-[15px] font-bold text-gold">
          N
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-cream/10">
        <div ref={bar} className="h-full origin-left rounded-full bg-gradient-to-r from-teal via-gold to-coral" style={{ transform: 'scaleX(0)' }} />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="truncate text-[12px] text-cream/80">{exiting ? 'Stopping…' : label}</span>
        <button
          onClick={toggleSound}
          className="shrink-0 rounded-full px-2 py-0.5 font-mono text-[9px] font-bold tracking-wider text-cream/60 hover:bg-cream/10"
          title="Engine and horn sounds"
        >
          {sound ? 'SOUND ON' : 'SOUND OFF'}
        </button>
      </div>
      <div className="mt-1.5 font-mono text-[9px] leading-relaxed tracking-wide text-cream/40">
        W gas · S brake/reverse · A D steer · SPACE handbrake · H horn · E get out
      </div>
    </div>
  )
}

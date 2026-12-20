import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { useDrive } from '../world/drive/fleet'
import { releaseTouchDrive, touchDrive } from '../world/drive/input'
import { usePOV } from '../world/pov'

/**
 * Touch controls while driving (renders nothing on foot):
 *  - left thumb: a steering slider (analog; springs back to centre when you let go)
 *  - right thumb: the accelerator, and the brake (keep holding it when stopped to reverse)
 *  - a horn and a camera button
 * Getting out is the round "Get out" button of InteractPrompt (bottom-28 right-4), which these keep clear of.
 */
export function DriveControls() {
  const driving = useDrive((s) => s.current !== null)
  useEffect(() => {
    if (!driving) return
    touchDrive.active = true
    return releaseTouchDrive
  }, [driving])
  if (!driving) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-20" data-testid="drive-controls">
      <SteerPad />
      <Pedal
        label="GAS"
        testId="drive-gas"
        className="right-4 bottom-4 h-[92px] w-20 bg-teal/80 text-ink"
        onChange={(v) => (touchDrive.gas = v ? 1 : 0)}
      >
        <Chevrons />
      </Pedal>
      <Pedal
        label="BRAKE"
        sub="hold: reverse"
        testId="drive-brake"
        className="right-[104px] bottom-4 h-[72px] w-[76px] bg-bad/80 text-ink"
        onChange={(v) => (touchDrive.brake = v ? 1 : 0)}
      />
      <Pedal
        label="HORN"
        testId="drive-horn"
        className="right-[108px] bottom-[96px] h-14 w-14 rounded-full bg-gold/85 text-ink [@media(max-height:500px)]:right-[188px] [@media(max-height:500px)]:bottom-5"
        onChange={(v) => (touchDrive.horn = v)}
      />
      <button
        data-testid="drive-camera"
        onClick={() => usePOV.getState().toggle()}
        className="glass pointer-events-auto absolute bottom-[112px] left-3 flex h-11 w-11 items-center justify-center rounded-full font-mono text-[10px] font-bold text-cream/85 active:scale-95"
        aria-label="Switch camera"
      >
        <CamIcon />
      </button>
    </div>
  )
}

function Pedal({
  label,
  sub,
  className,
  testId,
  onChange,
  children,
}: {
  label: string
  sub?: string
  className: string
  testId: string
  onChange: (down: boolean) => void
  children?: ReactNode
}) {
  const [down, setDown] = useState(false)
  const id = useRef<number | null>(null)
  const set = (v: boolean) => {
    setDown(v)
    onChange(v)
  }
  useEffect(() => () => onChange(false), []) // eslint-disable-line react-hooks/exhaustive-deps
  const end = (e: RPointerEvent) => {
    if (e.pointerId !== id.current) return
    id.current = null
    set(false)
  }
  return (
    <div
      data-testid={testId}
      role="button"
      aria-label={label}
      style={{ touchAction: 'none' }}
      className={`pointer-events-auto absolute flex select-none flex-col items-center justify-center rounded-2xl border border-white/25 font-mono text-[11px] font-bold tracking-[0.12em] shadow-xl transition-transform ${
        down ? 'scale-95 brightness-110' : ''
      } ${className}`}
      onPointerDown={(e) => {
        if (id.current !== null) return
        id.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        set(true)
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
      <span>{label}</span>
      {sub && <span className="mt-0.5 text-[8px] font-medium tracking-normal opacity-75">{sub}</span>}
    </div>
  )
}

/** Analog steering: drag left / right anywhere on the pad. */
function SteerPad() {
  const pad = useRef<HTMLDivElement>(null)
  const id = useRef<number | null>(null)
  const [s, setS] = useState(0)
  useEffect(() => () => void (touchDrive.steer = 0), [])
  const update = (clientX: number) => {
    const r = pad.current!.getBoundingClientRect()
    const half = r.width / 2 - 18
    let v = (clientX - (r.left + r.width / 2)) / half
    v = Math.max(-1, Math.min(1, v))
    const a = Math.abs(v) < 0.06 ? 0 : Math.sign(v) * Math.pow((Math.abs(v) - 0.06) / 0.94, 1.25)
    // + = left for the physics; the pad is drawn as you see it (drag right = steer right)
    touchDrive.steer = -a
    setS(a)
  }
  const end = (e: RPointerEvent) => {
    if (e.pointerId !== id.current) return
    id.current = null
    touchDrive.steer = 0
    setS(0)
  }
  return (
    <div
      ref={pad}
      data-testid="drive-steer"
      style={{ touchAction: 'none' }}
      className="glass pointer-events-auto absolute bottom-4 left-3 h-[92px] w-[min(46vw,190px)] select-none rounded-3xl"
      onPointerDown={(e) => {
        if (id.current !== null) return
        id.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        update(e.clientX)
      }}
      onPointerMove={(e) => e.pointerId === id.current && update(e.clientX)}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="pointer-events-none absolute inset-x-5 top-1/2 h-1 -translate-y-1/2 rounded-full bg-cream/15" />
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[18px] text-cream/50">◀</span>
      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[18px] text-cream/50">▶</span>
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 flex h-14 w-14 items-center justify-center rounded-full bg-cream/90 text-ink shadow-[0_6px_24px_rgba(27,21,48,0.45)]"
        style={{ transform: `translate(calc(-50% + ${s * 44}%), -50%) translate(${s * 18}px, 0) rotate(${s * 70}deg)` }}
      >
        <WheelIcon />
      </div>
      <span className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 font-mono text-[8px] font-bold tracking-[0.2em] text-cream/45">
        STEER
      </span>
    </div>
  )
}

function WheelIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="2.2">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
      <path d="M3.5 10.5h6.3M14.2 10.5h6.3M12 14.2V21" />
    </svg>
  )
}

function Chevrons() {
  return (
    <svg viewBox="0 0 24 24" className="mb-1 h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
      <path d="M6 15l6-6 6 6" />
      <path d="M6 20l6-6 6 6" opacity="0.5" />
    </svg>
  )
}

function CamIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 8h3l2-2.5h6L17 8h3v11H4z" strokeLinejoin="round" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  )
}

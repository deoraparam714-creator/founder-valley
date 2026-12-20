import { useEffect, useRef, useState } from 'react'
import { buzz, clamp, DecisionFooter, Num } from './kit'
import { Glyph } from './glyphs'
import type { MechanicProps } from './types'

const FULL_MS = 3600
const HEAT = ['#7ee2a8', '#ffd166', '#ff8a5b', '#ff6b81']

/**
 * Hold your nerve: press and hold while the risk meter climbs through the options (least push at the bottom).
 * Where you let go is the decision. Hold again to push further, or start over; ↑/↓ for keyboard steps.
 */
export function Hold({ env, config, commit, busy, onLean }: MechanicProps<'hold'>) {
  const stops = config.stops
  const n = stops.length
  const [level, setLevel] = useState(0)
  const [holding, setHolding] = useState(false)
  const [touched, setTouched] = useState(false)
  const lvl = useRef(0)
  const raf = useRef(0)
  const holdingRef = useRef(false)
  const btn = useRef<HTMLButtonElement>(null)
  const zoneOf = (l: number) => clamp(Math.floor(l * n * 0.99999), 0, n - 1)
  const zone = zoneOf(level)
  const id = stops[zone]
  const heat = HEAT[Math.round((zone / Math.max(1, n - 1)) * (HEAT.length - 1))]
  const lastZone = useRef(zone)

  useEffect(() => onLean(touched ? id : null), [id, touched, onLean])
  useEffect(() => btn.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    if (zone !== lastZone.current) {
      lastZone.current = zone
      if (holdingRef.current) buzz(12)
    }
  }, [zone])

  const stop = () => {
    if (!holdingRef.current) return
    holdingRef.current = false
    cancelAnimationFrame(raf.current)
    setHolding(false)
    buzz(8)
  }
  const start = () => {
    if (busy || holdingRef.current) return
    holdingRef.current = true
    setHolding(true)
    setTouched(true)
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(200, now - last)
      last = now
      lvl.current = Math.min(1, lvl.current + dt / FULL_MS)
      setLevel(lvl.current)
      if (holdingRef.current) raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
  }
  const reset = () => {
    if (busy) return
    stop()
    lvl.current = 0
    setLevel(0)
    setTouched(false)
  }
  const stepZone = (d: number) => {
    if (busy || holdingRef.current) return
    const z = clamp((touched ? zone : -1) + d, 0, n - 1)
    lvl.current = (z + 0.5) / n
    setLevel(lvl.current)
    setTouched(true)
  }

  useEffect(() => {
    const off = () => stop()
    window.addEventListener('blur', off)
    return () => {
      window.removeEventListener('blur', off)
      cancelAnimationFrame(raf.current)
    }
  }, [])

  const R = 44
  const C = 2 * Math.PI * R
  const maxed = level >= 1

  return (
    <div>
      <div className="rounded-2xl border border-cream/10 bg-ink/45 p-3.5 compact:p-3">
        <div className="flex gap-4 max-sm:gap-3">
          <div
            className={`relative h-[204px] w-12 shrink-0 overflow-hidden rounded-full border border-cream/15 bg-cream/[0.05] compact:h-[186px] ${maxed && holding ? 'act-shake' : ''}`}
            aria-hidden
          >
            {Array.from({ length: n - 1 }).map((_, z) => (
              <span key={z} className="absolute inset-x-0 h-px bg-cream/20" style={{ bottom: `${((z + 1) / n) * 100}%` }} />
            ))}
            <span
              className="absolute inset-x-0 bottom-0"
              style={{
                height: `${level * 100}%`,
                backgroundImage: `linear-gradient(0deg, ${HEAT.join(', ')})`,
                backgroundSize: '100% 204px',
                backgroundPosition: 'bottom',
                opacity: 0.85,
              }}
            />
            <span className="absolute inset-x-1 h-1 -translate-y-1/2 rounded-full bg-cream shadow-[0_0_10px_rgba(255,244,230,.8)]" style={{ bottom: `${level * 100}%` }} />
          </div>
          <ol className="relative min-w-0 flex-1" aria-label="From least to most push">
            {stops.map((s, z) => {
              const on = touched && z === zone
              return (
                <li
                  key={s}
                  data-stop={s}
                  className="absolute inset-x-0 flex items-center gap-2 transition-opacity"
                  style={{ bottom: `${((z + 0.5) / n) * 100}%`, transform: 'translateY(50%)', opacity: on || !touched ? 1 : 0.5 }}
                >
                  <Num n={env.num(s)} className={on ? 'border-transparent bg-cream text-ink' : ''} />
                  <span className="min-w-0 flex-1">
                    <span className={`line-clamp-2 text-[13px] leading-snug ${on ? 'font-semibold text-cream' : 'text-cream/70'}`}>
                      <Glyph name={env.glyph(s)} className="mr-1 inline h-3.5 w-3.5 -translate-y-px" />
                      {env.opt(s).label}
                    </span>
                  </span>
                </li>
              )
            })}
          </ol>
        </div>

        <div className="mt-4 flex flex-col items-center">
          <button
            ref={btn}
            type="button"
            data-hold-button
            aria-label={touched ? `Hold to push further. Now: ${env.opt(id).label}` : 'Press and hold to push'}
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return
              try {
                e.currentTarget.setPointerCapture(e.pointerId)
              } catch {
                /* ignore */
              }
              start()
            }}
            onPointerUp={stop}
            onPointerCancel={stop}
            onLostPointerCapture={stop}
            onContextMenu={(e) => e.preventDefault()}
            onBlur={stop}
            onKeyDown={(e) => {
              if (busy) return
              if (e.key === ' ') {
                if (!e.repeat) start()
              } else if (e.key === 'ArrowUp' || e.key === 'ArrowRight') stepZone(1)
              else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') stepZone(-1)
              else if (e.key === 'Enter') {
                if (touched && !holdingRef.current) commit(id)
              } else return
              e.preventDefault()
            }}
            onKeyUp={(e) => {
              if (e.key === ' ') {
                e.preventDefault()
                stop()
              }
            }}
            className={`act-touch-none relative grid h-28 w-28 place-items-center rounded-full transition-transform duration-150 ${holding ? 'scale-95' : 'hover:scale-[1.03]'}`}
            style={{
              background: holding ? `radial-gradient(circle, ${heat}55, ${heat}18 70%)` : 'radial-gradient(circle, rgba(255,244,230,.12), rgba(255,244,230,.03) 70%)',
              boxShadow: holding ? `0 0 0 6px ${heat}22, 0 0 40px ${heat}55` : '0 10px 30px -12px rgba(0,0,0,.8)',
            }}
          >
            <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
              <circle cx="50" cy="50" r={R} fill="none" stroke="#fff4e6" strokeOpacity="0.12" strokeWidth="6" />
              <circle cx="50" cy="50" r={R} fill="none" stroke={heat} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${level * C} ${C}`} />
            </svg>
            <span className="relative flex flex-col items-center">
              <Glyph name="flame" className="h-6 w-6" />
              <span className="mt-0.5 font-mono text-[11px] font-black tracking-[0.16em]">{holding ? (maxed ? 'MAXED' : 'PUSHING') : touched ? 'HOLD MORE' : 'HOLD'}</span>
            </span>
          </button>
          <div className="mt-2 flex h-6 items-center gap-3 text-[12px] text-cream/45">
            {touched && !holding ? (
              <button type="button" data-hold-again onClick={reset} className="underline underline-offset-2 hover:text-cream">
                Start over
              </button>
            ) : (
              <span>{holding ? 'Let go when it feels right.' : 'Press and hold.'}</span>
            )}
          </div>
        </div>
      </div>

      <DecisionFooter
        env={env}
        id={touched ? id : null}
        ready={touched && !holding && !busy}
        onCommit={() => commit(id)}
        label={holding ? 'PUSHING TOWARD' : 'WHERE YOU LET GO'}
        placeholder="Hold the button. The meter climbs from easing off to pushing hard."
        commitLabel="Commit"
      />
    </div>
  )
}

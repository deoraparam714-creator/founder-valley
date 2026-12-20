import { useEffect, useRef, useState } from 'react'
import { buzz, clamp, DecisionFooter, StepTag, tint, usePointerDrag } from './kit'
import { Glyph } from './glyphs'
import type { MechanicProps } from './types'

/**
 * Negotiation: a deal meter from their ask (first stop) to walking away (last stop). Counter to push the deal
 * your way, ease off to come back; the other side reacts each round and loses patience. A few rounds, then decide.
 */
export function Negotiate({ env, config, commit, busy, onLean }: MechanicProps<'negotiate'>) {
  const stops = config.stops
  const n = stops.length
  const maxMoves = n + 1
  const [k, setK] = useState(0)
  const [moves, setMoves] = useState(0)
  const [thinking, setThinking] = useState(false)
  const [kick, setKick] = useState(0)
  const meter = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const timer = useRef(0)
  const id = stops[k]
  const walk = config.walk === id
  const f = n > 1 ? k / (n - 1) : 0
  const patience = 1 - f
  const out = moves >= maxMoves

  useEffect(() => onLean(id), [id, onLean])
  useEffect(() => meter.current?.focus({ preventScroll: true }), [])
  useEffect(() => () => clearTimeout(timer.current), [])

  const go = (to: number) => {
    if (busy || thinking || out) return
    const nk = clamp(to, 0, n - 1)
    if (nk === k) return
    setK(nk)
    setMoves((m) => m + 1)
    setThinking(true)
    if (nk > k) setKick((x) => x + 1)
    buzz(8)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setThinking(false), env.reduced ? 0 : 640)
  }

  const drag = usePointerDrag({
    onStart: (p) => {
      if (busy || thinking || out) return false
      const r = track.current!.getBoundingClientRect()
      go(Math.round(clamp((p.x - r.left) / r.width, 0, 1) * (n - 1)))
      return false
    },
  })

  const onKey = (e: React.KeyboardEvent) => {
    if (busy) return
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') go(k + 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') go(k - 1)
    else if (e.key === 'Enter') commit(id)
    else return
    e.preventDefault()
  }

  const line = out
    ? 'No more rounds. Decide.'
    : moves === 0
      ? 'That’s the offer.'
      : walk
        ? 'Then we’re done here.'
        : f === 0
          ? 'Good. Back to the offer.'
          : f < 0.5
            ? 'Hmm. I can work with that.'
            : f < 1
              ? 'You’re pushing it.'
              : 'That’s as far as I go.'
  const pct = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 50)
  const mood = patience > 0.6 ? '#7ee2a8' : patience > 0.25 ? '#ffd166' : '#ff6b81'

  return (
    <div>
      <div className="rounded-2xl border border-cream/10 bg-ink/45 p-3.5 compact:p-3">
        {/* the other side */}
        <div className="flex items-start gap-3">
          <Face p={walk ? 0 : patience} accent={env.accent} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[9.5px] font-bold tracking-[0.2em] text-cream/45">THE OTHER SIDE</span>
              <StepTag>ROUND {Math.min(moves + 1, maxMoves)} / {maxMoves}</StepTag>
            </div>
            <div className="relative mt-1.5 inline-block max-w-full rounded-2xl rounded-tl-md bg-cream px-3.5 py-2 text-[14px] leading-snug font-medium text-ink" aria-live="polite">
              {thinking ? (
                <span className="flex h-5 items-center gap-1" aria-label="Thinking">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="act-dot h-1.5 w-1.5 rounded-full bg-ink/60" style={{ animationDelay: `${i * 140}ms` }} />
                  ))}
                </span>
              ) : (
                <span key={`${k}-${moves}`} className="act-pop block">
                  {line}
                </span>
              )}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span className="font-mono text-[9px] font-bold tracking-[0.18em] text-cream/40">PATIENCE</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-cream/10">
                <span className="block h-full rounded-full transition-[width,background-color] duration-500" style={{ width: `${Math.max(4, patience * 100)}%`, background: mood }} />
              </span>
            </div>
          </div>
        </div>

        {/* the deal meter */}
        <div className="mt-4 px-3" onPointerDown={drag.onPointerDown}>
          <div
            ref={meter}
            role="slider"
            tabIndex={0}
            aria-label="The deal on the table"
            aria-valuemin={1}
            aria-valuemax={n}
            aria-valuenow={k + 1}
            aria-valuetext={env.opt(id).label}
            onKeyDown={onKey}
            data-deal-meter
            className="act-touch-none relative h-16 cursor-pointer rounded-xl outline-none"
          >
            <div ref={track} className="absolute inset-x-0 top-[38px] h-2.5 rounded-full" style={{ background: `linear-gradient(90deg, ${tint(env.accent, 0.85)}, rgba(255,244,230,0.12))` }} />
            {stops.map((s, i) => (
              <span
                key={s}
                data-stop={s}
                className="absolute top-[43px] grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 font-mono text-[11px] font-bold transition-colors"
                style={{
                  left: `${pct(i)}%`,
                  borderColor: i === k ? env.accent : 'rgba(255,244,230,0.3)',
                  background: i === k ? env.accent : '#1b1530',
                  color: i === k ? '#1b1530' : 'rgba(255,244,230,0.6)',
                }}
              >
                {config.walk === s ? <Glyph name="cross" className="h-3.5 w-3.5" strokeWidth={2.6} /> : env.num(s)}
              </span>
            ))}
            <span
              key={kick}
              className={`pointer-events-none absolute top-0 flex flex-col items-center ${kick && !env.reduced ? 'act-pushback' : ''}`}
              style={{ left: `${pct(k)}%`, transform: 'translateX(-50%)', transition: env.reduced ? 'none' : 'left .45s cubic-bezier(.2,1.3,.4,1)' }}
            >
              <span className="rounded-md bg-cream px-1.5 py-px font-mono text-[9.5px] font-black tracking-[0.14em] text-ink shadow">DEAL</span>
              <span className="h-0 w-0 border-x-[6px] border-t-[7px] border-x-transparent border-t-cream" />
            </span>
          </div>
          <div className="mt-0.5 flex justify-between font-mono text-[9.5px] font-bold tracking-[0.16em] text-cream/40">
            <span>THEIR ASK</span>
            <span>{config.walk ? 'WALK AWAY' : 'YOUR TERMS'}</span>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            data-negotiate="ease"
            onClick={() => go(k - 1)}
            disabled={k === 0 || busy || thinking || out}
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-cream/15 px-3 text-[14px] font-semibold text-cream/80 transition-colors hover:bg-cream/10 disabled:opacity-30"
          >
            <span aria-hidden>←</span> Ease off
          </button>
          <button
            type="button"
            data-negotiate="counter"
            onClick={() => go(k + 1)}
            disabled={k === n - 1 || busy || thinking || out}
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 text-[14px] font-semibold transition-colors disabled:opacity-30"
            style={{ borderColor: tint(env.accent, 0.6), color: env.accent }}
          >
            Counter <span aria-hidden>→</span>
          </button>
        </div>
      </div>

      <DecisionFooter
        env={env}
        id={id}
        ready={!busy && !thinking}
        onCommit={() => commit(id)}
        label="ON THE TABLE"
        commitLabel={walk ? 'Walk away' : 'Shake on it'}
      />
    </div>
  )
}

/** The other side's face: patience 1 → warm, 0 → done with you. */
function Face({ p, accent }: { p: number; accent: string }) {
  const mouthY = 31 + (p - 0.5) * 7
  const brow = (1 - p) * 4
  return (
    <svg viewBox="0 0 48 48" className="h-12 w-12 shrink-0" aria-hidden>
      <circle cx="24" cy="24" r="22" fill={tint(accent, 0.22)} stroke={accent} strokeOpacity="0.5" strokeWidth="1.5" />
      <path d={`M14 ${17 + brow * 0.2} L20 ${17 + brow}`} stroke="#fff4e6" strokeWidth="2.2" strokeLinecap="round" style={{ transition: 'd .4s' }} />
      <path d={`M34 ${17 + brow * 0.2} L28 ${17 + brow}`} stroke="#fff4e6" strokeWidth="2.2" strokeLinecap="round" style={{ transition: 'd .4s' }} />
      <circle cx="18" cy="22.5" r="2" fill="#fff4e6" />
      <circle cx="30" cy="22.5" r="2" fill="#fff4e6" />
      <path d={`M17 31 Q24 ${mouthY + (p - 0.5) * 8} 31 31`} fill="none" stroke="#fff4e6" strokeWidth="2.2" strokeLinecap="round" style={{ transition: 'd .4s' }} />
    </svg>
  )
}

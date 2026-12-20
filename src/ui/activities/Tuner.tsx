import { useEffect, useRef, useState } from 'react'
import { buzz, clamp, DecisionFooter, tint, usePointerDrag } from './kit'
import { Glyph } from './glyphs'
import type { MechanicProps } from './types'

/**
 * Tuner: drag a handle along the card's options (in a meaningful order). The chart above reacts continuously;
 * on release the handle snaps to the nearest stop, which is the option.
 */
export function Tuner({ env, config, commit, busy, onLean }: MechanicProps<'tuner'>) {
  const stops = config.stops
  const n = stops.length
  const posOf = (i: number) => (n <= 1 ? 0.5 : i / (n - 1))
  const [pos, setPos] = useState(() => posOf(Math.floor((n - 1) / 2)))
  const [dragging, setDragging] = useState(false)
  const [touched, setTouched] = useState(false)
  const idx = clamp(Math.round(pos * (n - 1)), 0, n - 1)
  const id = stops[idx].id
  const track = useRef<HTMLDivElement>(null)
  const slider = useRef<HTMLDivElement>(null)
  const lastIdx = useRef(idx)

  useEffect(() => {
    if (idx !== lastIdx.current) {
      lastIdx.current = idx
      if (touched) buzz(6)
    }
  }, [idx, touched])
  useEffect(() => onLean(touched ? id : null), [id, touched, onLean])
  useEffect(() => slider.current?.focus({ preventScroll: true }), [])

  // the chart variable: piecewise between the stops' `at` values
  const seg = Math.min(n - 2, Math.floor(pos * (n - 1)))
  const t = pos * (n - 1) - seg
  const value = n < 2 ? stops[0].at : stops[seg].at + (stops[seg + 1].at - stops[seg].at) * clamp(t, 0, 1)

  const toPos = (x: number) => {
    const r = track.current!.getBoundingClientRect()
    return clamp((x - r.left) / r.width, 0, 1)
  }
  const drag = usePointerDrag({
    onStart: (i) => {
      if (busy) return false
      setDragging(true)
      setTouched(true)
      setPos(toPos(i.x))
    },
    onMove: (i) => setPos(toPos(i.x)),
    onEnd: () => {
      setDragging(false)
      setPos((p) => posOf(clamp(Math.round(p * (n - 1)), 0, n - 1)))
    },
  })

  const step = (d: number) => {
    setTouched(true)
    setPos(posOf(clamp(idx + d, 0, n - 1)))
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (busy) return
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'PageUp') step(1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageDown') step(-1)
    else if (e.key === 'Home') step(-n)
    else if (e.key === 'End') step(n)
    else if (e.key === 'Enter') {
      if (touched) commit(id)
    } else return
    e.preventDefault()
  }

  const ease = dragging || env.reduced ? 'none' : 'left 0.28s cubic-bezier(.2,1.2,.4,1), width 0.28s cubic-bezier(.2,1.2,.4,1)'

  return (
    <div>
      <div className="rounded-2xl border border-cream/10 bg-ink/45 p-3 compact:p-2.5">
        {config.skin === 'demand' ? (
          <DemandChart value={value} stops={stops} accent={env.accent} />
        ) : (
          <CalendarChart value={value} accent={env.accent} legend={config.legend} />
        )}
      </div>

      {/* the handle */}
      <div className="mt-3 px-5" onPointerDown={drag.onPointerDown}>
        <div
          ref={slider}
          role="slider"
          tabIndex={0}
          aria-label="Choose"
          aria-valuemin={1}
          aria-valuemax={n}
          aria-valuenow={idx + 1}
          aria-valuetext={env.opt(id).label}
          data-tuner
          onKeyDown={onKey}
          className="act-touch-none relative h-14 cursor-pointer rounded-full outline-none"
        >
          <div ref={track} className="absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2 rounded-full bg-cream/12">
            <div className="h-full rounded-full" style={{ width: `${pos * 100}%`, background: `linear-gradient(90deg, ${tint(env.accent, 0.35)}, ${env.accent})`, transition: ease }} />
          </div>
          {stops.map((s, i) => (
            <span
              key={s.id}
              data-stop={s.id}
              className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-colors"
              style={{
                left: `${posOf(i) * 100}%`,
                borderColor: i === idx && touched ? env.accent : 'rgba(255,244,230,0.35)',
                background: i <= idx ? env.accent : '#1b1530',
              }}
            />
          ))}
          <div className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${pos * 100}%`, transition: ease }}>
            <div
              className={`grid h-10 w-10 place-items-center rounded-full bg-cream text-ink shadow-[0_8px_24px_-6px_rgba(0,0,0,0.7)] ${touched ? '' : 'act-nudge-x'} ${dragging ? 'scale-110' : ''} transition-transform`}
              style={{ boxShadow: `0 0 0 5px ${tint(env.accent, dragging ? 0.45 : 0.25)}, 0 8px 24px -6px rgba(0,0,0,.7)` }}
            >
              <span className="flex gap-[3px]" aria-hidden>
                <span className="h-3.5 w-[2px] rounded bg-ink/40" />
                <span className="h-3.5 w-[2px] rounded bg-ink/40" />
                <span className="h-3.5 w-[2px] rounded bg-ink/40" />
              </span>
            </div>
          </div>
        </div>
        <div className="relative h-6">
          {stops.map((s, i) => {
            const p = posOf(i)
            const align = i === 0 ? 'translate-x-0' : i === n - 1 ? '-translate-x-full' : '-translate-x-1/2'
            return (
              <span
                key={s.id}
                className={`absolute top-0 ${align} font-mono text-[11.5px] font-bold whitespace-nowrap transition-colors ${i === idx && touched ? '' : 'text-cream/45'}`}
                style={{ left: `${p * 100}%`, color: i === idx && touched ? env.accent : undefined }}
              >
                {s.tick}
              </span>
            )
          })}
        </div>
      </div>

      <DecisionFooter
        env={env}
        id={touched ? id : null}
        ready={touched && !busy}
        onCommit={() => commit(id)}
        placeholder={
          <span className="flex items-center gap-2">
            <Glyph name="chart" className="h-4 w-4" /> Drag the handle to choose.
          </span>
        }
      />
    </div>
  )
}

// ---------------------------------------------------------------- price / demand curve

function DemandChart({ value, stops, accent }: { value: number; stops: { id: string; at: number; tick: string }[]; accent: string }) {
  const max = Math.max(1, ...stops.map((s) => s.at)) * 1.15
  const k = max * 0.35
  const q = (p: number) => 1 / (1 + p / k)
  const x0 = 30
  const x1 = 310
  const base = 124
  const top = 16
  const X = (p: number) => x0 + (p / max) * (x1 - x0)
  const Y = (v: number) => base - v * (base - top)
  const curve = Array.from({ length: 41 }, (_, i) => {
    const p = (i / 40) * max
    return `${i ? 'L' : 'M'}${X(p).toFixed(1)},${Y(q(p)).toFixed(1)}`
  }).join('')
  const px = X(value)
  const py = Y(q(value))
  const revenue = value * q(value)
  const maxRevenue = Math.max(...Array.from({ length: 41 }, (_, i) => ((i / 40) * max) * q((i / 40) * max)))
  const share = revenue / maxRevenue
  return (
    <svg viewBox="0 0 320 146" className="block h-auto w-full" role="img" aria-label="Price, buyers and revenue">
      <defs>
        <linearGradient id="act-rev" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={accent} stopOpacity="0.45" />
          <stop offset="1" stopColor={accent} stopOpacity="0.12" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((g) => (
        <line key={g} x1={x0} x2={x1} y1={Y(g)} y2={Y(g)} stroke="#fff4e6" strokeOpacity="0.06" />
      ))}
      <rect x={x0} y={py} width={Math.max(0, px - x0)} height={Math.max(0, base - py)} fill="url(#act-rev)" rx="3" />
      <path d={curve} fill="none" stroke="#fff4e6" strokeOpacity="0.75" strokeWidth="2.2" strokeLinecap="round" />
      <line x1={px} x2={px} y1={top - 4} y2={base} stroke={accent} strokeWidth="1.5" strokeDasharray="3 3" />
      <circle cx={px} cy={py} r="6" fill={accent} stroke="#1b1530" strokeWidth="2.5" />
      {stops.map((s) => (
        <line key={s.id} x1={X(s.at)} x2={X(s.at)} y1={base} y2={base + 5} stroke="#fff4e6" strokeOpacity="0.4" />
      ))}
      <line x1={x0} x2={x1} y1={base} y2={base} stroke="#fff4e6" strokeOpacity="0.3" />
      <line x1={x0} x2={x0} y1={top - 6} y2={base} stroke="#fff4e6" strokeOpacity="0.3" />
      <text x={x0 - 6} y={top + 2} textAnchor="end" fontSize="9" fill="#fff4e6" fillOpacity="0.5" fontFamily="JetBrains Mono, monospace">
        ▲
      </text>
      <text x={x0 + 6} y={top + 1} fontSize="9.5" fill="#fff4e6" fillOpacity="0.55" fontFamily="JetBrains Mono, monospace" fontWeight="700">
        BUYERS
      </text>
      <text x={x1} y={base + 17} textAnchor="end" fontSize="9.5" fill="#fff4e6" fillOpacity="0.55" fontFamily="JetBrains Mono, monospace" fontWeight="700">
        PRICE ▶
      </text>
      {px - x0 > 64 && base - py > 22 && (
        <text x={x0 + 8} y={base - 8} fontSize="9.5" fill={accent} fontFamily="JetBrains Mono, monospace" fontWeight="700">
          REVENUE
        </text>
      )}
      {/* revenue meter on the right edge */}
      <rect x={x1 - 6} y={top} width="6" height={base - top} rx="3" fill="#fff4e6" fillOpacity="0.08" />
      <rect x={x1 - 6} y={base - share * (base - top)} width="6" height={share * (base - top)} rx="3" fill={accent} />
    </svg>
  )
}

// ---------------------------------------------------------------- a week of time slots

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

function CalendarChart({ value, accent, legend }: { value: number; accent: string; legend?: [string, string] }) {
  // 14 slots: the seven evenings fill first, then the seven days
  const fill = (row: 0 | 1, d: number) => {
    const slot = row === 1 ? d : 7 + d
    return clamp(value - slot, 0, 1)
  }
  return (
    <div>
      <div className="grid grid-cols-[22px_repeat(7,minmax(0,1fr))] gap-1.5">
        <span />
        {DAYS.map((d, i) => (
          <span key={i} className="text-center font-mono text-[10px] font-bold text-cream/40">
            {d}
          </span>
        ))}
        {([0, 1] as const).map((row) => (
          <Row key={row} row={row} fill={fill} accent={accent} />
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-cream/55">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: accent }} />
          {legend?.[0] ?? 'Chosen'}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-cream/15" />
          {legend?.[1] ?? 'Everything else'}
        </span>
      </div>
    </div>
  )
}

function Row({ row, fill, accent }: { row: 0 | 1; fill: (row: 0 | 1, d: number) => number; accent: string }) {
  return (
    <>
      <span className="grid place-items-center text-cream/40">
        <Glyph name={row === 0 ? 'spark' : 'moon'} className="h-3.5 w-3.5" />
      </span>
      {DAYS.map((_, d) => {
        const f = fill(row, d)
        return (
          <span key={d} className="relative h-9 overflow-hidden rounded-md bg-cream/[0.08] compact:h-8">
            <span className="absolute inset-y-0 left-0 rounded-md" style={{ width: `${f * 100}%`, background: accent, opacity: 0.35 + f * 0.65 }} />
          </span>
        )
      })}
    </>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { buzz, DecisionFooter, Num } from './kit'
import { Glyph } from './glyphs'
import { clueFor, fmtMetric, history, METRIC_LABEL, metricNumber, metricValue, projections } from './numbers'
import type { ActivityEnv, MechanicProps, Metric } from './types'
import type { Stats } from '../../game/types'

const PATH_COLS: Record<number, string> = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2' }
const TILE_COLS: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-2 sm:grid-cols-4', 5: 'grid-cols-2 sm:grid-cols-5', 6: 'grid-cols-2 sm:grid-cols-3' }

/**
 * Investigate: the player's real dashboard. Tap numbers to read what they mean, compare where each path
 * takes them over six months (the game's own maths), then commit. Needs a couple of clues read first.
 */
export function Investigate({ env, config, commit, busy, onLean }: MechanicProps<'investigate'>) {
  const ids = env.card.options.map((o) => o.id)
  const need = Math.min(config.need ?? 2, config.clues.length)
  const [read, setRead] = useState<Metric[]>([])
  const [metric, setMetric] = useState<Metric>(config.chart[0])
  const [path, setPath] = useState<string | null>(null)
  const unlocked = read.length >= need
  const first = useRef<HTMLButtonElement>(null)
  const pathRefs = useRef<(HTMLButtonElement | null)[]>([])

  const series = useMemo(() => projections(env.card, env.stats), [env.card, env.stats])
  const hist = useMemo(
    () => (config.lens === 'history' ? history(env.log, env.startStats, env.stats, env.month) : []),
    [config.lens, env.log, env.startStats, env.stats, env.month],
  )

  useEffect(() => onLean(path), [path, onLean])
  useEffect(() => first.current?.focus({ preventScroll: true }), [])

  const reveal = (m: Metric) => {
    if (busy || read.includes(m)) return
    setRead((r) => [...r, m])
    buzz(6)
  }
  const choosePath = (id: string) => {
    if (busy) return
    setPath(id)
    buzz(5)
  }
  const onPathKey = (k: number) => (e: React.KeyboardEvent) => {
    if (busy) return
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      const j = (k + 1) % ids.length
      choosePath(ids[j])
      pathRefs.current[j]?.focus()
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      const j = (k + ids.length - 1) % ids.length
      choosePath(ids[j])
      pathRefs.current[j]?.focus()
    } else if (e.key === 'Enter') {
      if (path === ids[k] && unlocked) commit(ids[k])
      else choosePath(ids[k])
    } else return
    e.preventDefault()
  }

  return (
    <div>
      <div className="rounded-2xl border border-cream/10 bg-[#120d22]/80 p-3 compact:p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-bold tracking-[0.2em] text-cream/50">YOUR NUMBERS · MONTH {env.month}</span>
          <span
            className={`flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.14em] ${unlocked ? 'bg-good/15 text-good' : 'bg-cream/8 text-cream/55'}`}
          >
            <Glyph name={unlocked ? 'check' : 'search'} className="h-3 w-3" strokeWidth={2.6} />
            {read.length}/{config.clues.length} READ
          </span>
        </div>
        <div className={`mt-2 grid gap-2 ${TILE_COLS[config.clues.length] ?? 'grid-cols-2'}`}>
          {config.clues.map((m, k) => {
            const isRead = read.includes(m)
            return (
              <button
                key={m}
                ref={k === 0 ? first : undefined}
                type="button"
                data-clue={m}
                aria-expanded={isRead}
                onClick={() => reveal(m)}
                className={`relative flex min-h-[86px] flex-col items-start rounded-xl border px-2.5 py-2 text-left transition-colors ${
                  isRead ? 'border-cream/12 bg-cream/[0.06]' : 'border-dashed border-cream/20 bg-transparent hover:bg-cream/[0.05]'
                }`}
              >
                <span className="flex w-full items-center justify-between font-mono text-[9.5px] font-bold tracking-[0.16em] text-cream/50">
                  {METRIC_LABEL[m].toUpperCase()}
                  {!isRead && (
                    <span className="relative grid h-2.5 w-2.5 place-items-center">
                      <span className="act-ping absolute inset-0 rounded-full" style={{ background: env.accent }} />
                      <span className="relative h-2 w-2 rounded-full" style={{ background: env.accent }} />
                    </span>
                  )}
                </span>
                <span className="mt-0.5 font-mono text-[17px] leading-tight font-bold tabular-nums">{metricValue(m, env.stats)}</span>
                {isRead ? (
                  <span className="act-pop mt-1 text-[11.5px] leading-snug text-cream/70">{clueFor(m, env.stats)}</span>
                ) : (
                  <span className="mt-1 text-[11px] text-cream/35">Tap to read it</span>
                )}
              </button>
            )
          })}
        </div>

        <div className="mt-3 rounded-xl border border-cream/8 bg-ink/50 p-2">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[9.5px] font-bold tracking-[0.18em] text-cream/45">
              {config.lens === 'history' ? 'SO FAR, THEN NEXT 6 MONTHS' : 'NEXT 6 MONTHS, BY PATH'}
            </span>
            <span className="flex gap-1" role="tablist" aria-label="Chart">
              {config.chart.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={metric === m}
                  data-metric={m}
                  onClick={() => setMetric(m)}
                  className={`min-h-8 rounded-lg px-2.5 font-mono text-[10.5px] font-bold transition-colors ${metric === m ? 'text-ink' : 'text-cream/55 hover:bg-cream/10'}`}
                  style={metric === m ? { background: env.accent } : undefined}
                >
                  {METRIC_LABEL[m]}
                </button>
              ))}
            </span>
          </div>
          <Chart env={env} metric={metric} series={series} hist={hist.map((h) => h.s)} histStart={hist[0]?.month} selected={path} ids={ids} />
        </div>
      </div>

      <div role="radiogroup" aria-label="Paths" className={`mt-3 grid gap-2 ${PATH_COLS[ids.length] ?? ''}`}>
        {ids.map((id, k) => {
          const on = path === id
          const end = series[id][series[id].length - 1]
          return (
            <button
              key={id}
              ref={(el) => {
                pathRefs.current[k] = el
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on || (!path && k === 0) ? 0 : -1}
              data-path={id}
              onClick={() => choosePath(id)}
              onKeyDown={onPathKey(k)}
              className={`flex min-h-12 items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all ${
                on ? 'border-transparent text-ink shadow-[0_12px_30px_-14px_rgba(0,0,0,0.8)]' : 'border-cream/12 bg-cream/[0.04] hover:bg-cream/[0.08]'
              }`}
              style={on ? { background: '#fff4e6' } : undefined}
            >
              <Num n={env.num(id)} className={on ? 'border-ink/25 text-ink/70' : ''} />
              <span className="min-w-0 flex-1">
                <span className="flex items-start gap-1.5 text-[13px] leading-snug font-semibold">
                  <span className="mt-px shrink-0" style={{ color: on ? '#1b1530' : env.accent }}>
                    <Glyph name={env.glyph(id)} className="h-4 w-4" />
                  </span>
                  {env.opt(id).label}
                </span>
                <span className={`mt-1 block font-mono text-[10.5px] font-bold ${on ? 'text-ink/60' : 'text-cream/45'}`}>
                  {METRIC_LABEL[metric]} in 6 mo: {fmtMetric(metric, metricNumber(metric, end))}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      <DecisionFooter
        env={env}
        id={path}
        ready={unlocked && !!path && !busy}
        onCommit={() => path && commit(path)}
        placeholder="Pick a path to see what it does."
        commitLabel={unlocked ? 'Commit to this path' : `Read ${need - read.length} more number${need - read.length > 1 ? 's' : ''}`}
      />
    </div>
  )
}

function Chart({
  env,
  metric,
  series,
  hist,
  histStart,
  selected,
  ids,
}: {
  env: ActivityEnv
  metric: Metric
  series: Record<string, Stats[]>
  hist: Stats[]
  histStart?: number
  selected: string | null
  ids: string[]
}) {
  const past = hist.length > 1 ? hist.slice(0, -1) : []
  const steps = past.length + 6 // last index
  const W = 320
  const H = 150
  const l = 46
  const r = 54
  const t = 10
  const b = 22
  const v = (s: Stats) => metricNumber(metric, s)
  const all = [...past.map(v), ...ids.flatMap((id) => series[id].map(v))]
  let lo = Math.min(...all)
  let hi = Math.max(...all)
  if (hi - lo < 1e-6) {
    hi += Math.max(1, Math.abs(hi) * 0.1)
    lo -= Math.max(1, Math.abs(lo) * 0.1)
  }
  const pad = (hi - lo) * 0.12
  hi += pad
  lo = Math.min(...all) >= 0 ? Math.max(0, lo - pad) : lo - pad
  const X = (i: number) => l + (i / Math.max(1, steps)) * (W - l - r)
  const Y = (val: number) => t + (1 - (val - lo) / (hi - lo)) * (H - t - b)
  const nowI = past.length
  const line = (pts: number[], from: number) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(from + i).toFixed(1)},${Y(p).toFixed(1)}`).join('')
  const nowV = v(series[ids[0]][0])
  const order = selected ? [...ids.filter((id) => id !== selected), selected] : ids
  const mono = 'JetBrains Mono, monospace'
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${METRIC_LABEL[metric]}: now and six months ahead on each path`}>
      {[0, 0.5, 1].map((g) => (
        <g key={g}>
          <line x1={l} x2={W - r} y1={t + g * (H - t - b)} y2={t + g * (H - t - b)} stroke="#fff4e6" strokeOpacity="0.07" />
          <text x={l - 5} y={t + g * (H - t - b) + 3.5} textAnchor="end" fontSize="9.5" fill="#fff4e6" fillOpacity="0.45" fontFamily={mono}>
            {fmtMetric(metric, hi - g * (hi - lo)).replace('/mo', '')}
          </text>
        </g>
      ))}
      <line x1={X(nowI)} x2={X(nowI)} y1={t} y2={H - b} stroke="#fff4e6" strokeOpacity="0.25" strokeDasharray="3 3" />
      <text x={X(nowI)} y={H - 7} textAnchor="middle" fontSize="9.5" fill="#fff4e6" fillOpacity="0.6" fontFamily={mono} fontWeight="700">
        NOW
      </text>
      <text x={X(steps)} y={H - 7} textAnchor="middle" fontSize="9.5" fill="#fff4e6" fillOpacity="0.45" fontFamily={mono}>
        +6 MO
      </text>
      {past.length > 0 && (
        <>
          <text x={X(0)} y={H - 7} textAnchor="middle" fontSize="9.5" fill="#fff4e6" fillOpacity="0.45" fontFamily={mono}>
            M{histStart ?? 1}
          </text>
          <path d={line([...past.map(v), nowV], 0)} fill="none" stroke="#fff4e6" strokeOpacity="0.8" strokeWidth="2" strokeLinejoin="round" />
          {past.map((p, i) => (
            <circle key={i} cx={X(i)} cy={Y(v(p))} r="2.4" fill="#fff4e6" />
          ))}
        </>
      )}
      {order.map((id) => {
        const on = id === selected
        const pts = series[id].map(v)
        return (
          <g key={id}>
            <path
              d={line(pts, nowI)}
              fill="none"
              stroke={on ? env.accent : '#fff4e6'}
              strokeOpacity={on ? 1 : selected ? 0.18 : 0.38}
              strokeWidth={on ? 2.8 : 1.6}
              strokeDasharray={on ? undefined : '4 3'}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {(on || !selected) && (
              <>
                <circle cx={X(steps)} cy={Y(pts[pts.length - 1])} r={on ? 4 : 3} fill={on ? env.accent : '#fff4e6'} fillOpacity={on ? 1 : 0.5} />
                <text
                  x={X(steps) + 7}
                  y={Y(pts[pts.length - 1]) + 3.5}
                  fontSize={on ? 10.5 : 9.5}
                  fontWeight={on ? 700 : 500}
                  fill={on ? env.accent : '#fff4e6'}
                  fillOpacity={on ? 1 : 0.55}
                  fontFamily={mono}
                >
                  {on ? fmtMetric(metric, pts[pts.length - 1]).replace('/mo', '') : env.num(id)}
                </text>
              </>
            )}
          </g>
        )
      })}
      <circle cx={X(nowI)} cy={Y(nowV)} r="4.5" fill="#1b1530" stroke="#fff4e6" strokeWidth="2" />
    </svg>
  )
}

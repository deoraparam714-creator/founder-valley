import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { buzz, DecisionFooter, StepTag, tint, usePointerDrag } from './kit'
import { Glyph } from './glyphs'
import type { MechanicProps } from './types'

/**
 * Allocate: drop coins (money or blocks of time) into jars, one per option.
 * The fullest jar decides; with `split`, spreading them without a clear focus decides the split option instead.
 */
export function Allocate({ env, config, commit, busy, onLean }: MechanicProps<'allocate'>) {
  const { jars, coins, split, unit } = config
  const [counts, setCounts] = useState<number[]>(() => jars.map(() => 0))
  const [dropped, setDropped] = useState<{ jar: number; n: number } | null>(null)
  const [ghost, setGhost] = useState<null | { x: number; y: number }>(null)
  const [hover, setHover] = useState(-1)
  const jarRefs = useRef<(HTMLButtonElement | null)[]>([])
  const kbd = useRef(0)
  const placed = counts.reduce((a, b) => a + b, 0)
  const left = coins - placed

  // where it lands
  const max = Math.max(...counts)
  const leaders = jars.filter((_, i) => counts[i] === max)
  const used = counts.filter((c) => c > 0).length
  let pick: string | null = null
  if (placed > 0) {
    if (split) pick = (max >= split.focus && leaders.length === 1) || used === 1 ? leaders[0] : split.id
    else pick = leaders.length === 1 ? leaders[0] : null
  }
  const done = left === 0 && pick !== null
  const leadJar = pick && jars.includes(pick) ? jars.indexOf(pick) : -1
  const splitOn = !!split && pick === split.id

  useEffect(() => onLean(pick), [pick, onLean])
  useEffect(() => jarRefs.current[0]?.focus({ preventScroll: true }), [])

  const add = (j: number) => {
    if (busy || left <= 0) return
    setCounts((c) => c.map((v, i) => (i === j ? v + 1 : v)))
    setDropped({ jar: j, n: counts[j] + 1 })
    buzz(7)
  }
  const remove = (j: number) => {
    if (busy || counts[j] <= 0) return
    setCounts((c) => c.map((v, i) => (i === j ? v - 1 : v)))
    setDropped(null)
  }

  const hit = (x: number, y: number) =>
    jarRefs.current.findIndex((el) => {
      if (!el) return false
      const r = el.getBoundingClientRect()
      return x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 16 && y <= r.bottom + 6
    })
  const trayDrag = usePointerDrag({
    onStart: (i) => {
      if (busy || left <= 0) return false
      setGhost({ x: i.x, y: i.y })
    },
    onMove: (i) => {
      setGhost({ x: i.x, y: i.y })
      setHover(hit(i.x, i.y))
    },
    onEnd: (i, cancelled) => {
      const j = cancelled ? -1 : hit(i.x, i.y)
      setGhost(null)
      setHover(-1)
      if (j >= 0) add(j)
    },
  })

  const onJarKey = (j: number) => (e: React.KeyboardEvent) => {
    if (busy) return
    const k = e.key
    if (k === 'ArrowRight' || k === 'ArrowLeft') jarRefs.current[(j + (k === 'ArrowRight' ? 1 : jars.length - 1)) % jars.length]?.focus()
    else if (k === ' ' || k === 'ArrowUp' || k === '+' || k === '=') {
      kbd.current = performance.now()
      add(j)
    }
    else if (k === 'ArrowDown' || k === 'Backspace' || k === 'Delete' || k === '-') remove(j)
    else if (k === 'Enter') {
      kbd.current = performance.now()
      if (done && pick) commit(pick)
      else add(j)
    } else return
    e.preventDefault()
  }

  const Coin = unit === 'rupee' ? RupeeCoin : TimeBlock

  return (
    <div>
      {/* the tray */}
      <div className="flex items-center gap-3 rounded-2xl border border-cream/10 bg-ink/45 px-3 py-2.5">
        <div
          onPointerDown={trayDrag.onPointerDown}
          className={`act-touch-none relative flex h-10 min-w-0 flex-1 items-center ${left > 0 ? 'cursor-grab active:cursor-grabbing' : ''}`}
          aria-hidden
          data-coin-tray
        >
          {Array.from({ length: left }).map((_, i) => (
            <span key={i} className="-ml-2 first:ml-0" style={{ zIndex: left - i }}>
              <Coin size="tray" />
            </span>
          ))}
          {left === 0 && <span className="text-[12.5px] text-cream/45">All placed. Move one with − if you change your mind.</span>}
        </div>
        <StepTag>
          {left} / {coins} LEFT
        </StepTag>
      </div>

      {/* the jars */}
      <div role="group" aria-label="Jars" className={`mt-3 grid gap-2.5 ${jars.length === 2 ? 'grid-cols-2' : jars.length === 3 ? 'grid-cols-3' : 'grid-cols-4'} max-sm:gap-1.5`}>
        {jars.map((id, j) => {
          const lead = j === leadJar
          const glow = lead || (splitOn && counts[j] > 0)
          const c = counts[j]
          return (
            <div key={id} className="flex min-w-0 flex-col items-center">
              <button
                ref={(el) => {
                  jarRefs.current[j] = el
                }}
                type="button"
                data-jar={id}
                aria-label={`${env.opt(id).label}: ${c} of ${coins}`}
                onClick={(e) => {
                  // keyboard activation is handled in onKeyDown
                  if (e.detail === 0 && performance.now() - kbd.current < 700) return
                  add(j)
                }}
                onKeyDown={onJarKey(j)}
                className={`group relative flex w-full flex-col items-center rounded-2xl p-1.5 pb-2 text-center transition-colors ${hover === j ? 'bg-cream/10' : 'hover:bg-cream/[0.05]'}`}
              >
                <span
                  className={`relative block h-[128px] w-full max-w-[124px] overflow-hidden rounded-t-lg rounded-b-[26px] border-2 bg-gradient-to-b from-cream/[0.03] to-cream/[0.09] transition-[border-color,box-shadow] compact:h-[112px] ${glow ? 'act-glow' : ''}`}
                  style={{ borderColor: glow ? (splitOn ? '#ffd166' : env.accent) : hover === j ? tint(env.accent, 0.7) : 'rgba(255,244,230,0.18)' }}
                >
                  <span className="absolute inset-x-0 top-0 h-2 bg-cream/15" />
                  <span className="absolute top-3 left-0 h-[70%] w-2 rounded-r-full bg-cream/10" />
                  {Array.from({ length: c }).map((_, k) => (
                    <span
                      key={k}
                      className={`absolute left-1/2 -translate-x-1/2 ${dropped && dropped.jar === j && dropped.n === k + 1 ? 'act-drop' : ''}`}
                      style={{ bottom: 6 + k * (unit === 'rupee' ? 11 : 12.5) }}
                    >
                      <Coin size="jar" />
                    </span>
                  ))}
                  <span className="absolute top-3 right-2 font-mono text-[15px] font-bold tabular-nums" style={{ color: glow ? (splitOn ? '#ffd166' : env.accent) : 'rgba(255,244,230,0.55)' }}>
                    {c}
                  </span>
                </span>
                <span className="mt-2 flex items-center gap-1 font-mono text-[10px] font-bold text-cream/45">
                  <Glyph name={env.glyph(id)} className="h-3.5 w-3.5" />
                  {env.num(id)}
                </span>
                <span className="mt-0.5 line-clamp-4 text-[12px] leading-snug font-semibold text-cream/85 compact:text-[11.5px]">{env.opt(id).label}</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-jar-remove={id}
                disabled={c === 0}
                onClick={() => remove(j)}
                aria-label={`Take one out of ${env.opt(id).label}`}
                className="mt-1 grid h-9 w-14 place-items-center rounded-lg border border-cream/12 text-[18px] leading-none text-cream/60 hover:bg-cream/10 disabled:opacity-25"
              >
                −
              </button>
            </div>
          )
        })}
      </div>

      {split && (
        <div
          className={`mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-[12px] leading-snug transition-colors ${
            splitOn ? 'border-gold/40 bg-gold/10 text-gold' : 'border-cream/10 text-cream/55'
          }`}
        >
          <Glyph name={env.glyph(split.id)} className="mt-px h-4 w-4 shrink-0" />
          <span>
            {split.focus} or more in one jar is focus. Spread them and it becomes: <b className="font-semibold">“{env.opt(split.id).label}”</b>
          </span>
        </div>
      )}
      {!split && placed > 0 && leaders.length > 1 && <div className="mt-3 text-[12px] text-gold">Tied. Move a coin to break it.</div>}

      <DecisionFooter
        env={env}
        id={pick}
        ready={done && !busy}
        onCommit={() => pick && commit(pick)}
        label={done ? 'YOUR CALL' : 'SO FAR'}
        placeholder={unit === 'rupee' ? 'Tap a jar, or drag a coin into one.' : 'Tap a jar, or drag a block into one.'}
        commitLabel={left > 0 ? `Place ${left} more` : 'Lock it in'}
      />

      {ghost &&
        createPortal(
          <span className="pointer-events-none fixed z-[90] -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_10px_14px_rgba(0,0,0,0.5)]" style={{ left: ghost.x, top: ghost.y }}>
            <Coin size="tray" />
          </span>,
          document.body,
        )}
    </div>
  )
}

function RupeeCoin({ size }: { size: 'tray' | 'jar' }) {
  if (size === 'jar')
    return (
      <span
        className="block h-[13px] w-[64px] rounded-[50%] compact:w-[54px]"
        style={{ background: 'radial-gradient(ellipse at 50% 35%, #ffe7a3, #ffd166 45%, #d9a441)', boxShadow: '0 3px 0 #a8792b, inset 0 0 0 1px rgba(255,255,255,0.35)' }}
      />
    )
  return (
    <span
      className="grid h-9 w-9 place-items-center rounded-full font-mono text-[15px] font-black text-[#7a5414]"
      style={{ background: 'radial-gradient(circle at 35% 30%, #fff1c1, #ffd166 50%, #d9a441)', boxShadow: '0 3px 0 #a8792b, 0 6px 14px -4px rgba(0,0,0,.6), inset 0 0 0 2px rgba(255,255,255,.35)' }}
    >
      ₹
    </span>
  )
}

function TimeBlock({ size }: { size: 'tray' | 'jar' }) {
  if (size === 'jar')
    return <span className="block h-[10px] w-[60px] rounded-[4px] compact:w-[52px]" style={{ background: 'linear-gradient(180deg, #8ff0e6, #4fd1c5)', boxShadow: '0 2.5px 0 #2a8f86' }} />
  return (
    <span
      className="grid h-9 w-9 place-items-center rounded-lg text-[#0e4a45]"
      style={{ background: 'linear-gradient(180deg, #a5f5ec, #4fd1c5)', boxShadow: '0 3px 0 #2a8f86, 0 6px 14px -4px rgba(0,0,0,.6)' }}
    >
      <Glyph name="clock" className="h-5 w-5" strokeWidth={2.2} />
    </span>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { buzz, clamp, DecisionFooter, Num, StepTag, tint, usePointerDrag } from './kit'
import { Glyph, type GlyphName } from './glyphs'
import type { MechanicProps } from './types'

/** Neutral work that lands on anyone's desk (no story words, so it survives a card rewrite). */
const ITEMS: { t: string; g: GlyphName; w: string }[] = [
  { t: 'Design review', g: 'pen', w: '2 h' },
  { t: 'Invoice to approve', g: 'rupee', w: '1 day' },
  { t: 'Candidate to meet', g: 'person', w: '3 days' },
  { t: 'Bug report', g: 'bug', w: '5 h' },
  { t: 'Vendor quote', g: 'doc', w: '2 days' },
  { t: 'Leave request', g: 'calendar', w: '1 day' },
  { t: 'Weekly numbers', g: 'bars', w: '4 h' },
  { t: 'Customer email', g: 'mail', w: '6 h' },
]

const FLY_MS = 260

/**
 * Triage: work items pile up; drag each one into a bin (or tap a bin). The bins are the card's options and
 * the bin you used most is your habit (a tie goes to the one you used last).
 */
export function Triage({ env, config, commit, busy, onLean }: MechanicProps<'triage'>) {
  const bins = config.bins ?? env.card.options.map((o) => o.id)
  const items = ITEMS.slice(0, clamp(config.items, 3, ITEMS.length))
  const [sorted, setSorted] = useState<string[]>([])
  const [drag, setDrag] = useState<{ dx: number; dy: number; over: string | null } | null>(null)
  const [fly, setFly] = useState<{ x: number; y: number } | null>(null)
  const [focus, setFocus] = useState(0)
  const binRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const cardRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const kbd = useRef(0)

  const idx = sorted.length
  const done = idx >= items.length
  const counts = bins.map((b) => sorted.filter((x) => x === b).length)
  const leader = useMemo(() => {
    if (!sorted.length) return null
    const max = Math.max(...bins.map((b) => sorted.filter((x) => x === b).length))
    const tied = bins.filter((b) => sorted.filter((x) => x === b).length === max)
    if (tied.length === 1) return tied[0]
    for (let i = sorted.length - 1; i >= 0; i--) if (tied.includes(sorted[i])) return sorted[i]
    return tied[0]
  }, [sorted, bins])

  useEffect(() => onLean(leader), [leader, onLean])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    if (done) rootRef.current?.querySelector<HTMLButtonElement>('[data-activity-commit]')?.focus({ preventScroll: true })
  }, [done])

  const hit = (x: number, y: number) => {
    for (const b of bins) {
      const r = binRefs.current[b]?.getBoundingClientRect()
      if (r && x >= r.left - 10 && x <= r.right + 10 && y >= r.top - 14 && y <= r.bottom + 10) return b
    }
    return null
  }

  const place = (bin: string, from?: { dx: number; dy: number }) => {
    if (busy || done || fly) return
    buzz(8)
    const card = cardRef.current?.getBoundingClientRect()
    const target = binRefs.current[bin]?.getBoundingClientRect()
    setDrag(null)
    if (env.reduced || !card || !target) {
      setSorted((s) => [...s, bin])
      return
    }
    // where the card sits without the drag offset, to the bin's centre
    const cx = card.left + card.width / 2 - (from?.dx ?? 0)
    const cy = card.top + card.height / 2 - (from?.dy ?? 0)
    setFly({ x: target.left + target.width / 2 - cx, y: target.top + target.height / 2 - cy })
    timer.current = window.setTimeout(() => {
      setSorted((s) => [...s, bin])
      setFly(null)
    }, FLY_MS)
  }

  const undo = () => {
    if (busy || fly || !sorted.length) return
    setSorted((s) => s.slice(0, -1))
  }

  const dnd = usePointerDrag({
    onStart: () => {
      if (busy || done || fly) return false
    },
    onMove: (i) => setDrag({ dx: i.dx, dy: i.dy, over: hit(i.x, i.y) }),
    onEnd: (i, cancelled) => {
      const over = cancelled ? null : hit(i.x, i.y)
      if (over) place(over, { dx: i.dx, dy: i.dy })
      else setDrag(null)
    },
  })

  const onKey = (k: number) => (e: React.KeyboardEvent) => {
    if (busy) return
    const go = (j: number) => {
      const n = (j + bins.length) % bins.length
      setFocus(n)
      binRefs.current[bins[n]]?.focus()
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') go(k + 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') go(k - 1)
    else if (e.key === 'Backspace') undo()
    else if (e.key === 'Enter' || e.key === ' ') {
      kbd.current = performance.now()
      if (done) {
        if (e.key === 'Enter' && leader) commit(leader)
      } else place(bins[k])
    } else return
    e.preventDefault()
  }

  const item = items[Math.min(idx, items.length - 1)]
  const cardStyle: React.CSSProperties = fly
    ? {
        transform: `translate(${fly.x}px, ${fly.y}px) scale(0.22) rotate(8deg)`,
        opacity: 0,
        transition: `transform ${FLY_MS}ms cubic-bezier(.5,0,.75,0), opacity ${FLY_MS}ms ease-in`,
      }
    : drag
      ? { transform: `translate(${drag.dx}px, ${drag.dy}px) rotate(${clamp(drag.dx / 18, -10, 10)}deg) scale(1.03)`, transition: 'none' }
      : { transform: 'none', transition: env.reduced ? 'none' : 'transform 220ms cubic-bezier(.2,1.3,.4,1)' }

  const cols = bins.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : bins.length === 2 ? 'grid-cols-2' : 'grid-cols-3'

  return (
    <div ref={rootRef}>
      {/* the pile */}
      <div className="relative mx-auto flex min-h-[118px] max-w-[320px] items-end justify-center pb-2">
        {done ? (
          <div className="act-pop flex flex-col items-center gap-1 py-4 text-center">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-good/15 text-good">
              <Glyph name="check" className="h-6 w-6" strokeWidth={2.4} />
            </span>
            <span className="font-mono text-[10.5px] font-bold tracking-[0.2em] text-cream/60">ALL {items.length} SORTED</span>
          </div>
        ) : (
          <>
            {items.length - idx > 2 && <Paper depth={2} />}
            {items.length - idx > 1 && <Paper depth={1} />}
            {/* the pop-in lives on a wrapper: a finished CSS animation would otherwise pin the drag transform */}
            <div key={idx} className="act-pop relative w-full" style={drag || fly ? { zIndex: 5 } : undefined}>
            <div
              ref={cardRef}
              data-triage-item={idx}
              onPointerDown={dnd.onPointerDown}
              className="act-touch-none relative w-full cursor-grab rounded-2xl bg-cream px-4 py-3 text-ink shadow-[0_14px_30px_-12px_rgba(0,0,0,.8)] active:cursor-grabbing"
              style={cardStyle}
            >
              <span className="absolute inset-y-3 left-0 w-1 rounded-r-full" style={{ background: env.accent }} />
              <div className="flex items-center justify-between gap-2 font-mono text-[9.5px] font-bold tracking-[0.16em] text-ink/45">
                <span>
                  {idx + 1} OF {items.length}
                </span>
                <span>WAITING {item.w.toUpperCase()}</span>
              </div>
              <div className="mt-1.5 flex items-center gap-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink/8 text-ink/80">
                  <Glyph name={item.g} className="h-5 w-5" strokeWidth={2} />
                </span>
                <span className="text-[17px] leading-tight font-semibold">{item.t}</span>
                <span className="ml-auto text-ink/25">
                  <Glyph name="grip" className="h-5 w-5" strokeWidth={3} />
                </span>
              </div>
            </div>
            </div>
          </>
        )}
      </div>

      <div className="mb-2 flex items-center justify-between gap-2">
        <StepTag>{done ? 'YOUR HABIT' : `${items.length - idx} LEFT`}</StepTag>
        <button
          type="button"
          data-triage-undo
          onClick={undo}
          disabled={!sorted.length || busy || !!fly}
          className="flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold text-cream/70 transition-colors enabled:hover:bg-cream/8 enabled:hover:text-cream disabled:opacity-30"
        >
          <Glyph name="undo" className="h-4 w-4" /> Undo
        </button>
      </div>

      {/* the bins (= the options) */}
      <div role="group" aria-label="Bins" className={`grid gap-2 ${cols}`}>
        {bins.map((b, k) => {
          const n = counts[k]
          const over = drag?.over === b
          const lead = leader === b
          const mine = sorted.map((x, i) => (x === b ? i : -1)).filter((i) => i >= 0)
          return (
            <button
              key={b}
              ref={(el) => {
                binRefs.current[b] = el
              }}
              type="button"
              data-bin={b}
              tabIndex={k === focus ? 0 : -1}
              aria-label={`${env.num(b)}. ${env.opt(b).label}. ${n} so far`}
              onFocus={() => setFocus(k)}
              onKeyDown={onKey(k)}
              onClick={(e) => {
                if (e.detail === 0 && performance.now() - kbd.current < 700) return
                setFocus(k)
                if (!done) place(b)
              }}
              className={`relative flex min-h-[136px] min-w-0 flex-col rounded-2xl border-2 p-2.5 text-left transition-[transform,background-color,border-color] duration-150 ${lead && done ? 'act-glow' : ''}`}
              style={{
                borderColor: over ? env.accent : lead ? tint(env.accent, 0.6) : 'rgba(255,244,230,.12)',
                background: over ? tint(env.accent, 0.18) : lead ? tint(env.accent, 0.08) : 'rgba(255,244,230,.035)',
                transform: over ? 'scale(1.04)' : undefined,
              }}
            >
              <span className="flex items-center justify-between gap-1">
                <span className="flex items-center gap-1.5" style={{ color: env.accent }}>
                  <Glyph name={env.glyph(b)} className="h-5 w-5" />
                  <Num n={env.num(b)} className="h-5 w-5 text-[10px]" />
                </span>
                <span key={n} className={`font-mono text-[20px] leading-none font-black ${n ? 'act-bump text-cream' : 'text-cream/25'}`}>
                  {n}
                </span>
              </span>
              <span className="mt-1.5 line-clamp-4 text-[12px] leading-snug font-semibold text-cream/85">{env.opt(b).label}</span>
              <span className="mt-auto flex flex-wrap gap-1 pt-2" aria-hidden>
                {mine.map((i) => (
                  <span key={i} className="act-drop grid h-5 w-5 place-items-center rounded-md bg-cream text-ink/70">
                    <Glyph name={items[i].g} className="h-3 w-3" strokeWidth={2.4} />
                  </span>
                ))}
              </span>
            </button>
          )
        })}
      </div>

      <DecisionFooter
        env={env}
        id={leader}
        ready={done && !busy}
        onCommit={() => leader && commit(leader)}
        label={done ? 'YOUR HABIT' : 'SO FAR'}
        placeholder="Drag the top item into a bin, or tap a bin."
        commitLabel={done ? 'Lock it in' : `Sort ${items.length - idx} more`}
      />
    </div>
  )
}

function Paper({ depth }: { depth: 1 | 2 }) {
  return (
    <span
      aria-hidden
      className="absolute inset-x-0 bottom-2 h-[70px] rounded-2xl bg-cream/80"
      style={{ transform: `translateY(${depth * 7}px) scale(${1 - depth * 0.045})`, opacity: depth === 1 ? 0.45 : 0.22 }}
    />
  )
}

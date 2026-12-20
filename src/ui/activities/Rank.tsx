import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { buzz, DecisionFooter, usePointerDrag } from './kit'
import { Glyph } from './glyphs'
import type { MechanicProps } from './types'

const GAP = 8

/**
 * Rank: drag the options into priority order (handle on touch, whole row with a mouse, ↑/↓ on a focused row).
 * The one on top is the decision.
 */
export function Rank({ env, commit, busy, onLean }: MechanicProps<'rank'>) {
  const [order, setOrder] = useState<string[]>(() => env.card.options.map((o) => o.id))
  const [touched, setTouched] = useState(false)
  const [drops, setDrops] = useState(0)
  const [drag, setDrag] = useState<null | { id: string; from: number; to: number; dy: number; heights: number[] }>(null)
  const rows = useRef<Record<string, HTMLLIElement | null>>({})
  const focusAfter = useRef<string | null>(null)
  const flip = useRef<null | { id: string; top: number }>(null)
  const top = order[0]

  useEffect(() => onLean(touched ? top : null), [top, touched, onLean])
  useEffect(() => rows.current[order[0]]?.focus({ preventScroll: true }), []) // eslint-disable-line react-hooks/exhaustive-deps

  // keep keyboard focus on the row that moved; slide a dropped row from where it was let go
  useLayoutEffect(() => {
    if (focusAfter.current) {
      rows.current[focusAfter.current]?.focus({ preventScroll: true })
      focusAfter.current = null
    }
    const f = flip.current
    if (f) {
      flip.current = null
      const el = rows.current[f.id]
      if (el && !env.reduced) {
        const now = el.getBoundingClientRect().top
        el.style.transition = 'none'
        el.style.transform = `translateY(${f.top - now}px)`
        requestAnimationFrame(() => {
          el.style.transition = 'transform .22s cubic-bezier(.2,1.2,.4,1)'
          el.style.transform = ''
        })
      }
    }
  }, [order, drops, env.reduced])

  const move = (id: string, d: number) => {
    const i = order.indexOf(id)
    const j = i + d
    if (busy || j < 0 || j >= order.length) return
    const next = [...order]
    next.splice(i, 1)
    next.splice(j, 0, id)
    focusAfter.current = id
    setOrder(next)
    setTouched(true)
    buzz(6)
  }

  const targetIndex = (from: number, dy: number, heights: number[]) => {
    const tops: number[] = []
    let acc = 0
    for (const h of heights) {
      tops.push(acc)
      acc += h + GAP
    }
    const c = tops[from] + dy + heights[from] / 2
    let to = 0
    heights.forEach((h, j) => {
      if (j !== from && tops[j] + h / 2 < c) to++
    })
    return to
  }

  const dragRef = useRef<typeof drag>(null)
  const setDragBoth = (d: typeof drag) => {
    dragRef.current = d
    setDrag(d)
  }
  const dnd = usePointerDrag({
    onStart: (_p, e) => {
      if (busy) return false
      const id = (e.currentTarget as HTMLElement).dataset.rankItem
      if (!id) return false
      // on touch only the handle drags (the rest of the row still scrolls the page)
      if (e.pointerType === 'touch' && !(e.target as HTMLElement).closest('[data-rank-handle]')) return false
      const heights = order.map((x) => rows.current[x]?.offsetHeight ?? 60)
      const from = order.indexOf(id)
      setDragBoth({ id, from, to: from, dy: 0, heights })
    },
    onMove: (p) => {
      const d = dragRef.current
      if (!d) return
      const to = targetIndex(d.from, p.dy, d.heights)
      if (to !== d.to) buzz(5)
      setDragBoth({ ...d, dy: p.dy, to })
    },
    onEnd: () => {
      const d = dragRef.current
      if (!d) return
      const el = rows.current[d.id]
      if (el) flip.current = { id: d.id, top: el.getBoundingClientRect().top }
      if (d.to !== d.from) {
        const next = [...order]
        next.splice(d.from, 1)
        next.splice(d.to, 0, d.id)
        setOrder(next)
        setTouched(true)
      }
      setDrops((x) => x + 1)
      setDragBoth(null)
    },
  })

  const shiftFor = (i: number) => {
    if (!drag) return 0
    const h = drag.heights[drag.from] + GAP
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return -h
    if (drag.from > drag.to && i >= drag.to && i < drag.from) return h
    return 0
  }

  return (
    <div>
      <ol className="relative space-y-2" aria-label="Priorities, most important first">
        {order.map((id, i) => {
          const o = env.opt(id)
          const dragging = drag?.id === id
          const slot = drag ? (dragging ? drag.to : i + (shiftFor(i) > 0 ? 1 : shiftFor(i) < 0 ? -1 : 0)) : i
          const isTop = slot === 0
          return (
            <li
              key={id}
              ref={(el) => {
                rows.current[id] = el
              }}
              tabIndex={0}
              data-rank-item={id}
              aria-label={`${i + 1}. ${o.label}`}
              onPointerDown={dnd.onPointerDown}
              onKeyDown={(e) => {
                if (busy) return
                if (e.key === 'ArrowUp') move(id, -1)
                else if (e.key === 'ArrowDown') move(id, 1)
                else if (e.key === 'Enter' && touched) commit(top)
                else return
                e.preventDefault()
              }}
              className={`relative flex items-stretch gap-3 rounded-2xl border p-2.5 pr-1 outline-none select-none sm:cursor-grab ${
                dragging ? 'z-10 shadow-[0_24px_50px_-18px_rgba(0,0,0,0.9)]' : ''
              } ${isTop ? 'bg-cream/[0.09]' : 'border-cream/12 bg-cream/[0.04]'} focus-visible:outline-2 focus-visible:outline-gold`}
              style={{
                transform: dragging ? `translateY(${drag!.dy}px) scale(1.02)` : drag ? `translateY(${shiftFor(i)}px)` : undefined,
                transition: dragging || !drag || env.reduced ? 'none' : 'transform .2s cubic-bezier(.2,.9,.3,1)',
                borderColor: isTop ? env.accent : undefined,
              }}
            >
              <span
                className="grid w-11 shrink-0 place-items-center rounded-xl font-display text-[22px] font-black transition-colors"
                style={isTop ? { background: env.accent, color: '#1b1530' } : { background: 'rgba(255,244,230,0.06)', color: 'rgba(255,244,230,0.55)' }}
              >
                {slot + 1}
              </span>
              <span className="min-w-0 flex-1 py-0.5">
                {isTop && <span className="mb-0.5 block font-mono text-[9.5px] font-bold tracking-[0.2em]" style={{ color: env.accent }}>TOP PRIORITY</span>}
                <span className="flex items-start gap-1.5 text-[14px] leading-snug font-semibold">
                  <span className="mt-0.5 shrink-0 text-cream/60">
                    <Glyph name={env.glyph(id)} className="h-4 w-4" />
                  </span>
                  {o.label}
                </span>
                <span className="mt-0.5 line-clamp-2 block text-[12px] leading-snug text-cream/55">{o.preview}</span>
              </span>
              <span data-rank-handle={id} className="act-touch-none grid w-11 shrink-0 cursor-grab place-items-center rounded-xl text-cream/45 active:cursor-grabbing" aria-hidden>
                <Glyph name="grip" className="h-6 w-6" strokeWidth={3} />
              </span>
            </li>
          )
        })}
      </ol>

      <DecisionFooter
        env={env}
        id={touched ? top : null}
        ready={touched && !busy && !drag}
        onCommit={() => commit(top)}
        label="YOUR MOVE"
        placeholder="Drag a row by its handle. Whatever ends up on top is your move."
        commitLabel="Lock the order"
      />
    </div>
  )
}

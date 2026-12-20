import './activities.css'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useIsTouch } from '../touch'
import { Glyph, type GlyphName } from './glyphs'
import { buzz, clamp, tint, useReducedMotion, usePointerDrag } from './kit'

/** A picture for each evening (by id; unknown ones get the moon). */
const EVENING_GLYPH: Record<string, GlyphName> = {
  'cook-sleep': 'pot',
  'call-home': 'phone',
  'lake-run': 'shoe',
  gym: 'dumbbell',
  'grind-3am': 'laptop',
  doomscroll: 'tv',
  cigarette: 'smoke',
  'indiranagar-night': 'music',
  'roommate-chai': 'cup',
  'founder-meetup': 'people',
  'read-learn': 'book',
  'biryani-binge': 'bowl',
  journal: 'pen',
  'parents-dinner': 'home',
  'villa-site': 'building',
  'team-celebrate': 'party',
  'call-mentor': 'bulb',
}

export interface EveningItem {
  id: string
  title: string
  blurb: string
  chips: ReactNode
  smoke?: boolean
  out?: boolean
}

const ACCENT = '#b8c6ff'
const SMOKE = '#ff6b81'
// dial geometry (SVG units)
const VW = 300
const VH = 172
const CX = 150
const CY = 160
const R_OUT = 146
const R_IN = 54
const R_BTN = 102

const polar = (deg: number, r: number) => [CX + r * Math.cos((deg * Math.PI) / 180), CY - r * Math.sin((deg * Math.PI) / 180)] as const

function wedge(a0: number, a1: number) {
  const [x0, y0] = polar(a0, R_OUT)
  const [x1, y1] = polar(a1, R_OUT)
  const [x2, y2] = polar(a1, R_IN)
  const [x3, y3] = polar(a0, R_IN)
  return `M${x0} ${y0} A${R_OUT} ${R_OUT} 0 0 1 ${x1} ${y1} L${x2} ${y2} A${R_IN} ${R_IN} 0 0 0 ${x3} ${y3} Z`
}

/**
 * Tonight, as a dial: turn it (drag, tap a wedge, or ← →) and the founder at home walks to that spot;
 * then slide to commit. Digits 1–4 still choose directly (handled by HomeScreen), and the old list is a tap away.
 */
export function EveningDial({
  items,
  onPreview,
  onChoose,
  list,
}: {
  items: EveningItem[]
  onPreview: (id: string | null) => void
  onChoose: (id: string) => void
  /** the plain list of choices, shown when the player asks for it */
  list: ReactNode
}) {
  const reduced = useReducedMotion()
  const touch = useIsTouch()
  const [sel, setSel] = useState<number | null>(null)
  const [asList, setAsList] = useState(false)
  const selRef = useRef<number | null>(null)
  const dial = useRef<HTMLDivElement>(null)
  const btns = useRef<(HTMLButtonElement | null)[]>([])
  const n = items.length
  const span = 180 / Math.max(1, n)
  const angleOf = (k: number) => 180 - (k + 0.5) * span

  const select = (k: number) => {
    if (selRef.current === k) return
    selRef.current = k
    setSel(k)
    onPreview(items[k].id)
    buzz(6)
  }

  const fromPoint = (x: number, y: number) => {
    const r = dial.current?.getBoundingClientRect()
    if (!r) return
    const sx = r.width / VW
    const cx = r.left + CX * sx
    const cy = r.top + CY * (r.height / VH)
    let deg = (Math.atan2(cy - y, x - cx) * 180) / Math.PI
    if (deg < 0) deg = x < cx ? 180 : 0
    select(clamp(Math.floor((180 - deg) / span), 0, n - 1))
  }
  const drag = usePointerDrag({
    onStart: (i) => fromPoint(i.x, i.y),
    onMove: (i) => fromPoint(i.x, i.y),
  })

  const confirm = useRef<(() => void) | null>(null)
  const onKey = (k: number) => (e: React.KeyboardEvent) => {
    const go = (j: number) => {
      const m = clamp(j, 0, n - 1)
      select(m)
      btns.current[m]?.focus()
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') go((sel ?? k - 1) + 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') go((sel ?? k + 1) - 1)
    else if (e.key === ' ') select(k)
    else if (e.key === 'Enter') {
      // stop here: committing now must not also reach the screen's own Enter handler
      e.stopPropagation()
      if (sel === k) confirm.current?.()
      else select(k)
    } else return
    e.preventDefault()
  }

  const item = sel === null ? null : items[sel]
  const needle = sel === null ? 90 : angleOf(sel)
  const col = item?.smoke ? SMOKE : ACCENT

  if (asList)
    return (
      <div>
        <ListToggle asList onClick={() => setAsList(false)} />
        {list}
      </div>
    )

  return (
    <div data-evening-dial>
      <div className="flex items-center justify-between gap-2">
        <div className="font-mono text-[10px] font-bold tracking-[0.22em] text-cream/45">TURN THE DIAL · THE NIGHT IS SHORT</div>
        <ListToggle asList={false} onClick={() => setAsList(true)} />
      </div>

      {/* the dial */}
      <div
        ref={dial}
        onPointerDown={drag.onPointerDown}
        className="act-touch-none relative mx-auto mt-1 w-full max-w-[330px] cursor-pointer select-none"
        style={{ aspectRatio: `${VW} / ${VH}` }}
      >
        <svg viewBox={`0 0 ${VW} ${VH}`} className="absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            <radialGradient id="eve-glow" cx="50%" cy="100%" r="90%">
              <stop offset="0%" stopColor="#7d95e6" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#7d95e6" stopOpacity="0" />
            </radialGradient>
          </defs>
          <path d={wedge(180, 0)} fill="url(#eve-glow)" />
          {items.map((it, k) => {
            const a0 = 180 - k * span
            const on = sel === k
            const c = it.smoke ? SMOKE : ACCENT
            return (
              <path
                key={it.id}
                d={wedge(a0 - 0.8, a0 - span + 0.8)}
                fill={on ? tint(c, 0.3) : it.smoke ? tint(SMOKE, 0.07) : 'rgba(255,244,230,0.045)'}
                stroke={on ? c : 'rgba(255,244,230,0.12)'}
                strokeWidth={on ? 2 : 1}
                style={{ transition: reduced ? 'none' : 'fill .2s, stroke .2s' }}
              />
            )
          })}
          {/* ticks */}
          {Array.from({ length: 19 }, (_, i) => {
            const [x0, y0] = polar(i * 10, R_OUT - 2)
            const [x1, y1] = polar(i * 10, R_OUT - (i % 3 === 0 ? 10 : 6))
            return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke="rgba(255,244,230,.22)" strokeWidth="1.2" />
          })}
          {/* needle */}
          <g
            style={{
              transform: `rotate(${90 - needle}deg)`,
              transformOrigin: `${CX}px ${CY}px`,
              transition: reduced ? 'none' : 'transform .45s cubic-bezier(.2,1.4,.4,1)',
            }}
          >
            <path d={`M${CX - 4} ${CY} L${CX} ${CY - R_IN - 26} L${CX + 4} ${CY} Z`} fill={sel === null ? 'rgba(255,244,230,.35)' : col} />
          </g>
          <circle cx={CX} cy={CY} r="26" fill="#1b1530" stroke="rgba(255,244,230,.2)" />
        </svg>
        <span className="pointer-events-none absolute left-1/2 grid h-[30px] w-[30px] -translate-x-1/2 place-items-center text-[#b8c6ff]" style={{ top: `${((CY - 15) / VH) * 100}%` }}>
          <Glyph name="moon" className="h-4 w-4" />
        </span>

        <div role="radiogroup" aria-label="Tonight">
          {items.map((it, k) => {
            const [x, y] = polar(angleOf(k), R_BTN)
            const on = sel === k
            const c = it.smoke ? SMOKE : ACCENT
            return (
              <button
                key={it.id}
                ref={(el) => {
                  btns.current[k] = el
                }}
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={on || (sel === null && k === 0) ? 0 : -1}
                data-evening={it.id}
                onClick={(e) => {
                  if (e.detail === 0) select(k)
                }}
                onKeyDown={onKey(k)}
                className={`absolute grid h-[54px] w-[54px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 transition-[transform,background-color,border-color] duration-200 ${on ? 'scale-110' : ''}`}
                style={{
                  left: `${(x / VW) * 100}%`,
                  top: `${(y / VH) * 100}%`,
                  borderColor: on ? c : 'rgba(255,244,230,.16)',
                  background: on ? c : '#221a3a',
                  color: on ? '#1b1530' : it.smoke ? SMOKE : 'rgba(255,244,230,.85)',
                  boxShadow: on ? `0 0 0 6px ${tint(c, 0.18)}` : '0 6px 14px -6px rgba(0,0,0,.8)',
                }}
              >
                <span
                  className="absolute -top-1.5 -right-1.5 grid h-5 w-5 place-items-center rounded-full font-mono text-[10px] font-black"
                  style={{ background: on ? '#1b1530' : '#3a3156', color: on ? c : 'rgba(255,244,230,.75)' }}
                >
                  {k + 1}
                </span>
                <Glyph name={EVENING_GLYPH[it.id] ?? 'moon'} className="h-6 w-6" strokeWidth={2} />
                <span className="sr-only">{it.title}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* what the needle points at */}
      <div className="mt-2 min-h-[92px]">
        {item ? (
          <div key={item.id} className="act-pop rounded-2xl border px-3.5 py-3" style={{ borderColor: tint(col, 0.35), background: item.smoke ? tint(SMOKE, 0.06) : 'rgba(255,244,230,.04)' }} aria-live="polite">
            <div className="text-[15px] leading-snug font-semibold">{item.title}</div>
            <div className="mt-0.5 text-[12.5px] leading-snug text-cream/60">{item.blurb}</div>
            <div className="mt-2">{item.chips}</div>
          </div>
        ) : (
          <div className="flex min-h-[92px] items-center justify-center rounded-2xl border border-dashed border-cream/15 px-4 text-center text-[12.5px] text-cream/45">
            {touch ? 'Turn the dial or tap a circle to see where tonight goes.' : 'Turn the dial (drag, click, or ← →) to see where tonight goes.'}
          </div>
        )}
      </div>

      <SlideConfirm
        key={item?.id ?? 'none'}
        disabled={!item}
        tone={item?.smoke ? 'bad' : 'cream'}
        label={!item ? 'Pick something first' : item.smoke ? 'Slide to step out for one' : item.out ? 'Slide to head out' : 'Slide to settle in'}
        aria={item ? `Commit to tonight: ${item.title}` : 'Pick something first'}
        reduced={reduced}
        bind={(fn) => (confirm.current = fn)}
        onConfirm={() => item && onChoose(item.id)}
      />
    </div>
  )
}

function ListToggle({ asList, onClick }: { asList: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      data-evening-list
      aria-expanded={asList}
      onClick={onClick}
      className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-cream/12 px-2.5 text-[11.5px] font-semibold text-cream/60 transition-colors hover:border-cream/30 hover:text-cream ${asList ? 'mb-2 ml-auto' : ''}`}
    >
      <Glyph name={asList ? 'moon' : 'list'} className="h-3.5 w-3.5" />
      {asList ? 'Back to the dial' : 'Show as a list'}
    </button>
  )
}

const KNOB = 52

/** Slide the knob all the way to commit (Enter or Space on the knob does the same). */
export function SlideConfirm({
  label,
  aria,
  disabled,
  tone = 'cream',
  reduced,
  onConfirm,
  bind,
}: {
  label: string
  aria: string
  disabled: boolean
  tone?: 'cream' | 'bad'
  reduced: boolean
  onConfirm: () => void
  /** receives the "finish" function so a keyboard shortcut elsewhere can trigger it */
  bind?: (fn: () => void) => void
}) {
  const track = useRef<HTMLDivElement>(null)
  const [x, setX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [nudge, setNudge] = useState(0)
  const done = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const c = tone === 'bad' ? '#ff6b81' : '#fff4e6'

  const finish = () => {
    if (disabled || done.current) return
    done.current = true
    setX(1)
    buzz(18)
    timer.current = window.setTimeout(onConfirm, reduced ? 120 : 380)
  }
  useEffect(() => {
    bind?.(finish)
  })
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const width = () => Math.max(1, (track.current?.clientWidth ?? 300) - KNOB - 8)
  const drag = usePointerDrag({
    onStart: () => {
      if (disabled || done.current) return false
      setDragging(true)
    },
    onMove: (i) => setX(clamp(i.dx / width(), 0, 1)),
    onEnd: (i, cancelled) => {
      setDragging(false)
      const f = clamp(i.dx / width(), 0, 1)
      if (!cancelled && f > 0.8) finish()
      else {
        setX(0)
        if (f < 0.05) setNudge((v) => v + 1)
      }
    },
  })

  return (
    <div
      ref={track}
      className={`relative mt-3 h-[60px] overflow-hidden rounded-full border transition-opacity ${disabled ? 'opacity-40' : ''}`}
      style={{ borderColor: tint(c, 0.35), background: tint(c, 0.06) }}
    >
      <span
        className="absolute inset-y-0 left-0 rounded-full"
        style={{
          width: `calc(${KNOB + 8}px + (100% - ${KNOB + 8}px) * ${x})`,
          background: tint(c, 0.22),
          transition: dragging || reduced ? 'none' : 'width .3s cubic-bezier(.2,1,.3,1)',
        }}
      />
      <span className={`pointer-events-none absolute inset-0 flex items-center justify-center pl-12 text-[13.5px] font-semibold ${disabled ? '' : 'act-sheen'}`} style={{ color: tint(c, 0.85) }}>
        {label} <span className="ml-1.5" aria-hidden>»</span>
      </span>
      <button
        type="button"
        data-evening-commit
        aria-label={aria}
        aria-disabled={disabled}
        onPointerDown={drag.onPointerDown}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            e.stopPropagation()
            finish()
          }
        }}
        onClick={(e) => {
          if (e.detail === 0) finish()
        }}
        className="act-touch-none absolute top-1 grid place-items-center rounded-full text-ink shadow-[0_6px_16px_-6px_rgba(0,0,0,.8)]"
        style={{
          width: KNOB,
          height: KNOB,
          background: c,
          left: `calc(4px + (100% - ${KNOB + 8}px) * ${x})`,
          transition: dragging || reduced ? 'none' : 'left .3s cubic-bezier(.2,1,.3,1)',
        }}
      >
        <span key={nudge} className={nudge && !reduced ? 'act-nudge-x' : ''} style={nudge ? { animationDelay: '0s', animationIterationCount: 1 } : undefined}>
          <Glyph name={x >= 1 ? 'check' : 'moon'} className="h-6 w-6" strokeWidth={2.2} />
        </span>
      </button>
    </div>
  )
}

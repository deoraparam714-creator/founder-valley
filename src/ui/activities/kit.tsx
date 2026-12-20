import { useCallback, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import type { ActivityEnv } from './types'
import { DeltaChips, hiddenChips } from './chips'
import { Glyph } from './glyphs'

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// ---------------------------------------------------------------- reduced motion

const RM = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
export function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      RM?.addEventListener?.('change', cb)
      return () => RM?.removeEventListener?.('change', cb)
    },
    () => !!RM?.matches,
    () => false,
  )
}

/** A tiny tick on phones that support it (zone changes, drops, commits). */
export function buzz(ms = 8) {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches) navigator.vibrate(ms)
  } catch {
    /* not allowed here */
  }
}

// ---------------------------------------------------------------- pointer drag

export interface DragInfo {
  x: number
  y: number
  dx: number
  dy: number
  /** px per ms over the last ~100 ms */
  vx: number
  vy: number
  type: string
}

/**
 * Pointer-event drag (mouse, touch, pen) with capture and release velocity.
 * Spread the returned `onPointerDown` on the element; pair it with a touch-action class.
 * `moved()` tells a click handler whether the pointer travelled (so a drag doesn't also count as a tap).
 */
export function usePointerDrag(handlers: {
  onStart?: (info: DragInfo, e: React.PointerEvent<HTMLElement>) => boolean | void
  onMove?: (info: DragInfo) => void
  onEnd?: (info: DragInfo, cancelled: boolean) => void
}) {
  const h = useRef(handlers)
  h.current = handlers
  const active = useRef<null | { id: number; el: HTMLElement; off: () => void }>(null)
  const travelled = useRef(0)

  useEffect(() => () => active.current?.off(), [])

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (active.current) return
    const x0 = e.clientX
    const y0 = e.clientY
    const samples: [number, number, number][] = [[performance.now(), x0, y0]]
    const info = (x: number, y: number): DragInfo => {
      const now = performance.now()
      while (samples.length > 2 && now - samples[0][0] > 100) samples.shift()
      const [t0, sx, sy] = samples[0]
      const dt = Math.max(1, now - t0)
      return { x, y, dx: x - x0, dy: y - y0, vx: (x - sx) / dt, vy: (y - sy) / dt, type: e.pointerType }
    }
    if (h.current.onStart?.(info(x0, y0), e) === false) return
    travelled.current = 0
    const el = e.currentTarget
    const id = e.pointerId
    try {
      el.setPointerCapture(id)
    } catch {
      /* already released */
    }
    let last = { x: x0, y: y0 }
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return
      samples.push([performance.now(), ev.clientX, ev.clientY])
      travelled.current = Math.max(travelled.current, Math.hypot(ev.clientX - x0, ev.clientY - y0))
      last = { x: ev.clientX, y: ev.clientY }
      h.current.onMove?.(info(ev.clientX, ev.clientY))
    }
    const end = (cancelled: boolean) => (ev: PointerEvent) => {
      if (ev.pointerId !== id) return
      const i = info(ev.clientX || last.x, ev.clientY || last.y)
      off()
      h.current.onEnd?.(i, cancelled)
    }
    const up = end(false)
    const cancel = end(true)
    const off = () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', cancel)
      active.current = null
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', cancel)
    active.current = { id, el, off }
  }, [])

  const moved = useCallback((px = 8) => travelled.current > px, [])
  return { onPointerDown, moved }
}

// ---------------------------------------------------------------- shared pieces

/** The option an activity currently points at: label, preview and what it does to the numbers. */
export function Verdict({ env, id, label = 'YOUR CALL', placeholder, compact = false }: { env: ActivityEnv; id: string | null; label?: string; placeholder?: ReactNode; compact?: boolean }) {
  if (!id)
    return (
      <div className="flex min-h-[64px] items-center rounded-xl border border-dashed border-cream/15 px-3 py-2.5 text-[12.5px] text-cream/45">
        {placeholder ?? 'Make a move to see where it lands.'}
      </div>
    )
  const o = env.opt(id)
  return (
    <div key={id} className="act-pop rounded-xl border border-cream/10 bg-cream/[0.05] px-3 py-2.5" aria-live="polite">
      <div className="flex items-center gap-1.5 font-mono text-[9.5px] font-bold tracking-[0.2em]" style={{ color: env.accent }}>
        <Glyph name={env.glyph(id)} className="h-3.5 w-3.5" strokeWidth={2.2} />
        {label}
      </div>
      <div className="mt-1 text-[15px] leading-snug font-semibold compact:text-[14.5px]">{o.label}</div>
      {!compact && <div className="mt-0.5 text-[12.5px] leading-snug text-cream/60">{o.preview}</div>}
      <div className="mt-2">
        <DeltaChips delta={env.delta(id)} extra={hiddenChips(o)} size="sm" />
      </div>
    </div>
  )
}

export function CommitButton({
  ready,
  onClick,
  children = 'Lock it in',
  tone = 'cream',
  className = '',
}: {
  ready: boolean
  onClick: () => void
  children?: ReactNode
  tone?: 'cream' | 'bad'
  className?: string
}) {
  return (
    <button
      type="button"
      data-activity-commit
      disabled={!ready}
      onClick={onClick}
      className={`group flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-3 font-semibold text-ink transition-all duration-150 enabled:hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-35 ${
        tone === 'bad' ? 'bg-bad enabled:hover:bg-peach' : 'bg-cream enabled:hover:bg-peach'
      } ${className}`}
    >
      {children}
      <span aria-hidden className="transition-transform group-enabled:group-hover:translate-x-0.5">
        →
      </span>
    </button>
  )
}

/** Verdict + commit, stacked on phones and side by side on wider screens. */
export function DecisionFooter({
  env,
  id,
  ready,
  onCommit,
  label,
  placeholder,
  commitLabel,
  note,
}: {
  env: ActivityEnv
  id: string | null
  ready: boolean
  onCommit: () => void
  label?: string
  placeholder?: ReactNode
  commitLabel?: ReactNode
  note?: ReactNode
}) {
  return (
    <div className="mt-4">
      {note && <div className="mb-2 text-[12px] leading-snug text-cream/55">{note}</div>}
      <div className="flex items-stretch gap-3 max-sm:flex-col">
        <div className="min-w-0 flex-1">
          <Verdict env={env} id={id} label={label} placeholder={placeholder} />
        </div>
        <CommitButton ready={ready && !!id} onClick={onCommit} className="sm:self-end max-sm:w-full">
          {commitLabel}
        </CommitButton>
      </div>
    </div>
  )
}

/** Mono step label, e.g. "2 OF 3". */
export function StepTag({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-cream/8 px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.16em] text-cream/55">{children}</span>
}

/** Keyboard/touch hint line shown under the activity prompt. */
export function Hint({ touch, keys, taps }: { touch: boolean; keys: string; taps: string }) {
  return <div className="text-[11.5px] leading-snug text-cream/45">{touch ? taps : keys}</div>
}

/** Option number badge (the 1–4 keyboard shortcut still works everywhere). */
export function Num({ n, className = '' }: { n: number; className?: string }) {
  return (
    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border border-cream/20 font-mono text-[11px] font-bold text-cream/70 ${className}`}>{n}</span>
  )
}

/** Accent colour with alpha (hex #rrggbb in). */
export function tint(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

import './activities.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useGame } from '../../game/store'
import type { DecisionCard, Resources, Stats } from '../../game/types'
import { useIsTouch } from '../touch'
import { Allocate } from './Allocate'
import { Chat } from './Chat'
import { DeltaChips, hiddenChips } from './chips'
import { activityFor, KIND_META } from './configs'
import { Flip } from './Flip'
import { Glyph, glyphForOption } from './glyphs'
import { Hold } from './Hold'
import { Investigate } from './Investigate'
import { buzz, clamp, useReducedMotion } from './kit'
import { Negotiate } from './Negotiate'
import { Rank } from './Rank'
import { Swipe } from './Swipe'
import { Triage } from './Triage'
import { Tuner } from './Tuner'
import type { ActivityEnv, ActivityKind, CardActivity } from './types'

/** How to play, per input type (neutral mechanic copy). */
const HOW: Record<ActivityKind, { keys: string; taps: string }> = {
  tuner: { keys: '← → to move it · Enter to lock it in', taps: 'Drag the handle, or tap a mark.' },
  allocate: { keys: '← → pick a jar · Space adds · ↓ takes one back · Enter locks in', taps: 'Drag them into the jars, or tap a jar.' },
  swipe: { keys: '→ keep · ← pass · Backspace undoes', taps: 'Fling right to keep, left to pass.' },
  investigate: { keys: 'Tab to a number · Enter reads it · ↑ ↓ picks a path', taps: 'Tap the numbers, then pick a path.' },
  negotiate: { keys: '→ counter · ← ease off · Enter shakes on it', taps: 'Counter or ease off, then shake on it.' },
  rank: { keys: '↑ ↓ moves the focused row · Enter locks the order', taps: 'Drag the handles to reorder.' },
  chat: { keys: '↑ ↓ picks a reply · Enter sends it', taps: 'Pick a reply, then hit send.' },
  hold: { keys: 'Hold Space, let go to stop · Enter commits', taps: 'Press and hold. Let go to stop.' },
  flip: { keys: '← → to move · Enter opens · Enter again to choose', taps: 'Tap to open. Tap again to choose.' },
  triage: { keys: '← → picks a bin · Enter sorts · Backspace undoes', taps: 'Drag the top item into a bin, or tap a bin.' },
}

const SEAL_MS = 560

/**
 * A decision card as a hands-on activity. Whatever the mechanic, it ends in exactly one of the card's option
 * ids and calls `onChoose(id)` (the store's `choose`), so the simulation is unchanged.
 * A "Show plain choices" toggle keeps the classic list (and its 1–4 shortcuts) one tap away.
 */
export function Activity({
  card,
  stats,
  previews,
  accent,
  onChoose,
}: {
  card: DecisionCard
  stats: Stats
  /** visible stat change per option, in option order (from the state when the card opened) */
  previews: Partial<Resources>[]
  accent: string
  onChoose: (optionId: string) => void
}) {
  const config: CardActivity = useMemo(() => activityFor(card), [card])
  const reduced = useReducedMotion()
  const touch = useIsTouch()
  const startStats = useGame((s) => s.startStats)
  const log = useGame((s) => s.log)
  const month = useGame((s) => s.month)
  const [plain, setPlain] = useState(false)
  const [lean, setLean] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [seal, setSeal] = useState<{ id: string; y: number } | null>(null)
  const busyRef = useRef(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)

  const env: ActivityEnv = useMemo(() => {
    const at = new Map(card.options.map((o, i) => [o.id, i]))
    const idx = (id: string) => at.get(id) ?? 0
    return {
      card,
      stats,
      startStats,
      log,
      month,
      accent,
      reduced,
      touch,
      opt: (id) => card.options[idx(id)],
      delta: (id) => previews[idx(id)] ?? {},
      glyph: (id) => glyphForOption(card.options[idx(id)], config.glyphs?.[id]),
      num: (id) => idx(id) + 1,
    }
  }, [card, stats, startStats, log, month, accent, reduced, touch, previews, config])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  // Bring the activity into view (but never scroll its own top out of sight).
  useEffect(() => {
    const el = rootRef.current
    const sc = el?.closest<HTMLElement>('[data-venue-scroll]')
    if (!el || !sc) return
    const r = el.getBoundingClientRect()
    const sr = sc.getBoundingClientRect()
    const by = Math.min(r.bottom - sr.bottom + 16, r.top - sr.top - 12)
    if (by > 0) sc.scrollBy({ top: by, behavior: reduced ? 'auto' : 'smooth' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const commit = useCallback(
    (id: string, opts?: { seal?: boolean }) => {
      if (busyRef.current || !card.options.some((o) => o.id === id)) return
      busyRef.current = true
      setBusy(true)
      setLean(id)
      buzz(14)
      if (opts?.seal === false) {
        onChoose(id)
        return
      }
      // stamp the seal in the middle of whatever part of the activity is on screen
      const r = rootRef.current?.getBoundingClientRect()
      const y = r ? clamp((Math.max(r.top, 0) + Math.min(r.bottom, window.innerHeight)) / 2 - r.top, 70, Math.max(70, r.height - 70)) : 120
      setSeal({ id, y })
      timer.current = window.setTimeout(() => onChoose(id), reduced ? 160 : SEAL_MS)
    },
    [card, onChoose, reduced],
  )

  const meta = KIND_META[config.kind]
  const props = { env, commit, busy, onLean: setLean }

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={meta.title}
      data-activity={config.kind}
      data-card={card.id}
      data-pick={lean ?? ''}
      // a key still held from revealing the options must not auto-repeat into a choice
      onKeyDownCapture={(e) => {
        if (e.repeat && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          e.stopPropagation()
        }
      }}
      className="anim-fade-up relative mt-5"
    >
      {/* header: what kind of activity, how to play, and the plain-list escape hatch */}
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-mono text-[10.5px] font-bold tracking-[0.22em]" style={{ color: accent }}>
            <Glyph name={meta.glyph} className="h-4 w-4" strokeWidth={2.2} />
            {meta.title}
          </div>
          <div className="mt-1 text-[14px] leading-snug font-semibold text-cream/90">{config.prompt ?? meta.prompt}</div>
          {!plain && <div className="mt-0.5 text-[11.5px] leading-snug text-cream/45">{touch ? HOW[config.kind].taps : HOW[config.kind].keys}</div>}
        </div>
        <button
          type="button"
          data-plain-toggle
          aria-expanded={plain}
          onClick={() => setPlain((p) => !p)}
          className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-cream/12 px-2.5 text-[11.5px] font-semibold text-cream/60 transition-colors hover:border-cream/30 hover:text-cream"
        >
          <Glyph name={plain ? 'spark' : 'list'} className="h-3.5 w-3.5" />
          {plain ? 'Back to the activity' : 'Show plain choices'}
        </button>
      </div>

      <div hidden={plain}>
        <Mechanic config={config} {...props} />
      </div>
      {plain && <PlainChoices card={card} previews={previews} onChoose={onChoose} busy={busy} />}

      {seal && (
        <div className="pointer-events-auto absolute inset-0 z-20 rounded-2xl bg-ink/55 backdrop-blur-[2px]" aria-live="assertive">
          <div className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2" style={{ top: seal.y }}>
            <div className="relative grid place-items-center">
              <span className="act-ring absolute h-28 w-28 rounded-full border-2" style={{ borderColor: accent }} />
              <div className="act-seal flex w-max max-w-[260px] flex-col items-center gap-1 rounded-2xl border-2 bg-ink px-5 py-3 shadow-[0_20px_50px_-12px_rgba(0,0,0,.9)]" style={{ borderColor: accent }}>
                <span style={{ color: accent }}>
                  <Glyph name={env.glyph(seal.id)} className="h-8 w-8" strokeWidth={2} />
                </span>
                <span className="font-mono text-[11px] font-black tracking-[0.26em]" style={{ color: accent }}>
                  LOCKED IN
                </span>
                <span className="text-center text-[13.5px] leading-snug font-semibold text-cream">{env.opt(seal.id).label}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Mechanic({ config, ...p }: { config: CardActivity } & Omit<Parameters<typeof Tuner>[0], 'config'>) {
  switch (config.kind) {
    case 'tuner':
      return <Tuner config={config} {...p} />
    case 'allocate':
      return <Allocate config={config} {...p} />
    case 'swipe':
      return <Swipe config={config} {...p} />
    case 'investigate':
      return <Investigate config={config} {...p} />
    case 'negotiate':
      return <Negotiate config={config} {...p} />
    case 'rank':
      return <Rank config={config} {...p} />
    case 'chat':
      return <Chat config={config} {...p} />
    case 'hold':
      return <Hold config={config} {...p} />
    case 'flip':
      return <Flip config={config} {...p} />
    case 'triage':
      return <Triage config={config} {...p} />
  }
}

/** The classic option list: always available, instant, numbered (1–4 still work from anywhere). */
function PlainChoices({ card, previews, onChoose, busy }: { card: DecisionCard; previews: Partial<Resources>[]; onChoose: (id: string) => void; busy: boolean }) {
  return (
    <div className="anim-fade-up space-y-2.5" data-plain-choices>
      {card.options.map((o, i) => (
        <button
          key={o.id}
          type="button"
          data-option={o.id}
          disabled={busy}
          onClick={() => onChoose(o.id)}
          className="group flex w-full items-start gap-4 rounded-2xl border border-cream/12 bg-cream/[0.04] p-4 text-left transition-all duration-150 compact:gap-3 compact:p-3 hover:-translate-y-0.5 hover:border-transparent hover:bg-cream hover:text-ink hover:shadow-[0_16px_40px_-16px_rgba(255,138,91,0.7)] focus-visible:bg-cream focus-visible:text-ink"
        >
          <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-cream/25 font-mono text-[13px] font-bold group-hover:border-ink/20 group-hover:bg-ink group-hover:text-cream group-focus-visible:bg-ink group-focus-visible:text-cream">
            {i + 1}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] leading-snug font-semibold">{o.label}</span>
            <span className="mt-0.5 block text-[13px] text-cream/60 group-hover:text-ink/65 group-focus-visible:text-ink/65">{o.preview}</span>
            <span className="mt-2 block">
              <DeltaChips delta={previews[i] ?? {}} extra={hiddenChips(o)} />
            </span>
          </span>
        </button>
      ))}
    </div>
  )
}

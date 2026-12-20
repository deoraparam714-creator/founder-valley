/**
 * Home at night (phase 'home'): arrive, read the three life meters, hear the mentor, pick ONE evening,
 * see what it did to you, sleep. Plus the MorningReveal card the lead shows on the street the next day.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { eveningById, eveningChoices, eveningCopy, eveningOutcome, eveningPrompt, type EveningActivity } from '../game/evening'
import { money, STAT_META } from '../game/format'
import { lifeAverage, TIERS, type HomeKind, type Life, type LifeMeters, type RideKind, type Tier } from '../game/life'
import { useGame } from '../game/store'
import { useHomeView } from '../world/home/homeView'
import { MentorLine } from './Mentor'
import { useIsTouch } from './touch'
import { EveningDial } from './activities/EveningDial'
import { DeltaChips } from './VenueModal'
import { stopSpeaking } from './voice'

// ------------------------------------------------------------------ meters

function SocialIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <circle cx="8.5" cy="8" r="3.2" />
      <circle cx="16.5" cy="9" r="2.6" opacity="0.75" />
      <path d="M2.5 19.5c0-3.5 2.7-6 6-6s6 2.5 6 6z" />
      <path d="M13.5 19.5c.2-2.2-.6-4-1.9-5.2a5 5 0 0 1 9.9 5.2z" opacity="0.75" />
    </svg>
  )
}
function BoltIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M13.5 2 4.5 13.5h6l-1.5 8.5 9-11.5h-6z" />
    </svg>
  )
}
function HeartIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M12 20.5s-8-4.8-8-11a4.5 4.5 0 0 1 8-2.8 4.5 4.5 0 0 1 8 2.8c0 6.2-8 11-8 11z" />
    </svg>
  )
}

export const METERS: { k: keyof LifeMeters; label: string; hint: string; color: string; Icon: () => ReactNode }[] = [
  { k: 'social', label: 'Social', hint: 'family, friends, standing', color: '#ffd166', Icon: SocialIcon },
  { k: 'functional', label: 'Functional', hint: 'health, energy, output', color: '#4fd1c5', Icon: BoltIcon },
  { k: 'emotional', label: 'Emotional', hint: 'calm, confidence, joy', color: '#ff8a5b', Icon: HeartIcon },
]

/** Eases from `from` (or the first value) to `value`. */
function useTween(value: number, from = value, ms = 1100, delay = 0) {
  const [v, setV] = useState(from)
  const cur = useRef(from)
  useEffect(() => {
    const a = cur.current
    let raf = 0
    const start = performance.now() + delay
    const step = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / ms))
      const e = 1 - Math.pow(1 - t, 3)
      cur.current = a + (value - a) * e
      setV(cur.current)
      if (t < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, ms, delay])
  return v
}

function MeterRow({ m, value, from, delay }: { m: (typeof METERS)[number]; value: number; from?: number; delay: number }) {
  const tv = useTween(value, from ?? value, 1200, delay)
  const d = from === undefined ? 0 : Math.round((value - from) * 10) / 10
  const low = value < 30
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg" style={{ background: `${m.color}22`, color: m.color }}>
        <m.Icon />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[12.5px] font-semibold">
            {m.label}
            <span className="ml-1.5 text-[11px] font-normal text-cream/45 max-sm:hidden">{m.hint}</span>
          </span>
          <span className="flex items-center gap-1.5 font-mono text-[12px] font-bold tabular-nums">
            {d !== 0 && (
              <span className={`anim-fade-up rounded px-1 py-px text-[10.5px] ${d > 0 ? 'bg-good/15 text-good' : 'bg-bad/15 text-bad'}`}>
                {d > 0 ? '+' : '−'}
                {Math.abs(d)}
              </span>
            )}
            <span className={low ? 'text-bad' : 'text-cream'}>{Math.round(tv)}</span>
          </span>
        </div>
        <div className="mt-1 h-[6px] w-full overflow-hidden rounded-full bg-cream/10">
          <div
            className={`h-full rounded-full ${low ? 'anim-pulse-red' : ''}`}
            style={{ width: `${Math.max(0, Math.min(100, tv))}%`, background: low ? '#ff6b81' : m.color }}
          />
        </div>
      </div>
    </div>
  )
}

/** The three life meters as bars; pass `from` to animate a change. */
export function LifeBars({ life, from }: { life: LifeMeters; from?: LifeMeters }) {
  return (
    <div className="space-y-2">
      {METERS.map((m, i) => (
        <MeterRow key={m.k} m={m} value={life[m.k]} from={from?.[m.k]} delay={from ? 250 + i * 180 : 0} />
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ effect chips

type Chip = { label: string; good: boolean | null }

function habitCost(smokesAfter: number) {
  return smokesAfter >= 3 ? 3 : smokesAfter >= 1 ? 1 : 0
}

export function activityChips(a: EveningActivity, life: Pick<Life, 'smokes'>): Chip[] {
  const out: Chip[] = []
  for (const m of METERS) {
    const d = a.life[m.k]
    if (d) out.push({ label: `${m.label} ${d > 0 ? '+' : '−'}${Math.abs(d)}`, good: d > 0 })
  }
  const s = a.stats ?? {}
  if (s.cash) out.push({ label: `Cash ${s.cash > 0 ? '+' : '−'}${money(Math.abs(s.cash))}`, good: s.cash > 0 })
  for (const k of ['product', 'brand', 'morale'] as const) {
    const d = s[k]
    if (d) out.push({ label: `${STAT_META[k].label} ${d > 0 ? '+' : '−'}${Math.abs(d)}`, good: d > 0 })
  }
  if (a.smoke) {
    const h = habitCost(life.smokes + 1)
    out.push({ label: life.smokes === 0 ? `Starts a habit: Functional −${h} every night` : `Habit: Functional −${h} every night`, good: false })
  }
  if (a.out) out.push({ label: 'Out of the house', good: null })
  return out
}

function Chips({ chips }: { chips: Chip[] }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {chips.map((c, i) => (
        <span
          key={i}
          className={`rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-bold whitespace-nowrap ${
            c.good === null ? 'bg-cream/10 text-cream/60' : c.good ? 'bg-good/15 text-good' : 'bg-bad/15 text-bad'
          }`}
        >
          {c.label}
        </span>
      ))}
    </span>
  )
}

// ------------------------------------------------------------------ the evening

function homeLabel(life: Life) {
  if (life.tier === 4 && life.homeBuild < 1) return `${TIERS[3].homeLabel} · villa ${Math.round(life.homeBuild * 100)}% built`
  return TIERS[life.tier].homeLabel
}

export function HomeScreen() {
  const life = useGame((s) => s.life)
  const chapter = useGame((s) => s.chapter)
  const result = useGame((s) => s.homeActivity)
  const founder = useGame((s) => s.founder)
  const sleeping = useHomeView((s) => s.sleeping)
  const setPreview = useHomeView((s) => s.setPreview)
  const touch = useIsTouch()

  // Tonight's cards are fixed at arrival (they must not reshuffle once the activity changes the meters).
  const choices = useMemo(() => {
    const s = useGame.getState()
    return eveningChoices({ life: s.life, cash: s.stats.cash, chapter: s.chapter, seed: s.seed })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [life.day, chapter])
  const prompt = useMemo(() => {
    const s = useGame.getState()
    return eveningPrompt({ life: s.life, runway: s.stats.runway, name: s.founder?.name, chapter: s.chapter })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [life.day, chapter])

  const before = useRef<Life | null>(null)
  const [heard, setHeard] = useState(false)
  const markHeard = useCallback(() => setHeard(true), [])

  const choose = useCallback(
    (a: EveningActivity) => {
      if (useGame.getState().homeActivity) return
      before.current = useGame.getState().life
      setPreview(null)
      useGame.getState().doEvening(a.id)
    },
    [setPreview],
  )

  const sleepTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const goSleep = useCallback(() => {
    if (sleepTimer.current) return
    stopSpeaking()
    useHomeView.getState().setSleeping(true)
    // a beat of lights-out in the room, then the night passes
    sleepTimer.current = setTimeout(() => useGame.getState().sleep(), 1700)
  }, [])
  useEffect(
    () => () => {
      if (sleepTimer.current) clearTimeout(sleepTimer.current)
    },
    [],
  )

  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sleepTimer.current) return
      if (result) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          goSleep()
        }
        return
      }
      if (!heard) {
        if (e.key === ' ' || e.key === 'Enter' || /^[1-4]$/.test(e.key)) {
          e.preventDefault()
          markHeard()
        }
        return
      }
      const n = parseInt(e.key, 10)
      if (n >= 1 && n <= choices.length) choose(choices[n - 1])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [result, heard, choices, choose, goSleep, markHeard])

  if (sleeping) {
    return (
      <div className="pointer-events-none absolute inset-x-0 bottom-[16%] z-30 flex justify-center">
        <div className="anim-fade-up font-display text-[26px] text-cream/80 italic">Lights out.</div>
      </div>
    )
  }

  const act = result ? eveningById(result.id) : undefined
  const lifeBefore = before.current
  const tonight = act ? eveningCopy(act, lifeBefore ?? { smokes: Math.max(0, life.smokes - 1), tier: life.tier }, true) : null

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex overflow-y-auto overscroll-contain px-4 pt-28 pb-6 compact:px-2.5 compact:pt-3 compact:pb-3 max-md:pt-[34vh]">
      {/* m-auto (not items-center) so a tall panel scrolls from its top instead of being clipped */}
      <div className="glass grain anim-fade-up pointer-events-auto relative m-auto w-full max-w-[460px] overflow-hidden rounded-3xl md:ml-2 max-md:mb-0">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#7d95e6] via-gold/70 to-transparent" />
        <div className="p-5 compact:p-3.5">
          {/* header */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#7d95e6]/20 px-2.5 py-1 font-mono text-[10.5px] font-bold tracking-[0.2em] text-[#b8c6ff]">
              DAY {life.day} · NIGHT
            </span>
            {chapter === 2 && (
              <span className="rounded-full bg-gold/15 px-2.5 py-1 font-mono text-[10.5px] font-bold tracking-[0.2em] text-gold">CHAPTER 2 · FUNDED</span>
            )}
            <span className="font-mono text-[10px] font-bold tracking-[0.18em] text-cream/45">{TIERS[life.tier].name.toUpperCase()}</span>
          </div>
          <h2 className="mt-2 font-display text-[24px] leading-tight font-bold compact:text-[20px]">{homeLabel(life)}</h2>
          <div className="mt-3 rounded-2xl border border-cream/10 bg-ink/40 p-3">
            <LifeBars life={life} from={result && lifeBefore ? lifeBefore : undefined} />
          </div>

          {!result ? (
            <>
              <div className="mt-4">
                <MentorLine key={`p${life.day}`} text={prompt} onDone={markHeard} size={touch ? 56 : 64} />
              </div>
              {!heard ? (
                <button
                  onClick={markHeard}
                  className="mt-4 min-h-11 w-full rounded-xl border border-dashed border-cream/15 py-2.5 text-[12.5px] text-cream/50 hover:text-cream"
                >
                  {touch ? 'Tap to see how you could spend tonight' : 'Press Space to see how you could spend tonight'}
                </button>
              ) : (
                <div className="anim-fade-up mt-4">
                  {/* tonight as a dial + slide-to-commit; the classic list stays one tap away */}
                  <EveningDial
                    items={choices.map((a) => {
                      const copy = eveningCopy(a, life)
                      return { id: a.id, title: copy.title, blurb: copy.blurb, chips: <Chips chips={activityChips(a, life)} />, smoke: a.smoke, out: a.out }
                    })}
                    onPreview={setPreview}
                    onChoose={(id) => {
                      const a = choices.find((c) => c.id === id)
                      if (a) choose(a)
                    }}
                    list={
                      <div className="anim-fade-up mt-4 space-y-2" onMouseLeave={() => setPreview(null)}>
                        <div className="font-mono text-[10px] font-bold tracking-[0.22em] text-cream/45">PICK ONE · THE NIGHT IS SHORT</div>
                        {choices.map((a, i) => {
                          const copy = eveningCopy(a, life)
                          return (
                            <button
                              key={a.id}
                              onClick={() => choose(a)}
                              onMouseEnter={() => setPreview(a.id)}
                              onFocus={() => setPreview(a.id)}
                              className={`group flex min-h-11 w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all duration-150 compact:p-3 hover:-translate-y-0.5 hover:border-transparent hover:bg-cream hover:text-ink focus-visible:bg-cream focus-visible:text-ink ${
                                a.smoke ? 'border-bad/25 bg-bad/[0.05]' : 'border-cream/12 bg-cream/[0.04]'
                              }`}
                            >
                              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-cream/25 font-mono text-[13px] font-bold group-hover:border-ink/20 group-hover:bg-ink group-hover:text-cream group-focus-visible:bg-ink group-focus-visible:text-cream">
                                {i + 1}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block text-[15px] leading-snug font-semibold">{copy.title}</span>
                                <span className="mt-0.5 block text-[12.5px] leading-snug text-cream/60 group-hover:text-ink/65 group-focus-visible:text-ink/65">
                                  {copy.blurb}
                                </span>
                                <span className="mt-2 block">
                                  <Chips chips={activityChips(a, life)} />
                                </span>
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    }
                  />
                </div>
              )}
            </>
          ) : (
            <div className="anim-fade-up mt-4">
              <div className="font-mono text-[10.5px] font-bold tracking-[0.22em] text-gold">TONIGHT · {(tonight?.title ?? '').toUpperCase()}</div>
              <div className="mt-2.5">
                <MentorLine key={`o${result.id}`} text={tonight?.outcome ?? (act ? eveningOutcome(act, life) : '')} size={touch ? 52 : 60} />
              </div>
              {Object.keys(result.result.statsDelta).length > 0 && (
                <div className="mt-3">
                  <DeltaChips delta={result.result.statsDelta} />
                </div>
              )}
              {act?.smoke && (
                <p className="mt-3 rounded-xl bg-bad/10 px-3 py-2 text-[12.5px] leading-snug text-bad">
                  Every night from now on: Functional −{habitCost(life.smokes)} while the habit lasts.
                </p>
              )}
              <div className="mt-5 flex items-center justify-between gap-3">
                <span className="text-[12px] text-cream/45 max-md:hidden">{touch ? '' : 'Press Enter to sleep'}</span>
                <button
                  autoFocus
                  onClick={goSleep}
                  className="min-h-12 rounded-xl bg-cream px-6 py-3 font-semibold text-ink hover:bg-peach max-md:w-full"
                >
                  Sleep <span aria-hidden>→</span> Day {life.day + 1}
                </button>
              </div>
            </div>
          )}
          {founder && !result && heard && (
            <p className="mt-3 text-center text-[11px] text-cream/35">
              {touch ? 'Turn the dial, then slide to commit' : '← → turns the dial · Enter commits · keys 1–' + choices.length + ' choose directly'}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ the morning after

const RIDE_LOSS: Record<RideKind, string> = {
  bus: '',
  scooter: 'You sold the scooter to cover rent.',
  bike: 'You sold the motorcycle to cover rent.',
  suv: 'The SUV went back to the dealer.',
  luxury: 'The sedan is gone. So is the driver.',
}
const HOME_LOSS: Record<HomeKind, string> = {
  pg: 'You gave up your own room and went back to sharing.',
  flat: 'You let the HSR Layout flat go and moved back into a PG.',
  apartment: 'You moved out of the gated society.',
  villa: 'Work on the villa has stopped.',
}

function morningLine(m: { from: Tier; to: Tier; villaDone?: boolean }, life: Life, runway: number): string {
  if (m.villaDone)
    return 'The last of the scaffolding came down yesterday. Walk through your own gate this evening, slowly. You built this, the company and the house.'
  if (m.to > m.from) {
    switch (m.to) {
      case 1:
        return 'A room to yourself and a scooter with a moody kick-start. Small upgrades, but you earned every one of them.'
      case 2:
        return 'A real flat in HSR Layout. Your parents will want a video tour, so maybe do the dishes first.'
      case 3:
        return 'A gated society and a car in the basement. Enjoy it, and keep the burn rate in your head where it belongs.'
      default:
        return 'This is the life people imagine when they hear the word founder. Remember the PG room; it is why you will not waste this.'
    }
  }
  if (lifeAverage(life) < 40)
    return 'You were running on empty, and it showed. Things slipped, not because the company failed, but because you stopped looking after yourself.'
  if (Number.isFinite(runway) && runway < 2) return 'The runway got short, so you stopped paying yourself properly. It stings, but it is the right call.'
  return 'A step back. Every founder has one of these mornings; what matters is what you do with this week.'
}

export function MorningReveal() {
  const morning = useGame((s) => s.morning)
  const life = useGame((s) => s.life)
  const runway = useGame((s) => s.stats.runway)
  const dismiss = useCallback(() => {
    stopSpeaking()
    useGame.getState().dismissMorning()
  }, [])

  useLayoutEffect(() => {
    if (!morning) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault()
        dismiss()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [morning, dismiss])

  if (!morning) return null
  const villaDone = !!morning.villaDone
  const up = morning.to > morning.from || villaDone
  const A = TIERS[morning.from]
  const B = TIERS[morning.to]
  const rows = (
    [
      ['Outfit', A.outfitLabel, B.outfitLabel],
      ['Phone', A.phone, B.phone],
      ['Ride', A.rideLabel, B.rideLabel],
      ['Home', A.homeLabel, B.homeLabel],
    ] as const
  ).filter(([, a, b]) => a !== b)
  if (villaDone) rows.push(['Home', 'Villa under construction off Sarjapur Road', 'Your villa, finished: glass, teak and a garden'])
  const losses: string[] = []
  if (!up) {
    if (A.ride !== B.ride) losses.push(RIDE_LOSS[A.ride])
    if (A.homeLabel !== B.homeLabel) losses.push(A.home === B.home ? 'You gave up your own room and went back to sharing.' : HOME_LOSS[A.home])
    if (A.phone !== B.phone) losses.push('Your phone went to a resale shop; the old one came back out of the drawer.')
  }

  return (
    <div className="absolute inset-0 z-40 flex overflow-y-auto overscroll-contain bg-ink/55 px-4 py-6 backdrop-blur-[2px] compact:px-2.5 compact:py-3">
      <div
        className={`grain anim-fade-up relative m-auto w-full max-w-[560px] overflow-hidden rounded-3xl border ${
          up ? 'border-gold/30 bg-gradient-to-b from-[#3a2a1c]/95 to-ink/95' : 'border-cream/10 bg-gradient-to-b from-[#262634]/95 to-ink/95'
        } shadow-[0_30px_80px_-20px_rgba(10,5,25,0.8)]`}
      >
        <div className={`h-1.5 w-full ${up ? 'bg-gradient-to-r from-gold via-coral to-transparent' : 'bg-gradient-to-r from-cream/25 to-transparent'}`} />
        <div className="p-6 compact:p-4">
          <div className={`font-mono text-[11px] font-bold tracking-[0.28em] ${up ? 'text-gold' : 'text-cream/50'}`}>DAY {morning.day} · MORNING</div>
          <h2 className={`mt-1 font-display text-[34px] leading-tight font-black compact:text-[26px] ${up ? 'text-cream' : 'text-cream/80'}`}>
            {villaDone ? 'Your home is ready' : up ? 'Upgrade' : 'Things slipped'}
          </h2>
          <div className={`mt-0.5 text-[13px] ${up ? 'text-peach' : 'text-cream/50'}`}>
            {villaDone ? (
              'The villa is finished'
            ) : (
              <>
                {A.name} <span aria-hidden>→</span> <span className="font-semibold">{B.name}</span>
              </>
            )}
          </div>

          <div className="mt-4 space-y-2">
            {rows.map(([label, a, b]) => (
              <div key={label} className={`rounded-2xl border px-3.5 py-2.5 ${up ? 'border-gold/15 bg-gold/[0.05]' : 'border-cream/8 bg-cream/[0.03]'}`}>
                <div className={`font-mono text-[9.5px] font-bold tracking-[0.2em] ${up ? 'text-gold/80' : 'text-cream/40'}`}>{label.toUpperCase()}</div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-[14px] leading-snug">
                  <span className={up ? 'text-cream/50' : 'text-cream/45 line-through decoration-bad/60'}>{a}</span>
                  <span aria-hidden className={up ? 'text-gold' : 'text-bad/80'}>
                    →
                  </span>
                  <span className={`font-semibold ${up ? 'text-cream' : 'text-cream/75'}`}>{b}</span>
                </div>
              </div>
            ))}
          </div>
          {losses.filter(Boolean).length > 0 && (
            <ul className="mt-3 space-y-1 text-[13px] text-cream/60 italic">
              {losses.filter(Boolean).map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          )}

          <div className="mt-5">
            <MentorLine key={`m${morning.day}`} text={morningLine(morning, life, runway)} size={56} />
          </div>
          <div className="mt-5 flex justify-end">
            <button
              autoFocus
              onClick={dismiss}
              className={`min-h-12 rounded-xl px-6 py-3 font-semibold text-ink max-md:w-full ${up ? 'bg-gold hover:bg-peach' : 'bg-cream hover:bg-peach'}`}
            >
              Start the day
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { useAIMode } from '../ai/adapter'
import { millions, money, STAT_META } from '../game/format'
import { ORIGINS } from '../game/origins'
import { VISIBLE_KEYS } from '../game/sim'
import { useGame } from '../game/store'
import type { Resources } from '../game/types'
import { VoiceToggle } from './Mentor'
import { useIsTouch } from './touch'
import { GoToBar } from './GoToBar'
import { GraphicsToggle, LifePanel, POVToggle } from './LifePanel'
import { Toast } from './Toast'
import { Minimap } from './map/Minimap'
import { useNav } from '../game/nav'
import { QuestCard, QuestDone } from './story/Story'
import { typingInField } from '../world/interact'
import type { TimeOfDay } from '../game/life'

const TIMES: TimeOfDay[] = ['morning', 'day', 'evening', 'night']
const TIME_ICON = { morning: '🌅', day: '☀️', evening: '🌇', night: '🌙' } as const

/** Story mode: cycle the time of day. */
function TimeButton() {
  const time = useGame((s) => s.life.time)
  const setTime = useGame((s) => s.setTime)
  return (
    <button
      onClick={() => setTime(TIMES[(TIMES.indexOf(time) + 1) % TIMES.length])}
      className="glass pointer-events-auto rounded-full px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.15em] whitespace-nowrap text-cream/85"
      title="Change the time of day"
      data-time-button
    >
      {TIME_ICON[time]} {TIME_LABEL[time]}
    </button>
  )
}

/** M opens the map anywhere on the street. */
function useMapKey() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyM' || e.repeat || typingInField()) return
      const g = useGame.getState()
      if (g.phase !== 'street' || g.place) return
      const nav = useNav.getState()
      if (!nav.mapOpen) nav.setMapOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

const TIME_LABEL = { morning: 'MORNING', day: 'DAY', evening: 'EVENING', night: 'NIGHT' } as const

/** Tweens toward the latest value so every change is visible. */
function useTweened(value: number, ms = 750) {
  const [v, setV] = useState(value)
  const from = useRef(value)
  const raf = useRef(0)
  useEffect(() => {
    if (!Number.isFinite(value) || !Number.isFinite(from.current)) {
      from.current = value
      setV(value)
      return
    }
    const start = performance.now()
    const a = from.current
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms)
      const e = 1 - Math.pow(1 - t, 3)
      const cur = a + (value - a) * e
      from.current = cur
      setV(cur)
      if (t < 1) raf.current = requestAnimationFrame(step)
    }
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf.current)
  }, [value, ms])
  return v
}

const GOOD_WHEN_UP: Record<keyof Resources, boolean> = {
  runway: true, cash: true, users: true, mrr: true, product: true, brand: true, morale: true, valuation: true,
}

function Stat({ k, value }: { k: keyof Resources; value: number }) {
  const meta = STAT_META[k]
  const tv = useTweened(value)
  const pulse = useGame((s) => s.hudPulse)
  const [floats, setFloats] = useState<{ id: number; d: number }[]>([])
  const [flash, setFlash] = useState<null | 'up' | 'down'>(null)

  // Only animate pulses that arrive after this chip mounted (no replay on remount / new run).
  const seenPulse = useRef(pulse.id)
  useEffect(() => {
    if (pulse.id === seenPulse.current) return
    seenPulse.current = pulse.id
    const d = pulse.delta[k]
    if (d === undefined || d === 0) return
    const id = pulse.id
    setFloats((f) => [...f, { id, d }])
    const good = (d > 0) === GOOD_WHEN_UP[k]
    setFlash(good ? 'up' : 'down')
    const t1 = setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 1900)
    const t2 = setTimeout(() => setFlash(null), 900)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [pulse, k])

  const danger = k === 'runway' ? value < 3 : k === 'morale' ? value < 25 : k === 'cash' ? value < 20 : false
  const isRunway = k === 'runway'
  return (
    <div
      className={`relative flex min-w-0 flex-col rounded-xl px-2 py-1.5 transition-colors md:px-3 md:py-2 duration-500 ${
        isRunway ? 'bg-cream/10 ring-1 ring-cream/15' : ''
      } ${danger ? 'anim-pulse-red bg-bad/15' : ''} ${flash === 'up' ? 'bg-good/20' : flash === 'down' ? 'bg-bad/20' : ''}`}
    >
      <span className="truncate font-mono text-[8.5px] font-bold tracking-[0.14em] text-cream/55 md:text-[9.5px] md:tracking-[0.18em]">{meta.short}</span>
      <span className={`truncate font-mono text-[14px] leading-tight md:text-[14.5px] lg:text-[15.5px] 2xl:text-[17px] font-bold tabular-nums ${danger ? 'text-bad' : 'text-cream'}`}>
        {meta.fmt(tv)}
        {isRunway && <span className="ml-0.5 text-[10px] text-cream/50 md:ml-1 md:text-[11px]">{Number.isFinite(value) ? 'mo' : 'alive'}</span>}
      </span>
      {meta.bar && (
        <span className="mt-1 h-[3px] w-full overflow-hidden rounded-full bg-cream/10">
          <span
            className="block h-full rounded-full transition-[width] duration-700"
            style={{ width: `${Math.max(0, Math.min(100, tv))}%`, background: k === 'morale' ? '#ff8a5b' : k === 'brand' ? '#ffd166' : '#4fd1c5' }}
          />
        </span>
      )}
      {floats.map((f) => {
        const good = (f.d > 0) === GOOD_WHEN_UP[k]
        return (
          <span
            key={f.id}
            className={`delta-float pointer-events-none absolute top-full left-1/2 mt-1 rounded-md px-1.5 py-0.5 font-mono text-[12px] font-bold whitespace-nowrap ${
              good ? 'bg-good text-ink' : 'bg-bad text-ink'
            }`}
          >
            {Number.isFinite(f.d) ? meta.dfmt(f.d) : '∞'}
          </span>
        )
      })}
    </div>
  )
}

export function HUD() {
  const aiMode = useAIMode()
  const stats = useGame((s) => s.stats)
  const founder = useGame((s) => s.founder)
  const month = useGame((s) => s.month)
  const start = useGame((s) => s.startStats)
  const phase = useGame((s) => s.phase)
  const vcHistory = useGame((s) => s.vcHistory)
  const origin = founder ? ORIGINS[founder.origin] : null
  const touch = useIsTouch()
  const day = useGame((s) => s.life.day)
  const time = useGame((s) => s.life.time)
  const chapter = useGame((s) => s.chapter)
  const ch2Nights = useGame((s) => s.ch2Nights)
  const life = useGame((s) => s.life)
  const mode = useGame((s) => s.mode)
  const story = mode === 'story'
  const place = useGame((s) => s.place)
  useMapKey()

  const lastVC = vcHistory[vcHistory.length - 1]
  const objective =
    time === 'evening'
      ? chapter === 2 && ch2Nights === 0
        ? 'The round has closed. Go home tonight and let it sink in.'
        : 'The day is done. Head home: how you spend tonight shapes tomorrow.'
      : chapter === 2
        ? `Chapter 2, the funded life (night ${ch2Nights + 1} of 4). Look after the company and yourself.${life.tier === 4 && life.homeBuild < 1 ? ` Your villa is ${Math.round(life.homeBuild * 100)}% built.` : ''}`
        : life.functional < 25
          ? 'You are running on empty. Tonight, rest. A wrecked founder makes wrecked decisions.'
          : lastVC?.outcome === 'maybe'
      ? 'Vikram said "come back." Grow MRR, then return to Kaveri Ridge Capital.'
      : lastVC?.outcome === 'pass'
        ? 'Vikram passed. Fix what he flagged, then try again.'
        : !lastVC && stats.mrr >= 4
          ? `Your MRR is ${money(stats.mrr)}. That is pitchable: Vikram at Kaveri Ridge Capital will take the meeting.`
          : stats.runway < 3
          ? 'Runway is critical. Find revenue or pitch Kaveri Ridge Capital, now.'
          : `Close a seed round above ${millions(start.valuation)} before your runway hits zero.`

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 p-2.5 md:p-4">
      <div className="mx-auto flex max-w-[1400px] flex-col items-stretch gap-2 md:flex-row md:items-start md:gap-3">
        {/* founder plate */}
        <div className="glass pointer-events-auto flex shrink-0 items-center gap-3 self-start rounded-2xl py-2 pr-4 pl-2 md:py-2.5 md:pl-2.5">
          <div
            className="grid h-9 w-9 place-items-center rounded-xl font-display text-lg font-black text-ink md:h-11 md:w-11 md:text-xl"
            style={{ background: origin?.color }}
          >
            {founder?.name.trim()[0]?.toUpperCase() ?? 'F'}
          </div>
          <div className="leading-tight">
            <div className="font-display text-[15px] font-bold md:text-[17px]">{founder?.name}</div>
            <div className="text-[11px] tracking-wide text-cream/60">
              {story ? (
                <span className="font-mono text-gold">STORY MODE · {TIME_LABEL[time]}</span>
              ) : (
                <>
                  {origin?.name} · <span className="font-mono text-gold">DAY {day} · {TIME_LABEL[time]}</span>
                  <span className="ml-1 font-mono text-cream/45">M{month}</span>
                </>
              )}
            </div>
          </div>
        </div>
        {/* resources */}
        {!story && (
        <div className="glass pointer-events-auto grid min-w-0 flex-1 grid-cols-4 gap-1 rounded-2xl p-1.5 md:grid-cols-8">
          {VISIBLE_KEYS.map((k) => (
            <Stat key={k} k={k} value={stats[k]} />
          ))}
        </div>
        )}
        <div className={`glass pointer-events-auto hidden shrink-0 flex-col items-end gap-1 rounded-2xl px-3 py-2.5 ${story ? '' : 'xl:flex'}`}>
          <span className="font-mono text-[9.5px] font-bold tracking-[0.18em] text-cream/55">YOU OWN</span>
          <span className="font-mono text-[17px] leading-tight font-bold">{stats.equity}%</span>
          <span className="font-mono text-[9.5px] tracking-wider text-cream/45">BURN {STAT_META.cash.fmt(stats.burn)}/MO</span>
        </div>
      </div>
      {phase === 'street' && (
        <div className="mx-auto mt-2 flex max-w-[1400px] items-start justify-between gap-2 md:mt-3 md:gap-3">
          <div className="flex min-w-0 flex-col items-start gap-2">
            {story ? (
              <QuestCard />
            ) : (
              <div className="glass anim-fade-up max-w-md rounded-xl px-3 py-2 text-[12px] leading-snug md:px-4 md:py-2.5 md:text-[13px]">
                <span className="mr-2 font-mono text-[10px] font-bold tracking-[0.2em] text-gold">OBJECTIVE</span>
                {objective}
              </div>
            )}
            {!story && <LifePanel />}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
          {touch && <Minimap />}
          {story && <TimeButton />}
          <div className="flex flex-col items-end gap-2 compact:flex-row compact:gap-1.5">
            <POVToggle />
            <GraphicsToggle />
            <VoiceToggle />
          </div>
          <div
            className={`glass shrink-0 rounded-full px-3 py-1.5 compact:hidden font-mono text-[10px] font-bold tracking-[0.15em] whitespace-nowrap ${aiMode.live ? 'text-teal' : 'text-cream/60'}`}
            title={aiMode.live ? 'Gemini is generating market events, VC questions and the debrief.' : 'Running on scripted AI. Set GEMINI_API_KEY on the server for live generation.'}
          >
            ● {aiMode.label.toUpperCase()}
          </div>
          </div>
        </div>
      )}
      {phase === 'street' && !story && <GoToBar touch={touch} />}
      {phase === 'street' && !touch && (
        <div className="pointer-events-none fixed bottom-4 left-4 z-20">
          <Minimap />
        </div>
      )}
      {phase === 'street' && story && !place && <QuestDone />}
      {phase === 'street' && <Toast />}
    </div>
  )
}

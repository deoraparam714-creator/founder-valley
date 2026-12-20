/** Hospital: a quick (game) check-up. Blood pressure, pulse, one piece of advice. */
import { useEffect, useRef, useState } from 'react'
import type { PlaceDef } from '../../../game/places'
import { useGame } from '../../../game/store'
import { Icon } from '../icons'
import { reward, type Reward } from '../visit'
import { ActivityTitle, Bar, Btn, RewardNote } from './kit'

type Phase = 'idle' | 'bp' | 'pulse' | 'done'

export function CheckupActivity({ place }: { place: PlaceDef }) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [p, setP] = useState(0)
  const [got, setGot] = useState<Reward | null>(null)
  const life = useGame((s) => s.life)
  const t = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(() => () => void (t.current && clearInterval(t.current)), [])

  // the founder's own state shows in the numbers: stress raises the pulse, poor health the pressure
  const stress = (100 - life.emotional) / 100
  const unfit = (100 - life.functional) / 100
  const sys = Math.round(112 + unfit * 18 + stress * 10)
  const dia = Math.round(72 + unfit * 10 + stress * 6)
  const bpm = Math.round(64 + stress * 26 + unfit * 8)
  const advice =
    life.functional < life.emotional
      ? 'Your body is asking for basics: seven hours of sleep, water, and a twenty-minute walk.'
      : 'Mostly stress. Take real breaks, talk to a friend, and keep the laptop out of bed.'

  const run = (next: Phase, ms: number, after: () => void) => {
    setPhase(next)
    setP(0)
    const s = performance.now()
    t.current = setInterval(() => {
      const v = Math.min(1, (performance.now() - s) / ms)
      setP(v)
      if (v >= 1) {
        clearInterval(t.current!)
        t.current = null
        after()
      }
    }, 60)
  }
  const start = () =>
    run('bp', 2200, () =>
      run('pulse', 2600, () => {
        setPhase('done')
        setGot(reward(`checkup:${place.id}`, { functional: 2, emotional: 1 }))
      }),
    )

  return (
    <div data-activity="checkup">
      <ActivityTitle icon="pulse" title="Quick check-up" sub="Two minutes with the nurse. Sit still, breathe normally." color="#ff6b81" />
      {phase === 'idle' && <Btn onClick={start} data-checkup-start>Start the check-up</Btn>}
      {phase === 'bp' && (
        <div className="rounded-2xl border border-cream/10 bg-ink/50 p-4" data-checkup-bp>
          <div className="font-mono text-[10.5px] font-bold tracking-[0.2em] text-cream/50">BLOOD PRESSURE</div>
          <div className="mt-2 font-mono text-[30px] font-bold text-cream">{Math.round(40 + p * (sys + 30 - 40))}</div>
          <div className="mt-1 text-[12px] text-cream/55">{p < 0.6 ? 'Cuff inflating…' : 'Releasing slowly…'}</div>
          <div className="mt-3">
            <Bar value={p < 0.6 ? p / 0.6 : 1 - (p - 0.6) / 0.4} color="#ff6b81" />
          </div>
        </div>
      )}
      {phase === 'pulse' && (
        <div className="rounded-2xl border border-cream/10 bg-ink/50 p-4" data-checkup-pulse>
          <div className="flex items-center justify-between">
            <div className="font-mono text-[10.5px] font-bold tracking-[0.2em] text-cream/50">PULSE</div>
            <svg viewBox="0 0 24 24" className="h-6 w-6 text-bad" aria-hidden="true">
              <path className="heartbeat" fill="currentColor" d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
            </svg>
          </div>
          <svg viewBox="0 0 300 60" className="mt-2 w-full" aria-hidden="true">
            <path
              d="M0 30h40l8-14 8 28 8-34 8 20h50l8-14 8 28 8-34 8 20h50l8-14 8 28 8-34 8 20h44"
              fill="none"
              stroke="#7ee2a8"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeDasharray="700"
              strokeDashoffset={700 * (1 - p)}
            />
          </svg>
          <div className="mt-1 text-[12px] text-cream/55">Counting…</div>
        </div>
      )}
      {phase === 'done' && (
        <div className="anim-fade-up" data-checkup-done>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl border border-cream/10 bg-ink/50 p-3">
              <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-cream/50">BP</div>
              <div className="mt-1 font-mono text-[22px] font-bold">
                {sys}/{dia}
              </div>
            </div>
            <div className="rounded-2xl border border-cream/10 bg-ink/50 p-3">
              <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-cream/50">PULSE</div>
              <div className="mt-1 font-mono text-[22px] font-bold">{bpm} bpm</div>
            </div>
          </div>
          <div className="paper mt-2 rounded-2xl p-3 text-[13.5px] leading-snug">{advice}</div>
          <div className="mt-2 flex items-start gap-1.5 text-[11.5px] text-cream/45">
            <Icon name="info" className="mt-px h-3.5 w-3.5 shrink-0" />A game check-up, not medical advice. For real symptoms, see a doctor.
          </div>
          <RewardNote reward={got} />
          <Btn kind="ghost" onClick={() => setPhase('idle')} className="mt-3">
            Done
          </Btn>
        </div>
      )}
    </div>
  )
}

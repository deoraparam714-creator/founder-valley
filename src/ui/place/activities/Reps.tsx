/** Gym: tap in rhythm as the ring closes on the bar. Ten reps. */
import { useEffect, useRef, useState } from 'react'
import type { PlaceDef } from '../../../game/places'
import { Icon } from '../icons'
import { reward, type Reward } from '../visit'
import { ActivityTitle, Btn, RewardNote } from './kit'

const BEAT = 1000
const REPS = 10
type Grade = 'perfect' | 'good' | 'miss'

export function RepsActivity({ place }: { place: PlaceDef }) {
  const [state, setState] = useState<'idle' | 'running' | 'done'>('idle')
  const [grades, setGrades] = useState<Grade[]>([])
  const [flash, setFlash] = useState<{ g: Grade; n: number } | null>(null)
  const [got, setGot] = useState<Reward | null>(null)
  const start = useRef(0)
  const scored = useRef<Grade[]>([])
  const ring = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (state !== 'running') return
    let raf = 0
    const loop = () => {
      const t = performance.now() - start.current
      const phase = (t % BEAT) / BEAT
      if (ring.current) {
        ring.current.style.transform = `scale(${(2.2 - 1.2 * phase).toFixed(3)})`
        ring.current.style.opacity = t < BEAT * REPS ? '1' : '0'
      }
      // beats that went by untapped are misses
      const passed = Math.min(REPS, Math.floor((t - 300) / BEAT))
      let changed = false
      for (let k = 0; k < passed; k++)
        if (!scored.current[k]) {
          scored.current[k] = 'miss'
          changed = true
        }
      if (changed) setGrades([...scored.current])
      if (t > BEAT * REPS + 400) {
        const good = scored.current.filter((g) => g !== 'miss').length
        setState('done')
        setGot(reward(`gym:${place.id}`, good >= 5 ? { functional: 3, emotional: 1 } : { functional: 1 }))
        return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [state, place.id])

  const go = () => {
    scored.current = []
    setGrades([])
    setFlash(null)
    setGot(null)
    start.current = performance.now()
    setState('running')
  }

  const lift = () => {
    if (state !== 'running') return
    const t = performance.now() - start.current
    // beat k lands at (k + 1) * BEAT
    const k = Math.round(t / BEAT) - 1
    if (k < 0 || k >= REPS || scored.current[k]) return
    const err = Math.abs(t - (k + 1) * BEAT)
    const g: Grade = err < 110 ? 'perfect' : err < 230 ? 'good' : 'miss'
    scored.current[k] = g
    setGrades([...scored.current])
    setFlash({ g, n: k })
  }

  const good = grades.filter((g) => g !== 'miss').length
  return (
    <div data-activity="reps">
      <ActivityTitle icon="dumbbell" title="Ten clean reps" sub="Tap Lift when the ring closes on the bar." color="#7ee2a8" />
      <div className="relative mx-auto grid h-[150px] w-[150px] place-items-center">
        <div ref={ring} className="pointer-events-none absolute h-[70px] w-[70px] rounded-full border-[3px] border-good/70" style={{ opacity: 0 }} />
        <div
          key={flash?.n ?? -1}
          className={`grid h-[70px] w-[70px] place-items-center rounded-full ${flash && flash.g !== 'miss' ? 'served-in bg-good text-ink' : 'bg-cream/[0.07] text-cream'}`}
        >
          <Icon name="dumbbell" className="h-8 w-8" />
        </div>
        {flash && (
          <span key={`f${flash.n}`} className={`reward-float absolute -top-1 font-mono text-[12px] font-bold ${flash.g === 'miss' ? 'text-bad' : flash.g === 'perfect' ? 'text-gold' : 'text-good'}`}>
            {flash.g === 'perfect' ? 'PERFECT' : flash.g === 'good' ? 'GOOD' : 'OFF BEAT'}
          </span>
        )}
      </div>
      <div className="mt-2 flex justify-center gap-1.5" aria-label={`${good} of ${REPS} reps`}>
        {Array.from({ length: REPS }, (_, i) => (
          <span key={i} className={`h-2.5 w-2.5 rounded-full ${grades[i] === 'perfect' ? 'bg-gold' : grades[i] === 'good' ? 'bg-good' : grades[i] === 'miss' ? 'bg-bad/70' : 'bg-cream/15'}`} />
        ))}
      </div>
      <div className="mt-3 flex flex-col items-center">
        {state === 'running' ? (
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault()
              lift()
            }}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault()
                lift()
              }
            }}
            data-lift
            className="h-16 w-40 rounded-2xl bg-good text-[18px] font-bold text-ink shadow-[0_14px_30px_-14px_rgba(126,226,168,0.9)] active:scale-95"
          >
            Lift
          </button>
        ) : (
          <>
            {state === 'done' && <div className="mb-2 font-display text-[18px] font-bold">{good >= 8 ? 'Beast mode.' : good >= 5 ? 'Solid set.' : 'Warm-up done.'} {good}/10</div>}
            <Btn onClick={go} data-reps-start>
              {state === 'done' ? 'Another set' : 'Start the set'}
            </Btn>
          </>
        )}
        <RewardNote reward={got} />
      </div>
    </div>
  )
}

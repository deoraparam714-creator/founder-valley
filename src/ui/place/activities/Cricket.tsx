/** Stadium nets: face an over. Swing when the ball reaches the crease. */
import { useEffect, useRef, useState } from 'react'
import type { PlaceDef } from '../../../game/places'
import { reward, type Reward } from '../visit'
import { ActivityTitle, Btn, RewardNote } from './kit'

const BALLS = 6
type Shot = { runs: number; label: string }

/** Where in its flight (0 bowler … 1 past the stumps) the ball was when you swung. */
function shotFor(p: number): Shot {
  if (p >= 0.84 && p <= 0.9) return { runs: 6, label: 'SIX!' }
  if (p >= 0.8 && p <= 0.94) return { runs: 4, label: 'FOUR' }
  if (p >= 0.72 && p <= 0.97) return { runs: 1, label: 'Single' }
  return { runs: 0, label: p < 0.72 ? 'Too early' : 'Too late' }
}

export function CricketActivity({ place }: { place: PlaceDef }) {
  const [state, setState] = useState<'idle' | 'bowling' | 'between' | 'done'>('idle')
  const [shots, setShots] = useState<Shot[]>([])
  const [last, setLast] = useState<Shot | null>(null)
  const [got, setGot] = useState<Reward | null>(null)
  const ball = useRef<HTMLDivElement>(null)
  const flight = useRef({ start: 0, ms: 1100, swung: false })
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const shotsRef = useRef<Shot[]>([])

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), [])

  const record = (s: Shot) => {
    shotsRef.current = [...shotsRef.current, s]
    setShots(shotsRef.current)
    setLast(s)
    if (shotsRef.current.length >= BALLS) {
      setState('done')
      const runs = shotsRef.current.reduce((a, b) => a + b.runs, 0)
      setGot(reward(`cricket:${place.id}`, runs >= 12 ? { emotional: 3, social: 1 } : { emotional: 2 }))
    } else {
      setState('between')
      timer.current = setTimeout(bowl, 900)
    }
  }

  function bowl() {
    flight.current = { start: performance.now(), ms: 950 + Math.random() * 400, swung: false }
    setState('bowling')
  }

  useEffect(() => {
    if (state !== 'bowling') return
    let raf = 0
    const loop = () => {
      const f = flight.current
      const p = (performance.now() - f.start) / f.ms
      if (ball.current) {
        const y = Math.min(1.05, p) * 150
        ball.current.style.transform = `translate(-50%, ${y.toFixed(1)}px) scale(${(0.55 + Math.min(1, p) * 0.7).toFixed(3)})`
      }
      if (p >= 1.05) {
        if (!f.swung) record({ runs: 0, label: 'Dot ball' })
        return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // record/bowl only touch refs and setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  const swing = () => {
    const f = flight.current
    if (state !== 'bowling' || f.swung) return
    f.swung = true
    record(shotFor((performance.now() - f.start) / f.ms))
  }
  const start = () => {
    shotsRef.current = []
    setShots([])
    setLast(null)
    setGot(null)
    bowl()
  }

  const runs = shots.reduce((a, b) => a + b.runs, 0)
  return (
    <div data-activity="cricket">
      <ActivityTitle icon="bat" title="Face an over" sub="Six balls. Swing when the ball reaches the crease." color={place.color} />
      <div className="relative mx-auto h-[200px] w-full max-w-[240px] overflow-hidden rounded-2xl bg-gradient-to-b from-[#2f6b3a] to-[#3d8048]">
        <div className="absolute inset-x-[30%] inset-y-0 bg-[#c9b27c]/70" />
        <div className="absolute inset-x-[26%] top-[78%] h-0.5 bg-cream/80" />
        <div className="absolute top-[82%] left-1/2 flex -translate-x-1/2 gap-[3px]">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-6 w-[3px] rounded-sm bg-cream" />
          ))}
        </div>
        <div ref={ball} className="absolute top-3 left-1/2 h-4 w-4 rounded-full bg-[#d7263d] shadow" style={{ transform: 'translate(-50%, 0) scale(0.55)', opacity: state === 'bowling' ? 1 : 0 }} />
        {last && state !== 'bowling' && (
          <div key={shots.length} className="served-in absolute inset-x-0 top-[38%] text-center font-display text-[26px] font-bold text-cream drop-shadow" data-shot>
            {last.label}
          </div>
        )}
      </div>
      <div className="mt-2 flex justify-center gap-1.5">
        {Array.from({ length: BALLS }, (_, i) => (
          <span key={i} className={`grid h-6 w-6 place-items-center rounded-full font-mono text-[11px] font-bold ${shots[i] ? (shots[i].runs >= 4 ? 'bg-gold text-ink' : shots[i].runs ? 'bg-good text-ink' : 'bg-cream/15 text-cream/60') : 'border border-cream/15'}`}>
            {shots[i] ? (shots[i].runs || '·') : ''}
          </span>
        ))}
      </div>
      <div className="mt-3 flex flex-col items-center">
        {state === 'bowling' || state === 'between' ? (
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault()
              swing()
            }}
            onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && (e.preventDefault(), swing())}
            data-swing
            className="h-14 w-40 rounded-2xl bg-cream text-[17px] font-bold text-ink active:scale-95"
          >
            Swing
          </button>
        ) : (
          <>
            {state === 'done' && <div className="mb-2 font-display text-[18px] font-bold">{runs} runs off the over{runs >= 18 ? '. Selectors are calling.' : runs >= 10 ? '. Solid knock.' : '.'}</div>}
            <Btn onClick={start} data-cricket-start>
              {state === 'done' ? 'Another over' : 'Take guard'}
            </Btn>
          </>
        )}
        <RewardNote reward={got} />
      </div>
    </div>
  )
}

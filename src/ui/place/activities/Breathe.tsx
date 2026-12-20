/** Thirty seconds of slow breathing by the lake or under the trees. */
import { useEffect, useRef, useState } from 'react'
import type { PlaceDef } from '../../../game/places'
import { reward, type Reward } from '../visit'
import { ActivityTitle, Btn, RewardNote } from './kit'

const TOTAL = 30
const R = 66
const C = 2 * Math.PI * R
const ease = (x: number) => 0.5 - Math.cos(Math.PI * x) / 2

export function BreatheActivity({ place }: { place: PlaceDef }) {
  const [state, setState] = useState<'idle' | 'running' | 'done'>('idle')
  const [label, setLabel] = useState('Ready when you are')
  const [got, setGot] = useState<Reward | null>(null)
  const blob = useRef<HTMLDivElement>(null)
  const ring = useRef<SVGCircleElement>(null)
  const secs = useRef<HTMLSpanElement>(null)
  const lake = place.kind === 'boatclub'
  const color = lake ? '#4fd1c5' : '#7ee2a8'

  useEffect(() => {
    if (state !== 'running') return
    const start = performance.now()
    let raf = 0
    let last = ''
    let lastSec = -1
    const loop = () => {
      const t = (performance.now() - start) / 1000
      if (t >= TOTAL) {
        setLabel('Lighter already')
        setState('done')
        setGot(reward(`breathe:${place.id}`, { emotional: 4 }))
        return
      }
      const c = t % 10
      let s: number
      let l: string
      if (c < 4) {
        s = 0.55 + 0.45 * ease(c / 4)
        l = 'Breathe in'
      } else if (c < 6) {
        s = 1
        l = 'Hold'
      } else {
        s = 1 - 0.45 * ease((c - 6) / 4)
        l = 'Breathe out'
      }
      if (blob.current) blob.current.style.transform = `scale(${s.toFixed(4)})`
      if (ring.current) ring.current.style.strokeDashoffset = (C * (t / TOTAL)).toFixed(2)
      const left = Math.ceil(TOTAL - t)
      if (secs.current && left !== lastSec) {
        lastSec = left
        secs.current.textContent = `${left}s`
      }
      if (l !== last) {
        last = l
        setLabel(l)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [state, place.id])

  return (
    <div data-activity="breathe">
      <ActivityTitle
        icon={lake ? 'waves' : 'leaf'}
        title={lake ? 'Still water' : 'Under the trees'}
        sub="Thirty seconds. In for four, hold for two, out for four."
        color={color}
      />
      <div className="relative mx-auto grid h-[176px] w-[176px] place-items-center">
        {lake &&
          [0, 1, 2].map((i) => (
            <span
              key={i}
              className="absolute inset-0 rounded-full border border-teal/20"
              style={{ animation: state === 'running' ? `ripple 3.6s ${i * 1.2}s ease-out infinite` : undefined, opacity: state === 'running' ? undefined : 0 }}
            />
          ))}
        <svg viewBox="0 0 160 160" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="80" cy="80" r={R} fill="none" stroke="rgba(255,244,230,0.08)" strokeWidth="5" />
          <circle ref={ring} cx="80" cy="80" r={R} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={state === 'done' ? C : 0} />
        </svg>
        <div
          ref={blob}
          className="grid h-[112px] w-[112px] place-items-center rounded-full"
          style={{ transform: state === 'idle' ? 'scale(0.7)' : undefined, background: `radial-gradient(circle at 35% 30%, ${color}, ${color}55 70%)`, boxShadow: `0 0 40px -6px ${color}` }}
        >
          <span ref={secs} className="font-mono text-[13px] font-bold text-ink/70">
            {state === 'done' ? '✓' : `${TOTAL}s`}
          </span>
        </div>
      </div>
      <div className="mt-2 text-center font-display text-[18px] font-bold" aria-live="polite" data-breathe-label>
        {label}
      </div>
      <div className="mt-3 flex flex-col items-center">
        {state !== 'running' && (
          <Btn onClick={() => setState('running')} data-breathe-start>
            {state === 'done' ? 'Again' : 'Start'}
          </Btn>
        )}
        {state === 'running' && (
          <Btn kind="ghost" onClick={() => setState('idle')}>
            Stop
          </Btn>
        )}
        <RewardNote reward={got} />
      </div>
      <style>{'@keyframes ripple{0%{transform:scale(.7);opacity:.7}100%{transform:scale(1.35);opacity:0}}'}</style>
    </div>
  )
}

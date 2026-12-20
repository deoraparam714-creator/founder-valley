import { useEffect, useRef, useState } from 'react'
import { useAIMode } from '../ai/adapter'
import { cleanIdea, IDEA_MAX } from '../ai/prompts'
import { millions, money } from '../game/format'
import { ORIGINS } from '../game/origins'
import { initialStats } from '../game/sim'
import { useGame, type GameMode } from '../game/store'
import { useStory } from '../game/story'
import { useNav } from '../game/nav'
import type { OriginId } from '../game/types'
import { isTouch, useIsTouch } from './touch'

const IDEAS = ['A canteen pre-order app for my college', 'UPI savings for gig delivery riders', 'Kannada-first exam prep for Tier-2 students']

const NAMES = ['Maya Okonkwo', 'Leo Park', 'Sam Iyer', 'Ava Lindqvist', 'Theo Marsh', 'Nina Castellanos', 'Ravi Desai', 'Jules Moreau']

export function Title() {
  const prev = useGame((s) => s.founder)
  const startRun = useGame((s) => s.startRun)
  const startStory = useGame((s) => s.startStory)
  const lastMode = useGame((s) => s.mode)
  const [mode, setMode] = useState<GameMode>(prev ? lastMode : 'story')
  const [origin, setOrigin] = useState<OriginId>(prev?.origin ?? 'student')
  const [name, setName] = useState(prev?.name ?? '')
  const [idea, setIdea] = useState(prev?.idea ?? '')
  const aiMode = useAIMode()
  const inputRef = useRef<HTMLInputElement>(null)
  const canStart = name.trim().length >= 2
  const touch = useIsTouch()

  const go = () => {
    if (!canStart) return
    useNav.getState().setWaypoint(null)
    if (mode === 'story') {
      useStory.getState().reset()
      startStory({ name: name.trim().slice(0, 24), origin })
      return
    }
    const pitch = aiMode.live ? cleanIdea(idea) : ''
    startRun({ name: name.trim().slice(0, 24), origin, ...(pitch.length >= 3 ? { idea: pitch } : {}) })
  }
  const story = mode === 'story'

  useEffect(() => {
    // On phones, focusing would pop the keyboard over the origin picker.
    if (isTouch()) return
    const t = setTimeout(() => inputRef.current?.focus(), 600)
    return () => clearTimeout(t)
  }, [])

  return (
    <div className="absolute inset-0 z-30 flex overflow-y-auto overscroll-contain">
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-r from-ink/95 via-ink/70 to-transparent max-lg:bg-ink/70" />
      <div className="relative m-auto grid w-full max-w-[1280px] grid-cols-1 gap-10 px-10 py-10 lg:grid-cols-[1.05fr_1fr] compact:gap-6 compact:px-4 compact:py-6">
        <div className="anim-fade-up flex flex-col justify-center">
          <div className="mb-5 flex items-center gap-3 font-mono text-[11px] font-bold tracking-[0.3em] text-gold">
            <span className="h-px w-10 bg-gold/60" /> A BENGALURU FOUNDER STORY
          </div>
          <h1 className="font-display text-[88px] leading-[0.86] max-md:text-[64px] font-black tracking-tight text-cream drop-shadow-[0_6px_30px_rgba(255,138,91,0.35)]">
            Founder
            <br />
            <span className="text-coral italic">Valley</span>
          </h1>
          <p className="mt-6 max-w-md text-[17px] leading-relaxed text-cream/80">
            A whole city: twenty neighbourhoods from Koramangala to MG Road, a metro, a lake, markets, tech parks and a thousand chai stalls. Rent a
            scooter or a truck and drive it anywhere, walk into cafés and talk to whoever is behind the counter, and when you're ready, build a startup
            with a professor watching every call.
          </p>
          <div className="mt-7 flex flex-wrap gap-2 text-[12px] text-cream/70">
            {(story
              ? ['Free roam, no clock', 'Drive cars, bikes, autos, trucks', 'Chat with players and AI keepers', 'A story to follow, if you like']
              : ['15–20 minute runs', 'Runway hits zero → game over', 'Close a seed round → you win', 'Every dilemma is a hands-on activity']
            ).map((t) => (
              <span key={t} className="rounded-full border border-cream/15 bg-cream/5 px-3 py-1">
                {t}
              </span>
            ))}
          </div>
        </div>

        <div className="glass anim-fade-up rounded-3xl p-7 compact:p-4" style={{ animationDelay: '120ms' }}>
          <div className="mb-3 font-mono text-[11px] font-bold tracking-[0.25em] text-cream/50">01 · HOW DO YOU WANT TO PLAY?</div>
          <div className="mb-6 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Mode">
            {(
              [
                ['story', 'Story', 'Explore Bengaluru', 'Free roam, drive anything, chat at every counter. No clock, no game over.', '#4fd1c5'],
                ['learn', 'Learn', 'The founder course', 'Hands-on dilemmas, an investor pitch and a debrief from Prof. Meera.', '#ff8a5b'],
              ] as const
            ).map(([id, name, sub, body, color]) => {
              const active = mode === id
              return (
                <button
                  key={id}
                  role="radio"
                  aria-checked={active}
                  data-mode={id}
                  onClick={() => setMode(id)}
                  className={`relative overflow-hidden rounded-2xl border p-4 text-left transition-all duration-200 compact:p-3 ${
                    active ? 'border-transparent bg-cream text-ink shadow-[0_18px_50px_-18px_rgba(79,209,197,0.8)]' : 'border-cream/15 bg-cream/5 hover:-translate-y-0.5 hover:border-cream/35 hover:bg-cream/10'
                  }`}
                >
                  <span className="absolute top-0 right-0 h-12 w-12 rounded-bl-[32px] opacity-90" style={{ background: color }} />
                  <div className="relative font-mono text-[10px] font-bold tracking-[0.2em] opacity-60">{name.toUpperCase()} MODE</div>
                  <div className="relative mt-0.5 font-display text-[19px] leading-tight font-bold compact:text-[16px]">{sub}</div>
                  <div className={`relative mt-1.5 text-[12px] leading-snug compact:text-[11px] ${active ? 'text-ink/70' : 'text-cream/60'}`}>{body}</div>
                </button>
              )
            })}
          </div>
          <div className="mb-4 font-mono text-[11px] font-bold tracking-[0.25em] text-cream/50">02 · CHOOSE YOUR ORIGIN</div>
          <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Origin">
            {(Object.keys(ORIGINS) as OriginId[]).map((id) => {
              const o = ORIGINS[id]
              const s = initialStats({ name: 'x', origin: id })
              const active = origin === id
              return (
                <button
                  key={id}
                  role="radio"
                  aria-checked={active}
                  onClick={() => setOrigin(id)}
                  className={`group relative overflow-hidden rounded-2xl border p-4 text-left transition-all duration-200 ${
                    active ? 'border-transparent bg-cream text-ink shadow-[0_18px_50px_-18px_rgba(255,138,91,0.8)]' : 'border-cream/15 bg-cream/5 hover:-translate-y-0.5 hover:border-cream/35 hover:bg-cream/10'
                  }`}
                >
                  <span className="absolute top-0 right-0 h-16 w-16 rounded-bl-[40px] opacity-90" style={{ background: o.color }} />
                  <div className="relative font-display text-[22px] font-bold">{o.name}</div>
                  <div className={`relative mt-0.5 text-[12.5px] italic ${active ? 'text-ink/70' : 'text-cream/60'}`}>{o.tagline}</div>
                  <div className={`relative mt-3 grid grid-cols-3 gap-1 font-mono text-[11px] max-sm:grid-cols-1 max-sm:gap-0.5 ${active ? 'text-ink/80' : 'text-cream/70'} ${story ? 'hidden' : ''}`}>
                    <span>
                      <b className="block text-[14px] max-sm:mr-1.5 max-sm:inline">{s.runway.toFixed(1)}mo</b>runway
                    </span>
                    <span>
                      <b className="block text-[14px] max-sm:mr-1.5 max-sm:inline">{money(s.cash)}</b>cash
                    </span>
                    <span>
                      <b className="block text-[14px] max-sm:mr-1.5 max-sm:inline">{s.product}</b>product
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
          <div className={`mt-4 rounded-2xl bg-ink/50 p-4 text-[13px] leading-relaxed text-cream/80 ${story ? 'hidden' : ''}`}>
            <p>{ORIGINS[origin].blurb}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 text-[12px]">
              <ul className="space-y-1">
                {ORIGINS[origin].perks.map((p) => (
                  <li key={p} className="flex gap-2">
                    <span className="text-good">▲</span>
                    {p}
                  </li>
                ))}
              </ul>
              <ul className="space-y-1">
                {ORIGINS[origin].risks.map((p) => (
                  <li key={p} className="flex gap-2">
                    <span className="text-bad">▼</span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <label htmlFor="founder-name" className="mt-6 mb-2 block font-mono text-[11px] font-bold tracking-[0.25em] text-cream/50">
            03 · NAME YOUR FOUNDER
          </label>
          <div className="flex gap-2">
            <input
              id="founder-name"
              ref={inputRef}
              value={name}
              maxLength={24}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && go()}
              placeholder="Type a name…"
              className="min-w-0 flex-1 rounded-xl border border-cream/15 bg-ink/60 px-4 py-3 font-display text-[20px] text-cream placeholder:text-cream/30 focus:border-gold focus:outline-none"
            />
            <button
              onClick={() => setName(NAMES[(Math.random() * NAMES.length) | 0])}
              className="rounded-xl border border-cream/15 bg-cream/5 px-4 text-[13px] text-cream/80 hover:bg-cream/10"
              title="Random name"
            >
              Surprise me
            </button>
          </div>

          {aiMode.live && !story && (
            <div className="anim-fade-up">
              <label htmlFor="founder-idea" className="mt-6 mb-2 block font-mono text-[11px] font-bold tracking-[0.25em] text-cream/50">
                04 · YOUR OWN STARTUP <span className="text-cream/35">(OPTIONAL)</span>
              </label>
              <textarea
                id="founder-idea"
                data-idea
                rows={2}
                value={idea}
                maxLength={IDEA_MAX}
                onChange={(e) => setIdea(e.target.value.replace(/\n/g, ' '))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    go()
                  }
                }}
                placeholder="What are you building? One line is enough."
                className="w-full resize-none rounded-xl border border-cream/15 bg-ink/60 px-4 py-3 text-[15px] leading-snug text-cream placeholder:text-cream/30 focus:border-gold focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {IDEAS.map((t) => (
                  <button
                    key={t}
                    onClick={() => setIdea(t)}
                    className="rounded-full border border-cream/15 bg-cream/5 px-2.5 py-1 text-[11.5px] text-cream/70 hover:bg-cream/10"
                  >
                    {t}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[12px] leading-snug text-cream/55">
                Prof. Meera rewrites every dilemma, the investor meeting and her debrief around your idea. The numbers stay the same. Leave it blank for
                the standard story.
              </p>
            </div>
          )}

          <button
            onClick={go}
            data-start
            disabled={!canStart}
            className="group mt-6 flex w-full items-center justify-between rounded-2xl bg-coral px-6 py-4 text-left text-ink transition-all duration-200 hover:bg-peach disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>
              <span className="block font-display text-[22px] font-black">{story ? 'Explore Bengaluru' : 'Enter Bengaluru'}</span>
              <span className="block text-[12px] text-ink/70">
                {story
                  ? 'Start outside your PG on 80 Feet Road. The city is open.'
                  : `Goal: close a seed round above ${millions(initialStats({ name: 'x', origin }).valuation)} before the money runs out.`}
              </span>
            </span>
            <span className="text-3xl transition-transform group-hover:translate-x-1">→</span>
          </button>
          <div className="mt-4 flex items-center justify-between text-[11px] text-cream/45">
            <span>{touch ? 'Drag to walk · tap to act · map at the top' : 'WASD walk · E enter or drive · M map'}</span>
            <span className={aiMode.live ? 'text-teal' : ''}>● {aiMode.label}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

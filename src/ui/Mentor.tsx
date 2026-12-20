import { useEffect, useRef, useState } from 'react'
import { millions, runwayLabel } from '../game/format'
import { useGame } from '../game/store'
import type { Resources } from '../game/types'
import { useIsTouch } from './touch'
import { DeltaChips } from './VenueModal'
import { speak, stopSpeaking, useVoice, voiceSupported } from './voice'

export const MENTOR = { name: 'Prof. Meera Iyer', role: 'Your mentor', short: 'Meera' }

export function useTypewriter(text: string, cps = 60) {
  const [n, setN] = useState(0)
  useEffect(() => {
    setN(0)
    if (!text) return
    let i = 0
    const id = setInterval(() => {
      i += 1
      setN(i)
      if (i >= text.length) clearInterval(id)
    }, 1000 / cps)
    return () => clearInterval(id)
  }, [text, cps])
  return { shown: text.slice(0, n), done: n >= text.length, skip: () => setN(text.length) }
}

/** Illustrated bust: a Bengaluru professor in a maroon silk saree, reading glasses, silver streak. */
export function MentorPortrait({ size = 96, talking = false }: { size?: number; talking?: boolean }) {
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div className="absolute inset-0 rounded-full bg-gradient-to-br from-teal via-gold to-coral" />
      <svg viewBox="0 0 160 160" className="absolute inset-[3px]" style={{ width: size - 6, height: size - 6 }}>
        <defs>
          <clipPath id="mentor-clip">
            <circle cx="80" cy="80" r="80" />
          </clipPath>
        </defs>
        <g clipPath="url(#mentor-clip)">
          <rect width="160" height="160" fill="#2a2147" />
          <circle cx="128" cy="34" r="26" fill="#3a2f5e" />
          {/* bun behind the head */}
          <circle cx="80" cy="34" r="17" fill="#1f1722" />
          {/* blouse + saree drape */}
          <path d="M18 160 C 24 122, 50 108, 80 108 C 110 108, 136 122, 142 160 Z" fill="#1f7a72" />
          <path d="M34 160 C 52 132, 74 116, 112 110 C 126 118, 136 132, 140 160 Z" fill="#8c2f4a" />
          <path d="M50 160 C 66 136, 86 122, 116 114" stroke="#e8b04a" strokeWidth="5" fill="none" />
          <path d="M44 160 C 60 134, 82 120, 112 112" stroke="#f4cf72" strokeWidth="1.5" fill="none" opacity="0.8" />
          {/* neck */}
          <path d="M70 92 L70 110 Q80 116 90 110 L90 92 Z" fill="#9b5e35" />
          {/* face */}
          <ellipse cx="80" cy="70" rx="27" ry="31" fill="#b0703f" />
          <ellipse cx="80" cy="80" rx="22" ry="18" fill="#a8683a" opacity="0.35" />
          {/* earrings */}
          <circle cx="53" cy="80" r="3.2" fill="#f4cf72" />
          <circle cx="107" cy="80" r="3.2" fill="#f4cf72" />
          {/* hair, centre parting, silver streak */}
          <path d="M52 72 C 48 40, 64 34, 80 34 C 98 34, 112 42, 108 72 C 106 58, 100 48, 82 45 C 66 45, 56 54, 52 72 Z" fill="#231a26" />
          <path d="M80 35 C 70 37, 62 43, 58 54" stroke="#c9c3d6" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M80 35 L80 46" stroke="#3b2f45" strokeWidth="1.6" />
          {/* bindi */}
          <circle cx="80" cy="56" r="2.4" fill="#d6344f" />
          {/* brows */}
          <path d="M62 60 Q 69 56 75 59" stroke="#231a26" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M85 59 Q 91 56 98 60" stroke="#231a26" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          {/* glasses */}
          <rect x="60" y="63" width="17" height="12" rx="5" fill="#fff4e6" fillOpacity="0.12" stroke="#e8b04a" strokeWidth="1.8" />
          <rect x="83" y="63" width="17" height="12" rx="5" fill="#fff4e6" fillOpacity="0.12" stroke="#e8b04a" strokeWidth="1.8" />
          <path d="M77 68 L83 68" stroke="#e8b04a" strokeWidth="1.6" />
          <circle cx="68.5" cy="69" r="2.1" fill="#1b1530" />
          <circle cx="91.5" cy="69" r="2.1" fill="#1b1530" />
          {/* nose */}
          <path d="M80 72 Q 78 80 81 82" stroke="#8a5230" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          {/* mouth */}
          {talking ? (
            <ellipse cx="80" cy="89" rx="6" ry="4" fill="#5a2230" className="mentor-talk" />
          ) : (
            <path d="M71 88 Q 80 94 89 88" stroke="#6b2a33" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          )}
        </g>
      </svg>
      {talking && <span className="absolute right-0 bottom-1 h-3.5 w-3.5 rounded-full border-2 border-ink bg-good" />}
    </div>
  )
}

function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none" />
      {on ? (
        <>
          <path d="M16 9a4 4 0 0 1 0 6" />
          <path d="M18.5 6.5a7.5 7.5 0 0 1 0 11" />
        </>
      ) : (
        <path d="M16 9l5 6M21 9l-5 6" />
      )}
    </svg>
  )
}

/** Global narration switch. Hidden where the browser has no speech. */
export function VoiceToggle({ className = '' }: { className?: string }) {
  const on = useVoice((s) => s.on)
  const toggle = useVoice((s) => s.toggle)
  if (!voiceSupported) return null
  return (
    <button
      onClick={toggle}
      aria-pressed={on}
      title={on ? 'Narration on: tap to mute' : 'Narration off: tap to hear the mentor'}
      className={`glass pointer-events-auto flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.15em] ${on ? 'text-gold' : 'text-cream/55'} ${className}`}
    >
      <SpeakerIcon on={on} />
      <span className="compact:hidden">{on ? 'VOICE' : 'MUTED'}</span>
    </button>
  )
}

/**
 * The mentor pops in and narrates a line: portrait, name plate, typed text, read aloud.
 * Tap the bubble to finish the text at once.
 */
export function MentorLine({
  text,
  onDone,
  size,
  tone = 'dark',
  autoSpeak = true,
}: {
  text: string
  onDone?: () => void
  size?: number
  tone?: 'dark' | 'paper'
  autoSpeak?: boolean
}) {
  const touch = useIsTouch()
  const tw = useTypewriter(text, 62)
  const speaking = useVoice((s) => s.speaking === 'mentor')
  const voiceOn = useVoice((s) => s.on)
  const doneRef = useRef(false)

  useEffect(() => {
    doneRef.current = false
    if (autoSpeak) speak(text, 'mentor')
    return () => stopSpeaking()
  }, [text, autoSpeak])

  useEffect(() => {
    if (tw.done && !doneRef.current) {
      doneRef.current = true
      onDone?.()
    }
  }, [tw.done, onDone])

  const narrow = typeof window !== 'undefined' && window.innerWidth < 640
  const px = size ?? (narrow ? 76 : touch ? 112 : 104)
  const paper = tone === 'paper'
  return (
    <div className="flex items-start gap-3 md:gap-4">
      <div className="anim-mentor-pop flex flex-col items-center">
        <MentorPortrait size={px} talking={speaking || !tw.done} />
        {px >= 70 && (
          <span className={`mt-1.5 rounded-full px-2 py-0.5 font-mono text-[9px] font-bold tracking-[0.14em] whitespace-nowrap ${paper ? 'bg-ink/10 text-ink/60' : 'bg-gold/15 text-gold'}`}>
            MENTOR
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className={`mb-1 flex items-center gap-2 font-mono text-[10px] font-bold tracking-[0.2em] ${paper ? 'text-ink/55' : 'text-gold'}`}>
          <span>{MENTOR.name.toUpperCase()}</span>
          {voiceSupported && voiceOn && tw.done && (
            <button
              onClick={() => speak(text, 'mentor')}
              className={`rounded-full px-2 py-0.5 tracking-[0.12em] ${paper ? 'bg-ink/10 text-ink/70' : 'bg-cream/10 text-cream/70 hover:text-cream'}`}
            >
              ▶ AGAIN
            </button>
          )}
        </div>
        <div
          onClick={() => tw.skip()}
          className={`relative cursor-pointer rounded-2xl rounded-tl-md px-4 py-3 text-[15.5px] leading-relaxed compact:text-[14.5px] ${
            paper ? 'bg-ink/[0.06] text-ink' : 'border border-cream/10 bg-cream/[0.07] text-cream'
          }`}
        >
          {/* reserve the final height so the card doesn't grow while typing */}
          <span className="invisible block" aria-hidden>
            {text}
          </span>
          <span className={`absolute inset-0 px-4 py-3 ${!tw.done ? 'caret' : ''}`}>{tw.shown}</span>
        </div>
      </div>
    </div>
  )
}

const introSeen = new WeakSet<object>()

/** First steps on the street: the mentor introduces herself and the three doors. */
export function StreetIntro() {
  const founder = useGame((s) => s.founder)
  const start = useGame((s) => s.startStats)
  const logLen = useGame((s) => s.log.length)
  const mode = useGame((s) => s.mode)
  const touch = useIsTouch()
  const [open, setOpen] = useState(() => !introSeen.has(start) && logLen === 0)
  if (!open || !founder) return null
  const close = () => {
    introSeen.add(start)
    stopSpeaking()
    setOpen(false)
  }
  const first = founder.name.split(' ')[0]
  const storyText =
    `Namaste, ${first}! I'm Professor Meera Iyer. Welcome to Bengaluru. Today there's no clock and no investor, just the city. ` +
    `Ravi's Chai Point is right across the road on Food Street: start there and ask him what's up. Rent a scooter when you're ready to go further. ` +
    (touch
      ? 'Drag to walk, tap the yellow button to enter places or drive, and tap the little map for the whole city.'
      : 'Walk with W A S D, press E to enter places or drive, and M for the map.')
  const text = mode === 'story' ? storyText :
    `Namaste, ${first}! I'm Professor Meera Iyer, and I'll be your mentor. Welcome to Koramangala. ` +
    (founder.idea ? `So, you're building this: ${founder.idea.replace(/[.!?]+$/, '')}. Good. Every decision today is about that. ` : '') +
    `You have ${runwayLabel(start.runway)} months of runway. Kaapi Katte is where you talk money and people, Jugaad Labs is where you build, ` +
    `and Kaveri Ridge Capital is where you pitch. Close a round above ${millions(start.valuation)} before the money runs out. ` +
    (touch ? 'Drag anywhere to walk, or tap a place at the bottom to go straight there.' : 'Walk with W A S D, or click a place at the bottom to go straight there.')
  return (
    <div className="absolute inset-x-0 bottom-0 z-[35] flex justify-center p-3 md:bottom-6">
      <div className="glass anim-fade-up w-full max-w-[640px] rounded-3xl p-4 md:p-5">
        <MentorLine text={text} />
        <div className="mt-3 flex justify-end">
          <button onClick={close} className="rounded-xl bg-coral px-6 py-2.5 font-semibold text-ink hover:bg-peach">
            Let's go
          </button>
        </div>
      </div>
    </div>
  )
}

/** Market news, brought to you by the mentor (replaces the old wire toast). */
export function MentorNews() {
  const wire = useGame((s) => s.wire)
  const dismiss = useGame((s) => s.dismissWire)
  const speaking = useVoice((s) => s.speaking === 'mentor')
  useEffect(() => {
    if (!wire) return
    speak(`Did you see this? ${wire.event.headline}. ${wire.event.body}`, 'mentor')
    const t = setTimeout(dismiss, 16000)
    return () => {
      clearTimeout(t)
      stopSpeaking()
    }
  }, [wire, dismiss])
  if (!wire) return null
  const d = wire.event.resourceDelta as Partial<Resources>
  return (
    <div key={wire.id} className="anim-slide-in absolute right-3 bottom-20 left-3 z-40 md:left-auto md:w-[420px]">
      <div className="glass overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between bg-coral px-4 py-1.5 font-mono text-[10px] font-bold tracking-[0.25em] text-ink">
          <span>● NEWS FROM {MENTOR.short.toUpperCase()}</span>
          <span className="opacity-60">{wire.source === 'gemini' ? 'LIVE' : 'BREAKING'}</span>
        </div>
        <div className="flex gap-3 p-4">
          <MentorPortrait size={52} talking={speaking} />
          <div className="min-w-0 flex-1">
            <div className="text-[12px] text-cream/60 italic">"Did you see this?"</div>
            <div className="font-display text-[18px] leading-tight font-bold">{wire.event.headline}</div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-cream/75">{wire.event.body}</p>
            <div className="mt-3 flex items-center justify-between gap-2">
              <DeltaChips delta={d} />
              <button onClick={dismiss} className="shrink-0 rounded-lg px-2 py-1 text-[12px] text-cream/60 hover:text-cream">
                Got it
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

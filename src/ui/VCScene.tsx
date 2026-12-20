import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ai, type AISource } from '../ai/adapter'
import { VC_FIRM, VC_NAME } from '../ai/mock/vc'
import { microReaction, readiness, scoreFreeText, scoreTone, type FinalVerdict } from '../ai/vcRules'
import { millions, money, runwayLabel, compact } from '../game/format'
import { useGame } from '../game/store'
import type { VCAnswer, VCAnswerOption, VCInterrogation } from '../game/types'
import { useIsTouch } from './touch'
import { speak, stopSpeaking, useVoice } from './voice'
import './activities/activities.css'
import { useReducedMotion } from './activities/kit'

type Line = { who: 'vc' | 'you' | 'stage'; text: string; id: number }

function useTypewriter(text: string, cps = 55) {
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

function MeetingClock() {
  const [s, setS] = useState(15 * 60)
  useEffect(() => {
    const id = setInterval(() => setS((v) => Math.max(0, v - 1)), 1000)
    return () => clearInterval(id)
  }, [])
  const mm = String(Math.floor(s / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return (
    <span className={`font-mono text-[13px] font-bold tabular-nums ${s < 600 ? 'text-coral' : 'text-cream/70'}`}>
      {mm}:{ss}
    </span>
  )
}

/** mood −1 (cold) … 1 (warm) moves his brows and mouth (display only). */
function Avatar({ size = 150, talking = false, mood = 0 }: { size?: number; talking?: boolean; mood?: number }) {
  const warm = mood > 0.3
  const cold = mood < -0.3
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <div className="absolute inset-0 rounded-full bg-gradient-to-br from-gold via-coral to-mauve opacity-90" />
      <svg viewBox="0 0 150 150" className="absolute inset-0">
        <circle cx="75" cy="75" r="70" fill="#231b3d" />
        {/* navy blazer, white open-collar shirt */}
        <path d="M22 150 C 28 112, 52 100, 75 100 C 98 100, 122 112, 128 150 Z" fill="#26324f" />
        <path d="M62 102 L75 132 L88 102 Z" fill="#f2efe9" />
        <path d="M62 102 L70 114 L75 104 Z M88 102 L80 114 L75 104 Z" fill="#dcd6cc" />
        {/* neck + head */}
        <rect x="66" y="84" width="18" height="20" rx="6" fill="#8a5432" />
        <ellipse cx="75" cy="63" rx="24" ry="28" fill="#a1653b" />
        {/* short black hair, side part, a little grey at the temples */}
        <path d="M50 62 C 48 36, 62 31, 77 31 C 94 31, 103 40, 101 62 C 99 50, 92 44, 80 43 C 70 44, 60 46, 55 64 Z" fill="#17121c" />
        <path d="M51 60 L54 66 M99 60 L96 66" stroke="#9c97a8" strokeWidth="2.4" strokeLinecap="round" />
        {/* trimmed beard */}
        <path d="M52 66 C 54 86, 64 92, 75 92 C 86 92, 96 86, 98 66 C 95 78, 88 84, 75 84 C 62 84, 55 78, 52 66 Z" fill="#1f1820" opacity="0.92" />
        <path d="M66 78 Q 75 74 84 78" stroke="#1f1820" strokeWidth="3" fill="none" strokeLinecap="round" />
        {/* brows + eyes */}
        <path d={warm ? 'M60 54 Q 66 50 71 53' : cold ? 'M60 55 Q 66 55 71 58' : 'M60 56 Q 66 53 71 56'} stroke="#17121c" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <path d={warm ? 'M79 53 Q 84 50 90 54' : cold ? 'M79 58 Q 84 55 90 55' : 'M79 56 Q 84 53 90 56'} stroke="#17121c" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <circle cx="66" cy="62" r="2.2" fill="#17121c" />
        <circle cx="85" cy="62" r="2.2" fill="#17121c" />
        <path d="M75 64 Q 73 71 76 73" stroke="#7a4626" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        {talking ? (
          <ellipse cx="75" cy="81" rx="5" ry="3.2" fill="#3a1a1f" className="mentor-talk" />
        ) : (
          <path d={warm ? 'M68 80 Q 75 85 82 80' : cold ? 'M69 82 Q 75 79 81 82' : 'M69 81 L81 81'} stroke="#3a1a1f" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        )}
      </svg>
      {size >= 80 && <span className="absolute right-2 bottom-3 h-4 w-4 rounded-full border-2 border-ink bg-good" />}
    </div>
  )
}

export function VCScene() {
  const ctxFn = useGame((s) => s.ctx)
  const stats = useGame((s) => s.stats)
  const touch = useIsTouch()
  const startStats = useGame((s) => s.startStats)
  const resolvePitch = useGame((s) => s.resolvePitch)
  const leaveVC = useGame((s) => s.leaveVC)
  const visitsNow = useGame((s) => s.vcHistory.length)
  const [visits] = useState(visitsNow) // meeting count as of walking in

  const [plan, setPlan] = useState<VCInterrogation | null>(null)
  const [source, setSource] = useState<AISource>('mock')
  const [lines, setLines] = useState<Line[]>([])
  const [typing, setTypingState] = useState<Line | null>(null)
  const typingRef = useRef<Line | null>(null)
  const setTyping = (l: Line | null) => {
    typingRef.current = l
    setTypingState(l)
  }
  const [qIndex, setQIndex] = useState(-1)
  const [answers, setAnswers] = useState<VCAnswer[]>([])
  const [stage, setStage] = useState<'loading' | 'talking' | 'answer' | 'deliberating' | 'verdict'>('loading')
  const [verdict, setVerdict] = useState<FinalVerdict | null>(null)
  const [free, setFree] = useState('')
  const [showFree, setShowFree] = useState(false)
  const queue = useRef<Line[]>([])
  const after = useRef<null | (() => void)>(null)
  const lineId = useRef(0)
  const scroller = useRef<HTMLDivElement>(null)
  const startedRef = useRef(false)
  const reduced = useReducedMotion()

  // ---- reading the room (display only: nothing here changes what is scored or sent)
  const [roomBase] = useState(() => Math.max(20, Math.min(80, 46 + readiness(ctxFn()).base * 6)))
  const room = Math.max(3, Math.min(97, roomBase + answers.reduce((a, b) => a + b.score, 0) * 9))
  const mood = (room - 50) / 50
  const lastScore = answers.length ? answers[answers.length - 1].score : null
  // the answer you picked lifts off before he reacts
  const [deliver, setDeliver] = useState<number | null>(null)
  const delivering = useRef(false)
  // per-question composure clock: pressure only, it never changes the score
  const [left, setLeft] = useState(1)
  const leftRef = useRef(1)
  const expiredFor = useRef(-1)

  const say = (items: Omit<Line, 'id'>[], then?: () => void) => {
    queue.current.push(...items.map((l) => ({ ...l, id: ++lineId.current })))
    after.current = then ?? null
    setStage('talking')
    if (!typingRef.current) setTyping(queue.current.shift() ?? null)
  }

  const tw = useTypewriter(typing?.text ?? '', typing?.who === 'stage' ? 70 : 52)
  const vcSpeaking = useVoice((v) => v.speaking === 'vc')
  const vcTalking = vcSpeaking || (typing?.who === 'vc' && !tw.done)

  // Vikram's lines are read aloud as they start typing; queued so back-to-back lines don't cut each other off.
  useEffect(() => {
    if (typing?.who === 'vc') speak(typing.text, 'vc', { queue: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typing?.id])
  useEffect(() => () => stopSpeaking(), [])

  // advance the line queue when typing finishes
  useEffect(() => {
    if (!typing || !tw.done) return
    const t = setTimeout(
      () => {
        setLines((l) => [...l, typing])
        const next = queue.current.shift() ?? null
        setTyping(next)
        if (!next && after.current) {
          const fn = after.current
          after.current = null
          fn()
        }
      },
      typing.who === 'stage' ? 450 : 650,
    )
    return () => clearTimeout(t)
  }, [typing, tw.done])

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [lines, typing, tw.shown, stage])

  // fetch questions once
  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    ai.vcQuestions(ctxFn()).then((r) => {
      setPlan(r.data)
      setSource(r.source)
      say(
        [
          { who: 'stage', text: `Ninth floor, off MG Road. Glass walls, a view of the Cubbon Park trees. ${VC_NAME} is already seated, your numbers open on his screen.` },
          { who: 'vc', text: r.data.opener ?? 'I have three questions.' },
          { who: 'vc', text: r.data.questions[0] },
        ],
        () => {
          setQIndex(0)
          setStage('answer')
        },
      )
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const answer = (text: string, tone: VCAnswerOption['tone'] | 'free') => {
    if (!plan || stage !== 'answer') return
    stopSpeaking()
    const r = readiness(ctxFn())
    const score = tone === 'free' ? scoreFreeText(text) : scoreTone(tone, r)
    const a: VCAnswer = { question: plan.questions[qIndex], answer: text, tone, score }
    const next = [...answers, a]
    setAnswers(next)
    const youLine: Line = { who: 'you', text, id: ++lineId.current }
    setLines((l) => [...l, youLine])
    setFree('')
    setShowFree(false)
    const nextQ = qIndex + 1
    const reaction: Omit<Line, 'id'> = { who: 'stage', text: microReaction(score, qIndex + visits) }
    if (nextQ < plan.questions.length) {
      say([reaction, { who: 'vc', text: plan.questions[nextQ] }], () => {
        setQIndex(nextQ)
        setStage('answer')
      })
    } else {
      say([reaction, { who: 'stage', text: 'He closes his laptop and looks at you for a long second.' }], () => {
        setStage('deliberating')
        ai.vcVerdict(ctxFn(), next).then((res) => {
          setVerdict(res.data)
          if (res.source !== 'mock') setSource(res.source)
          resolvePitch(next, res.data)
          say([{ who: 'vc', text: res.data.reaction }], () => setStage('verdict'))
        })
      })
    }
  }

  const pick = (i: number) => {
    const o = plan?.options?.[qIndex]?.[i]
    if (!o || stage !== 'answer' || delivering.current) return
    if (reduced) {
      answer(o.text, o.tone)
      return
    }
    delivering.current = true
    setDeliver(i)
    window.setTimeout(() => {
      delivering.current = false
      setDeliver(null)
      answer(o.text, o.tone)
    }, 300)
  }

  useEffect(() => {
    leftRef.current = 1
    setLeft(1)
  }, [qIndex])
  useEffect(() => {
    if (stage !== 'answer' || showFree) return
    const start = performance.now() - (1 - leftRef.current) * QUESTION_MS
    const id = window.setInterval(() => {
      const f = Math.max(0, 1 - (performance.now() - start) / QUESTION_MS)
      leftRef.current = f
      setLeft(f)
      if (f === 0) {
        window.clearInterval(id)
        if (expiredFor.current !== qIndex) {
          expiredFor.current = qIndex
          setLines((l) => [...l, { who: 'stage', text: WAITING[qIndex % WAITING.length], id: ++lineId.current }])
        }
      }
    }, 200)
    return () => window.clearInterval(id)
  }, [stage, showFree, qIndex])

  // keyboard: 1-3 to answer, space to skip typing (layout effect: re-subscribes in the same commit as stage changes)
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'TEXTAREA') return
      if (e.key === ' ' && typing) {
        e.preventDefault()
        tw.skip()
      }
      if (stage === 'answer' && plan?.options) {
        const n = parseInt(e.key, 10)
        const opts = plan.options[qIndex]
        if (n >= 1 && n <= opts.length) pick(n - 1)
        if (n === opts.length + 1) setShowFree(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const opts = plan?.options?.[qIndex] ?? []
  const s = stats
  const outcomeStyle =
    verdict?.outcome === 'fund'
      ? { label: 'TERM SHEET', cls: 'border-good text-good' }
      : verdict?.outcome === 'maybe'
        ? { label: 'COME BACK', cls: 'border-gold text-gold' }
        : { label: 'PASS', cls: 'border-bad text-bad' }

  return (
    <div className="absolute inset-0 z-30 flex items-stretch justify-center bg-ink/75 px-6 pt-28 pb-6 backdrop-blur-md compact:bg-ink/85 compact:px-2 compact:pt-2 compact:pb-2">
      <div className="anim-fade-up grid h-full w-full max-w-[1180px] grid-cols-[300px_1fr] gap-5 compact:grid-cols-1 compact:grid-rows-[auto_minmax(0,1fr)] compact:gap-2">
        {/* phones: the partner + her screen as one strip */}
        <header className="glass hidden items-center gap-3 rounded-2xl px-3 py-2 compact:flex">
          <Avatar size={44} talking={vcTalking} mood={mood} />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate font-display text-[15px] font-bold">{VC_NAME}</div>
            <div className="truncate font-mono text-[10.5px] text-cream/60">
              MRR <b className={s.mrr < 1 ? 'text-coral' : 'text-cream'}>{money(s.mrr)}</b> · burn <b className="text-cream">{money(s.burn)}</b> · runway{' '}
              <b className={s.runway < 3 ? 'text-coral' : 'text-cream'}>{runwayLabel(s.runway)}</b> · you own <b className="text-cream">{s.equity}%</b>
            </div>
          </div>
          <MeetingClock />
        </header>
        {/* left: the partner + what she sees */}
        <aside className="glass flex flex-col rounded-3xl p-5 compact:hidden">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-bold tracking-[0.22em] text-gold">PARTNER MEETING</span>
            <MeetingClock />
          </div>
          <div className="mt-4 flex flex-col items-center text-center">
            <Avatar talking={vcTalking} mood={mood} />
            <div className="mt-3 font-display text-[24px] font-bold">{VC_NAME}</div>
            <div className="text-[12px] text-cream/60">Partner · {VC_FIRM}</div>
            <div className="mt-1 text-[11px] text-cream/40 italic">"Backed 30 founders. Said no to 3,000."</div>
          </div>
          <div className="mt-5 rounded-2xl border border-cream/10 bg-ink/60 p-3.5">
            <div className="mb-2 font-mono text-[9.5px] font-bold tracking-[0.2em] text-cream/45">ON HIS SCREEN</div>
            {[
              ['MRR', money(s.mrr), s.mrr < 1],
              ['Monthly burn', money(s.burn), s.burn > 15 && s.mrr < 2],
              ['Runway', `${runwayLabel(s.runway)} mo`, s.runway < 3],
              ['Users', compact(s.users), false],
              ['Founder equity', `${s.equity}%`, s.equity < 80],
              ['Implied value', millions(s.valuation), s.valuation <= startStats.valuation],
              ...(s.lastPricedPost ? [['Last priced', millions(s.lastPricedPost), s.lastPricedPost > s.valuation] as const] : []),
            ].map(([k, v, warn]) => (
              <div key={k as string} className="flex items-center justify-between border-b border-cream/5 py-1.5 text-[12.5px] last:border-0">
                <span className="text-cream/60">{k}</span>
                <span className={`font-mono font-bold ${warn ? 'text-coral' : 'text-cream'}`}>
                  {v}
                  {warn && <span className="ml-1.5 text-[10px]">●</span>}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-auto pt-4 text-[11px] text-cream/40">
            {source === 'gemini' ? '● Live: Gemini is playing Vikram' : source === 'fallback' ? '● Gemini unavailable — scripted fallback' : '● Scripted AI'}
            {visits > 0 && <span className="block">Meeting #{visits + 1}</span>}
          </div>
        </aside>

        {/* right: the conversation */}
        <section className="glass grain relative flex min-h-0 flex-col overflow-hidden rounded-3xl">
          <RoomMeter value={room} last={lastScore} count={answers.length} reduced={reduced} />
          <div ref={scroller} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-7 compact:space-y-3 compact:p-4" onClick={() => typing && tw.skip()}>
            {stage === 'loading' && (
              <div className="space-y-3">
                <div className="shimmer h-4 w-2/3 rounded" />
                <div className="shimmer h-4 w-1/2 rounded" />
                <div className="text-[13px] text-cream/50">He's reading your data room…</div>
              </div>
            )}
            {[...lines, ...(typing ? [{ ...typing, text: tw.shown, typingNow: true }] : [])].map((l) => (
              <DialogueLine key={l.id} line={l} typingNow={'typingNow' in l} />
            ))}
            {stage === 'deliberating' && !typing && (
              <div className="flex items-center gap-2 text-[13px] text-cream/50">
                <span className="inline-flex gap-1">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-cream/60" style={{ animationDelay: `${i * 120}ms` }} />
                  ))}
                </span>
                Vikram is deciding.
              </div>
            )}
            {stage === 'verdict' && verdict && (
              <div className="anim-fade-up pt-2">
                <div className={`inline-block rounded-lg border-[3px] px-4 py-1.5 font-mono text-[20px] font-black tracking-[0.2em] ${outcomeStyle.cls}`} style={{ animation: 'stamp 0.5s cubic-bezier(.2,1.4,.4,1) both' }}>
                  {outcomeStyle.label}
                </div>
                {verdict.terms && (
                  <div className="paper mt-4 max-w-md rounded-2xl p-5 shadow-2xl">
                    <div className="font-mono text-[10px] font-bold tracking-[0.25em] text-ink/50">SUMMARY OF TERMS · SEED PREFERRED</div>
                    <div className="mt-1 font-display text-[22px] font-bold">{VC_FIRM}</div>
                    <div className="mt-3 grid grid-cols-2 gap-y-2 text-[13px]">
                      <span className="text-ink/60">Investment</span>
                      <b className="text-right font-mono">{money(verdict.terms.raise)}</b>
                      <span className="text-ink/60">Pre-money valuation</span>
                      <b className="text-right font-mono">{millions(verdict.terms.preMoney)}</b>
                      <span className="text-ink/60">Post-money</span>
                      <b className="text-right font-mono">{millions(verdict.terms.postMoney)}</b>
                      <span className="text-ink/60">Dilution this round</span>
                      <b className="text-right font-mono">{verdict.terms.dilution}%</b>
                      <span className="text-ink/60">You'll own</span>
                      <b className="text-right font-mono">{s.equity}%</b>
                    </div>
                    <div className="mt-3 text-[11px] text-ink/50">1x non-participating liquidation preference · one board seat · standard pro-rata</div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* answer area */}
          <div className="border-t border-cream/10 bg-ink/40 p-5 compact:p-3">
            {stage === 'answer' && (
              <div className="anim-fade-up">
                <div className="mb-2.5 flex items-center justify-between font-mono text-[10px] font-bold tracking-[0.2em] text-cream/45">
                  <span>{touch ? '' : 'YOUR ANSWER · '}QUESTION {qIndex + 1} OF {plan?.questions.length}</span>
                  {!touch && <span>1–{opts.length + 1} TO CHOOSE</span>}
                </div>
                <div className="mb-3 flex items-center gap-2" data-vc-timer={Math.round(left * 100)}>
                  <span className="h-1 flex-1 overflow-hidden rounded-full bg-cream/10">
                    <span
                      className="block h-full rounded-full"
                      style={{
                        width: `${left * 100}%`,
                        background: left > 0.5 ? '#4fd1c5' : left > 0.2 ? '#ffd166' : '#ff8a5b',
                        transition: reduced ? 'none' : 'width .2s linear, background-color .4s',
                      }}
                    />
                  </span>
                  <span className={`font-mono text-[9.5px] font-bold tracking-[0.18em] ${left > 0.2 ? 'text-cream/40' : 'text-coral'}`}>
                    {showFree ? 'TAKE YOUR TIME' : left > 0.2 ? 'HE IS LISTENING' : 'HE IS WAITING'}
                  </span>
                </div>
                {!showFree ? (
                  <div className="grid gap-2">
                    {opts.map((o, i) => (
                      <button
                        key={i}
                        onClick={() => pick(i)}
                        className={`group flex items-start gap-3 rounded-xl border border-cream/12 bg-cream/[0.04] px-4 py-3 text-left text-[14px] leading-snug transition-all compact:px-3 compact:py-2.5 compact:text-[13.5px] hover:-translate-y-0.5 hover:border-transparent hover:bg-cream hover:text-ink focus-visible:bg-cream focus-visible:text-ink ${
                          deliver === i ? 'act-deliver border-transparent bg-cream text-ink' : deliver !== null ? 'opacity-30' : ''
                        }`}
                      >
                        <span className="mt-px font-mono text-[12px] font-bold text-cream/45 group-hover:text-ink/50">{i + 1}</span>
                        <span>"{o.text}"</span>
                      </button>
                    ))}
                    <button
                      onClick={() => setShowFree(true)}
                      className="rounded-xl border border-dashed border-cream/20 px-4 py-2.5 text-left text-[13px] text-cream/60 hover:border-gold hover:text-gold"
                    >
                      <span className="mr-3 font-mono text-[12px] font-bold">{opts.length + 1}</span>Say it in your own words…
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <textarea
                      autoFocus
                      value={free}
                      onChange={(e) => setFree(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey && free.trim().length > 2) {
                          e.preventDefault()
                          answer(free.trim(), 'free')
                        }
                        if (e.key === 'Escape') setShowFree(false)
                      }}
                      rows={2}
                      maxLength={400}
                      placeholder="Answer him. Numbers help. Honesty helps more."
                      className="min-w-0 flex-1 resize-none rounded-xl border border-cream/15 bg-ink/70 px-4 py-3 text-[14px] text-cream placeholder:text-cream/30 focus:border-gold focus:outline-none"
                    />
                    <div className="flex flex-col gap-2">
                      <button
                        disabled={free.trim().length < 3}
                        onClick={() => answer(free.trim(), 'free')}
                        className="rounded-xl bg-cream px-5 py-2 font-semibold text-ink hover:bg-peach disabled:opacity-40"
                      >
                        Say it
                      </button>
                      <button onClick={() => setShowFree(false)} className="text-[12px] text-cream/50 hover:text-cream">
                        Back
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            {(stage === 'talking' || stage === 'loading' || stage === 'deliberating') && (
              <div className="flex h-[52px] items-center justify-between text-[12px] text-cream/40">
                <span>{stage === 'talking' ? 'Listen…' : 'Waiting…'}</span>
                {typing && <span>{touch ? 'Tap his words to skip' : 'Space or click to skip'}</span>}
              </div>
            )}
            {stage === 'verdict' && verdict && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[12px] text-cream/50">
                  {verdict.outcome === 'fund'
                    ? 'This is it.'
                    : verdict.outcome === 'maybe'
                      ? 'A month passes. You can come back when the numbers move.'
                      : 'A month passes. Morale takes a hit.'}
                </span>
                <button
                  autoFocus
                  onClick={leaveVC}
                  className={`rounded-xl px-6 py-3 font-semibold text-ink transition-colors ${verdict.outcome === 'fund' ? 'bg-good hover:bg-cream' : 'bg-cream hover:bg-peach'}`}
                >
                  {verdict.outcome === 'fund' ? 'Sign the term sheet ✍︎' : 'Walk back out to the street'}
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

function DialogueLine({ line, typingNow }: { line: Line; typingNow: boolean }) {
  if (line.who === 'stage')
    return <p className={`text-[13.5px] text-cream/50 italic ${typingNow ? 'caret' : ''}`}>{line.text}</p>
  if (line.who === 'you')
    return (
      <div className="anim-slide-in flex justify-end">
        <div className="max-w-[78%] rounded-2xl rounded-br-md bg-coral px-4 py-3 text-[14.5px] leading-snug text-ink">{line.text}</div>
      </div>
    )
  return (
    <div className="flex gap-3">
      <div className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold font-display text-[13px] font-black text-ink">VS</div>
      <p className={`max-w-[86%] font-display text-[19px] leading-snug text-cream compact:text-[16.5px] ${typingNow ? 'caret' : ''}`}>{line.text}</p>
    </div>
  )
}

const QUESTION_MS = 22000
/** shown once if a question sits unanswered (pressure only) */
const WAITING = ['He glances at the clock on the wall.', 'He taps his pen on the table, waiting.', 'The silence stretches. He raises an eyebrow.']
const ROOM_WORD: Record<number, string> = { 2: 'Leaning in', 1: 'Interested', 0: 'Unmoved', [-1]: 'Cooling' }

/** How the room feels: warms with strong answers, cools with weak ones (from the same score the verdict uses). */
function RoomMeter({ value, last, count, reduced }: { value: number; last: number | null; count: number; reduced: boolean }) {
  const col = value >= 62 ? '#7ee2a8' : value >= 40 ? '#ffd166' : '#ff6b81'
  const s = last === null ? null : Math.max(-1, Math.min(2, last))
  return (
    <div className="flex items-center gap-3 border-b border-cream/10 bg-ink/30 px-5 py-2.5 compact:px-3 compact:py-2" data-vc-interest={Math.round(value)}>
      <span className="font-mono text-[9.5px] font-bold tracking-[0.2em] text-cream/45">THE ROOM</span>
      <span className="font-mono text-[9px] font-bold tracking-[0.14em] text-[#9fb4ff]/70">COLD</span>
      <span className="relative h-2 flex-1 rounded-full" style={{ background: 'linear-gradient(90deg, rgba(125,149,230,.35), rgba(255,209,102,.3), rgba(126,226,168,.4))' }}>
        <span
          className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink shadow-[0_0_10px_rgba(0,0,0,.6)]"
          style={{ left: `${value}%`, background: col, transition: reduced ? 'none' : 'left .9s cubic-bezier(.2,1.2,.4,1), background-color .6s' }}
        />
      </span>
      <span className="font-mono text-[9px] font-bold tracking-[0.14em] text-good/70">WARM</span>
      {s !== null && (
        <span
          key={count}
          aria-live="polite"
          className="act-pop rounded-md px-1.5 py-0.5 font-mono text-[9.5px] font-bold whitespace-nowrap"
          style={{ background: s > 0 ? 'rgba(126,226,168,.18)' : s < 0 ? 'rgba(255,107,129,.18)' : 'rgba(255,244,230,.1)', color: s > 0 ? '#7ee2a8' : s < 0 ? '#ff6b81' : 'rgba(255,244,230,.7)' }}
        >
          {ROOM_WORD[s]}
        </span>
      )}
    </div>
  )
}

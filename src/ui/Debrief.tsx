import { useEffect, useRef } from 'react'
import { ai } from '../ai/adapter'
import { runBurnMultiple } from '../ai/context'
import { PROFESSOR, PROFESSOR_TITLE } from '../ai/mock/debrief'
import { compact, millions, money } from '../game/format'
import { ORIGINS } from '../game/origins'
import { useGame } from '../game/store'
import { VENUES } from '../game/venues'
import { MentorPortrait } from './Mentor'
import { speak, stopSpeaking, useVoice, voiceSupported } from './voice'

export function Debrief() {
  const debrief = useGame((s) => s.debrief)
  const setDebrief = useGame((s) => s.setDebrief)
  const ctx = useGame((s) => s.ctx)
  const log = useGame((s) => s.log)
  const founder = useGame((s) => s.founder)!
  const stats = useGame((s) => s.stats)
  const reason = useGame((s) => s.endReason)
  const terms = useGame((s) => s.terms)
  const month = useGame((s) => s.month)
  const playAgain = useGame((s) => s.playAgain)
  const started = useRef(false)
  const talking = useVoice((v) => v.speaking === 'mentor')
  const voiceOn = useVoice((v) => v.on)

  // She reads out the grade and her closing words once the debrief arrives.
  useEffect(() => {
    if (!debrief) return
    speak(`${founder.name.split(' ')[0]}, your grade is ${debrief.data.grade}. ${debrief.data.closingLine}`, 'mentor')
    return () => stopSpeaking()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debrief])

  useEffect(() => {
    if (started.current || debrief) return
    started.current = true
    ai.debrief(ctx()).then((r) => setDebrief({ data: r.data, source: r.source }))
  }, [ctx, debrief, setDebrief])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (debrief && (e.key === 'r' || e.key === 'R')) playAgain(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [debrief, playAgain])

  const bm = runBurnMultiple(ctx())
  const funded = reason === 'funded'
  const decisions = log.filter((e) => e.venue !== 'market')

  return (
    <div className="absolute inset-0 z-40 overflow-y-auto bg-ink/80 backdrop-blur-md">
      <div className="mx-auto max-w-[920px] px-6 py-10 compact:px-2 compact:py-3">
        <article className="paper anim-fade-up relative overflow-hidden rounded-[28px] shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)]">
          {/* masthead */}
          <header className="relative border-b border-ink/10 px-10 pt-9 pb-7 compact:px-5 compact:pt-6">
            <div className="flex items-start justify-between gap-6">
              <div>
                <div className="font-mono text-[11px] font-bold tracking-[0.3em] text-coral">MENTOR'S DEBRIEF</div>
                <h1 className="mt-2 font-display text-[44px] leading-[1.02] font-black compact:text-[32px]">{founder.name}</h1>
                <div className="mt-2 text-[14px] text-ink/60">
                  {ORIGINS[founder.origin].name} founder · reviewed by <b className="text-ink">{PROFESSOR}</b>, {PROFESSOR_TITLE}
                </div>
                <div
                  className={`mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1 font-mono text-[11px] font-bold tracking-[0.15em] ${
                    funded ? 'bg-good/30 text-[#1f6b45]' : 'bg-bad/20 text-[#9b2238]'
                  }`}
                >
                  {funded && terms
                    ? `FUNDED · ${money(terms.raise)} AT ${millions(terms.preMoney)} PRE · MONTH ${month}`
                    : reason === 'morale'
                      ? `TEAM COLLAPSED · MONTH ${month}`
                      : reason === 'burnout'
                        ? `FOUNDER BURNOUT · MONTH ${month}`
                      : `RAN OUT OF RUNWAY · MONTH ${month}`}
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-center">
                <div
                  className={`grid h-[120px] w-[120px] place-items-center rounded-full border-[5px] font-display text-[58px] font-black ${
                    !debrief ? 'border-ink/10 text-ink/15' : funded ? 'border-ink bg-gold' : 'border-ink bg-peach'
                  }`}
                  style={debrief ? { animation: 'stamp .55s cubic-bezier(.2,1.4,.4,1) both' } : undefined}
                >
                  {debrief?.data.grade ?? '?'}
                </div>
                <span className="mt-2 font-mono text-[10px] font-bold tracking-[0.2em] text-ink/50">FINAL GRADE</span>
              </div>
            </div>
            {/* run stats */}
            <div className="mt-7 grid grid-cols-3 gap-px overflow-hidden rounded-2xl bg-ink/10 sm:grid-cols-6">
              {[
                ['Months', String(month)],
                ['Final MRR', money(stats.mrr)],
                ['Users', compact(stats.users)],
                ['Cash', money(stats.cash)],
                ['You own', `${stats.equity}%`],
                ['Burn multiple', bm === null ? '—' : `${bm}x`],
              ].map(([k, v]) => (
                <div key={k} className="bg-cream px-3 py-3">
                  <div className="font-mono text-[9.5px] font-bold tracking-[0.18em] text-ink/45">{k.toUpperCase()}</div>
                  <div className="mt-0.5 font-mono text-[18px] font-bold">{v}</div>
                </div>
              ))}
            </div>
          </header>

          {!debrief ? (
            <div className="px-10 py-10 compact:px-5 compact:py-6">
              <div className="font-display text-[22px] italic">The Professor is reading your decision log…</div>
              <ul className="mt-5 space-y-2">
                {decisions.map((e, i) => (
                  <li key={i} className="flex items-center gap-3 text-[14px] text-ink/60" style={{ animation: `fadeUp .4s ${i * 0.15}s both` }}>
                    <span className="font-mono text-[11px] text-ink/40">M{e.month}</span>
                    {e.cardTitle}
                    <span className="ml-auto h-2 w-24 rounded bg-ink/10" />
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="px-10 pt-8 pb-10 compact:px-5 compact:pt-6">
              {/* mistakes */}
              <section>
                <h2 className="font-mono text-[11px] font-bold tracking-[0.28em] text-ink/50">WHAT I'D MAKE YOU STUDY</h2>
                <div className="mt-4 space-y-5">
                  {debrief.data.mistakes.map((m, i) => (
                    <div key={i} className="anim-fade-up grid grid-cols-[44px_1fr] gap-4" style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
                      <div className="font-display text-[40px] leading-none font-black text-coral">{i + 1}</div>
                      <div>
                        <div className="font-display text-[26px] leading-tight font-bold">{m.concept}</div>
                        <div className="mt-1.5 inline-block rounded-md bg-ink/5 px-2 py-1 font-mono text-[12px] text-ink/70">{m.decision}</div>
                        <p className="mt-2.5 text-[15.5px] leading-relaxed text-ink/85">{m.explanation}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* strengths */}
              <section className="mt-9 rounded-2xl bg-[#e9f7ee] p-6">
                <h2 className="font-mono text-[11px] font-bold tracking-[0.28em] text-[#1f6b45]">WHAT YOU GOT RIGHT</h2>
                <ul className="mt-3 space-y-2.5">
                  {debrief.data.strengths.map((s, i) => (
                    <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-ink/85">
                      <span className="mt-1 text-[#1f6b45]">✓</span>
                      {s}
                    </li>
                  ))}
                </ul>
              </section>

              {/* closing */}
              <blockquote className="mt-9 flex items-start gap-4 border-l-4 border-coral pl-5 compact:gap-3 compact:pl-3">
                <MentorPortrait size={72} talking={talking} />
                <div className="min-w-0">
                  <p className="font-display text-[26px] leading-snug font-medium italic compact:text-[20px]">"{debrief.data.closingLine}"</p>
                  <footer className="mt-2 flex flex-wrap items-center gap-3 text-[13px] text-ink/55">
                    <span>{PROFESSOR}</span>
                    {voiceSupported && voiceOn && (
                      <button
                        onClick={() =>
                          speak(
                            [
                              ...debrief.data.mistakes.map((m) => `${m.concept}. ${m.explanation}`),
                              debrief.data.closingLine,
                            ].join(' '),
                            'mentor',
                          )
                        }
                        className="rounded-full bg-ink/10 px-3 py-1 font-mono text-[10.5px] font-bold tracking-[0.12em] text-ink/70 hover:bg-ink/15"
                      >
                        ▶ HEAR HER NOTES
                      </button>
                    )}
                  </footer>
                </div>
              </blockquote>

              {/* timeline */}
              <details className="mt-9 rounded-2xl border border-ink/10 p-5">
                <summary className="cursor-pointer font-mono text-[11px] font-bold tracking-[0.25em] text-ink/55">YOUR DECISION LOG ({log.length} ENTRIES)</summary>
                <ol className="mt-4 space-y-2.5">
                  {log.map((e, i) => (
                    <li key={i} className="grid grid-cols-[52px_120px_1fr] gap-3 text-[13px]">
                      <span className="font-mono text-ink/45">Month {e.month}</span>
                      <span className="font-semibold text-ink/70">{e.venue === 'market' ? 'Market' : VENUES[e.venue].name}</span>
                      <span className="text-ink/80">
                        <b>{e.cardTitle}</b>
                        {e.venue !== 'market' && <span className="text-ink/60"> — {e.optionLabel}</span>}
                      </span>
                    </li>
                  ))}
                </ol>
              </details>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
                <span className="text-[12px] text-ink/45">
                  {debrief.source === 'gemini' ? 'Written live by Gemini from your decision log.' : debrief.source === 'fallback' ? 'Gemini was unavailable; scripted Professor stepped in.' : 'Generated from your decision log.'}
                </span>
                <div className="flex gap-2">
                  <button onClick={() => playAgain(false)} className="rounded-xl border border-ink/20 px-5 py-3 font-semibold hover:bg-ink/5">
                    New founder
                  </button>
                  <button onClick={() => playAgain(true)} className="rounded-xl bg-ink px-6 py-3 font-semibold text-cream hover:bg-plum">
                    Play again as {founder.name.split(' ')[0]} <span className="ml-1 font-mono text-[11px] opacity-60">R</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </article>
      </div>
    </div>
  )
}

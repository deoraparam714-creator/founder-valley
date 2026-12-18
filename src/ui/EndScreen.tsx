import { useEffect, useMemo, useState } from 'react'
import { millions, money } from '../game/format'
import { TIERS } from '../game/life'
import { useGame } from '../game/store'

function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 90 }).map((_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 1.6,
        dur: 2.6 + Math.random() * 2.2,
        color: ['#ffd166', '#ff8a5b', '#4fd1c5', '#fff4e6', '#7ee2a8'][i % 5],
        dx: `${(Math.random() - 0.5) * 30}vw`,
        rot: `${Math.random() * 900 - 450}deg`,
        w: 6 + Math.random() * 8,
      })),
    [],
  )
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {bits.map((b, i) => (
        <span
          key={i}
          className="absolute top-0 block"
          style={{
            left: `${b.left}%`,
            width: b.w,
            height: b.w * 0.45,
            background: b.color,
            animation: `confetti ${b.dur}s cubic-bezier(.2,.6,.4,1) ${b.delay}s both`,
            ['--dx' as string]: b.dx,
            ['--rot' as string]: b.rot,
          }}
        />
      ))}
    </div>
  )
}

/** Buttons stay inert for a moment, so a held Space/Enter from the previous screen can't skip this one. */
function useArmed(ms = 1100) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setArmed(true), ms)
    return () => clearTimeout(t)
  }, [ms])
  return armed
}

export function EndScreen() {
  const reason = useGame((s) => s.endReason)
  const terms = useGame((s) => s.terms)
  const month = useGame((s) => s.month)
  const stats = useGame((s) => s.stats)
  const founder = useGame((s) => s.founder)
  const toDebrief = useGame((s) => s.toDebrief)
  const startChapter2 = useGame((s) => s.startChapter2)
  const chapter = useGame((s) => s.chapter)
  const epilogue = useGame((s) => s.epilogue)
  const life = useGame((s) => s.life)
  const funded = reason === 'funded'
  const armed = useArmed()
  if (funded && epilogue) return <Epilogue />

  return (
    <div className={`absolute inset-0 z-40 flex items-center justify-center ${funded ? 'bg-ink/55' : 'bg-[#2a0f1f]/80'} backdrop-blur-sm`}>
      {funded && <Confetti />}
      <div className="anim-fade-up relative max-w-2xl px-8 text-center">
        <div className={`font-mono text-[12px] font-bold tracking-[0.4em] ${funded ? 'text-good' : 'text-bad'}`}>
          {funded ? `MONTH ${month} · ROUND CLOSED` : `MONTH ${month} · GAME OVER`}
        </div>
        <h1 className="mt-4 font-display text-[76px] leading-[0.95] font-black">
          {funded ? (
            <>
              <span className="text-gold">Funded.</span>
            </>
          ) : reason === 'morale' ? (
            'The team walked.'
          ) : reason === 'burnout' ? (
            'You burned out.'
          ) : (
            'Out of runway.'
          )}
        </h1>
        <p className="mx-auto mt-5 max-w-lg text-[17px] leading-relaxed text-cream/80">
          {funded && terms
            ? `Kaveri Ridge Capital sends the term sheet. ${founder?.name} closes ${money(terms.raise)} at a ${millions(terms.preMoney)} pre-money valuation, and the money lands on Thursday. You own ${stats.equity}% of a company with ${money(stats.cash)} in the bank. Then you call home, and for once nobody asks about placements.`
            : reason === 'burnout'
              ? `Day ${life.day}. You collapse in the middle of a customer demo and wake up in a hospital in Koramangala with a drip in your arm and your mother on the next bus. The doctor's word is exhaustion. The company still has ${money(stats.cash)} in the bank. You don't.`
              : reason === 'morale'
              ? `Your co-founder sends a long, kind message on a Sunday night. By Wednesday the team WhatsApp group is silent. You still had ${money(stats.cash)} in the bank. The money was never the problem.`
              : `Salaries fail on the 1st. You tell the team in person, send your users a thank-you note, and archive the repo. Then comes the hardest call, to your parents. ${stats.users > 200 ? `Still, ${stats.users.toLocaleString('en-IN')} people used something you built.` : 'You learned more in these months than in all your semesters before them.'}`}
        </p>
        {funded && chapter === 1 && (
          <div className="mt-7 flex flex-col items-center gap-2">
            <button
              autoFocus
              data-ch2
              onClick={() => armed && startChapter2()}
              className="rounded-2xl bg-gold px-8 py-4 font-display text-[20px] font-bold text-ink transition-transform hover:-translate-y-0.5"
            >
              Live Chapter 2: the funded life →
            </button>
            <div className="text-[12px] text-cream/55">
              Four more days. A new car, the house you're building, and whether you stay whole.
            </div>
          </div>
        )}
        <button
          autoFocus={!(funded && chapter === 1)}
          onClick={() => armed && toDebrief()}
          className={
            funded && chapter === 1
              ? 'mt-5 rounded-xl px-5 py-2.5 text-[14px] font-semibold text-cream/75 underline-offset-4 hover:underline'
              : `mt-9 rounded-2xl px-8 py-4 font-display text-[20px] font-bold text-ink transition-transform hover:-translate-y-0.5 ${funded ? 'bg-gold' : 'bg-cream'}`
          }
        >
          {funded && chapter === 1 ? 'Skip to Prof. Meera\'s debrief' : 'Hear from Prof. Meera →'}
        </button>
        <div className="mt-3 text-[12px] text-cream/45">Your mentor is about to review every decision you made.</div>
      </div>
    </div>
  )
}

/** After chapter 2: what the money and the years did to you. */
function Epilogue() {
  const life = useGame((s) => s.life)
  const founder = useGame((s) => s.founder)
  const stats = useGame((s) => s.stats)
  const toDebrief = useGame((s) => s.toDebrief)
  const armed = useArmed()
  const t = TIERS[life.tier]
  const avg = (life.social + life.functional + life.emotional) / 3
  const villa = life.tier === 4 && life.homeBuild >= 1
  const lowest = (['social', 'functional', 'emotional'] as const).reduce((a, b) => (life[a] <= life[b] ? a : b))
  const verdict =
    avg >= 65
      ? { title: 'Thriving.', line: 'Rich in the ways that count, and the bank balance is not bad either.' }
      : life[lowest] < 30
        ? {
            title: lowest === 'social' ? 'Lonely at the top.' : lowest === 'functional' ? 'Running on fumes.' : 'Successful, and empty.',
            line:
              lowest === 'social'
                ? 'The company grew. The friendships did not. Your parents read about you in the newspaper.'
                : lowest === 'functional'
                  ? 'The numbers look great. Your doctor does not like your numbers at all.'
                  : 'Everything you wanted is here. You keep waiting to feel it.',
          }
        : { title: 'Still standing.', line: 'Some things went right, some slipped. You are learning which ones matter.' }
  return (
    <div className="absolute inset-0 z-40 flex overflow-y-auto bg-ink/60 backdrop-blur-sm">
      <Confetti />
      <div className="anim-fade-up relative m-auto max-w-2xl px-6 py-10 text-center compact:py-6">
        <div className="font-mono text-[12px] font-bold tracking-[0.4em] text-good">ONE YEAR LATER</div>
        <h1 className="mt-4 font-display text-[64px] leading-[0.95] font-black compact:text-[44px]">
          <span className="text-gold">{verdict.title}</span>
        </h1>
        <p className="mx-auto mt-4 max-w-lg text-[17px] leading-relaxed text-cream/80 compact:text-[15px]">
          {villa
            ? `${founder?.name} hosts a housewarming at the new villa off Sarjapur Road. Amma draws the kolam at the gate; Appa parks the German sedan himself, twice, to be sure. `
            : life.tier === 4
              ? `The villa is still half-built: concrete, scaffolding and a nameplate waiting for a wall. `
              : `${t.homeLabel}. ${t.rideLabel} downstairs. `}
          {verdict.line} The company has {money(stats.cash)} in the bank and {money(stats.mrr)} in monthly revenue.
        </p>
        <div className="mx-auto mt-6 grid max-w-md grid-cols-3 gap-2">
          {(['social', 'functional', 'emotional'] as const).map((k) => (
            <div key={k} className="glass rounded-xl px-2 py-2.5">
              <div className="font-mono text-[9.5px] font-bold tracking-[0.15em] text-cream/55 uppercase">{k}</div>
              <div className={`font-mono text-[22px] font-bold ${life[k] < 30 ? 'text-bad' : life[k] >= 65 ? 'text-good' : 'text-cream'}`}>
                {Math.round(life[k])}
              </div>
            </div>
          ))}
        </div>
        <div className="mx-auto mt-3 max-w-md text-[12.5px] text-cream/55">
          {t.outfitLabel} · {t.phone} · {t.rideLabel}
        </div>
        <button
          autoFocus
          onClick={() => armed && toDebrief()}
          className="mt-8 rounded-2xl bg-gold px-8 py-4 font-display text-[20px] font-bold text-ink transition-transform hover:-translate-y-0.5"
        >
          Hear from Prof. Meera →
        </button>
      </div>
    </div>
  )
}

import { useMemo } from 'react'
import { millions, money } from '../game/format'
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

export function EndScreen() {
  const reason = useGame((s) => s.endReason)
  const terms = useGame((s) => s.terms)
  const month = useGame((s) => s.month)
  const stats = useGame((s) => s.stats)
  const founder = useGame((s) => s.founder)
  const toDebrief = useGame((s) => s.toDebrief)
  const funded = reason === 'funded'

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
          ) : (
            'Out of runway.'
          )}
        </h1>
        <p className="mx-auto mt-5 max-w-lg text-[17px] leading-relaxed text-cream/80">
          {funded && terms
            ? `${founder?.name} closes ${money(terms.raise)} at a ${millions(terms.preMoney)} pre-money valuation. The wire hits on Thursday. You own ${stats.equity}% of a company that now has ${money(stats.cash)} in the bank.`
            : reason === 'morale'
              ? `Your cofounder sends a long, kind email on a Sunday night. By Wednesday the Slack is silent. You had ${money(stats.cash)} left — the money was never the problem.`
              : `Payroll bounces on the 1st. You email your users a thank-you note and archive the repo. ${stats.users > 200 ? `${stats.users.toLocaleString()} people used something you built.` : 'You learned more in these months than in the years before them.'}`}
        </p>
        <button
          autoFocus
          onClick={toDebrief}
          className={`mt-9 rounded-2xl px-8 py-4 font-display text-[20px] font-bold text-ink transition-transform hover:-translate-y-0.5 ${funded ? 'bg-gold' : 'bg-cream'}`}
        >
          Hear from the Professor →
        </button>
        <div className="mt-3 text-[12px] text-cream/45">Every decision you made is about to be reviewed.</div>
      </div>
    </div>
  )
}

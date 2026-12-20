/** Bank: check the balance (from the game, nothing typed in), and a few plain-words explainers. */
import { useEffect, useState } from 'react'
import { money, runwayLabel } from '../../../game/format'
import type { PlaceDef } from '../../../game/places'
import { useGame } from '../../../game/store'
import { Icon } from '../icons'
import { ActivityTitle, Btn } from './kit'

const TIPS = [
  { title: 'Working capital', body: 'The cash you need to run day to day: salaries, rent, stock, before customers pay you.' },
  { title: 'Collateral', body: 'Something you pledge so the bank takes less risk. No collateral usually means a smaller loan.' },
  { title: 'Cash flow beats stories', body: 'Banks lend against steady money coming in. Investors bet on the story; banks want the statement.' },
]

export function BankActivity({ place }: { place: PlaceDef }) {
  const cash = useGame((s) => s.stats.cash)
  const runway = useGame((s) => s.stats.runway)
  const burn = useGame((s) => s.stats.burn)
  const mrr = useGame((s) => s.stats.mrr)
  const mode = useGame((s) => s.mode)
  const name = useGame((s) => s.founder?.name ?? 'Founder')
  const [shown, setShown] = useState<number | null>(null)
  const [tip, setTip] = useState<number | null>(null)

  useEffect(() => {
    if (shown === null || shown >= cash) return
    const id = requestAnimationFrame(() => setShown((v) => Math.min(cash, (v ?? 0) + Math.max(cash / 24, 0.5))))
    return () => cancelAnimationFrame(id)
  }, [shown, cash])

  return (
    <div data-activity="bank">
      <ActivityTitle icon="bank" title="Check balance" sub="Straight from your passbook. Nothing to type." color={place.color} />
      <div className="relative overflow-hidden rounded-2xl p-4" style={{ background: `linear-gradient(135deg, ${place.color}, #1b1530 140%)` }}>
        <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-cream/70">{mode === 'learn' ? `CURRENT ACCOUNT · ${name.toUpperCase()}'S STARTUP` : `SAVINGS ACCOUNT · ${name.toUpperCase()}`}</div>
        {shown === null ? (
          <Btn onClick={() => setShown(0)} className="mt-3" data-balance>
            Show balance
          </Btn>
        ) : (
          <div className="mt-2" data-balance-shown>
            <div className="font-mono text-[30px] leading-tight font-bold text-cream">{money(Math.min(shown, cash))}</div>
            {mode === 'learn' && (
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 font-mono text-[11.5px] text-cream/75">
                <span>Burn {money(burn)}/mo</span>
                {mrr > 0 && <span>MRR {money(mrr)}</span>}
                <span>Runway {runwayLabel(runway)} mo</span>
              </div>
            )}
          </div>
        )}
        <Icon name="bank" className="absolute -right-3 -bottom-3 h-20 w-20 text-cream/10" />
      </div>
      <div className="mt-2 flex items-start gap-1.5 text-[11.5px] leading-snug text-cream/55">
        <Icon name="shield" className="mt-px h-3.5 w-3.5 shrink-0" />
        The bank will never ask for your PIN, password or OTP. Not on the phone, not here.
      </div>
      <div className="mt-3 font-mono text-[10.5px] font-bold tracking-[0.2em] text-cream/45">ASK MR. KULKARNI</div>
      <div className="mt-1.5 space-y-1.5">
        {TIPS.map((t, i) => (
          <button
            key={t.title}
            type="button"
            onClick={() => setTip(tip === i ? null : i)}
            aria-expanded={tip === i}
            className="w-full rounded-xl border border-cream/10 bg-cream/[0.03] px-3 py-2 text-left hover:border-cream/25"
          >
            <div className="flex items-center justify-between text-[13.5px] font-semibold">
              {t.title}
              <Icon name="chevron" className={`h-4 w-4 text-cream/50 transition-transform ${tip === i ? 'rotate-180' : ''}`} />
            </div>
            {tip === i && <div className="anim-fade-up mt-1 text-[12.5px] leading-snug text-cream/65">{t.body}</div>}
          </button>
        ))}
      </div>
    </div>
  )
}

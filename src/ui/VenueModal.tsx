import { useCallback, useLayoutEffect, useMemo, useState } from 'react'
import { cardById } from '../game/cards'
import { applyEffect, diffVisible } from '../game/sim'
import { useGame } from '../game/store'
import { VENUES } from '../game/venues'
import { Activity } from './activities/Activity'
import { DeltaChips } from './activities/chips'
import { MentorLine } from './Mentor'
import { useIsTouch } from './touch'

// The chips moved next to the activities; re-exported here for older imports.
export { DeltaChips } from './activities/chips'

export function VenueModal() {
  const venueId = useGame((s) => s.venue)!
  const cardId = useGame((s) => s.cardId)
  const result = useGame((s) => s.cardResult)
  const stats = useGame((s) => s.stats)
  const pendingEnd = useGame((s) => s.pendingEnd)
  const choose = useGame((s) => s.choose)
  const leave = useGame((s) => s.leaveVenue)
  const venue = VENUES[venueId]
  const touch = useIsTouch()
  const ideaCard = useGame((s) => (cardId ? s.ideaCards[cardId] : undefined))
  const pending = useGame((s) => !!cardId && s.ideaPending.includes(cardId))
  const idea = useGame((s) => s.founder?.idea)
  const skipIdea = useGame((s) => s.skipIdeaCard)
  const card = cardId && !pending ? (ideaCard ?? cardById(cardId)) : null
  // options appear once the mentor has finished setting the scene (or the player skips)
  const [heardFor, setHeardFor] = useState<string | null>(null)
  const heard = !!card && heardFor === card.id
  const markHeard = useCallback(() => setHeardFor(cardId), [cardId])

  // Preview deltas are computed from the state when the card opened.
  const previews = useMemo(() => {
    if (!card) return []
    return card.options.map((o) => diffVisible(stats, applyEffect(stats, o.effect)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card?.id, result === null])

  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (pending) {
        if (e.key === 'Enter' || e.key === 'Escape') skipIdea(cardId!)
        return
      }
      if (!card) {
        if (e.key === 'Enter' || e.key === 'Escape') leave()
        return
      }
      if (!result) {
        if (!heard) {
          if (e.key === ' ' || e.key === 'Enter' || /^[1-4]$/.test(e.key)) {
            e.preventDefault()
            markHeard()
          }
          return
        }
        const n = parseInt(e.key, 10)
        if (n >= 1 && n <= card.options.length) choose(card.options[n - 1].id)
      } else if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') {
        e.preventDefault()
        leave()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [card, result, choose, leave, heard, markHeard, pending, skipIdea, cardId])

  const continueLabel = pendingEnd
    ? pendingEnd === 'morale'
      ? 'Your team has had enough →'
      : pendingEnd === 'burnout'
        ? 'You can\'t go on like this →'
      : 'The money is gone →'
    : venueId === 'vc'
      ? 'Take the elevator up →'
      : 'Back to the street'

  return (
    <div data-venue-scroll className="absolute inset-0 z-30 flex overflow-y-auto overscroll-contain bg-ink/40 px-6 pt-28 pb-8 backdrop-blur-[2px] compact:bg-ink/70 compact:px-3 compact:pt-3 compact:pb-4">
      {/* m-auto (not items-center) so a tall card scrolls from its top instead of being clipped */}
      <div className="anim-fade-up m-auto w-full max-w-[760px]">
        {/* venue header */}
        <div className="mb-3 flex items-end justify-between gap-3 px-1">
          <div>
            <div className="font-mono text-[10.5px] font-bold tracking-[0.28em]" style={{ color: venue.color }}>
              {venue.kind.toUpperCase()}
            </div>
            <div className="font-display text-[30px] leading-tight font-bold text-cream compact:text-[24px]">{venue.name}</div>
          </div>
          <div className="max-w-[300px] text-right text-[12.5px] text-cream/60 italic max-md:hidden">{venue.enterLine}</div>
        </div>

        <div className="glass grain relative overflow-hidden rounded-3xl">
          <div className="h-1.5 w-full" style={{ background: `linear-gradient(90deg, ${venue.color}, transparent)` }} />
          {pending ? (
            <div className="p-8 compact:p-5" data-idea-pending>
              <div className="font-mono text-[11px] font-bold tracking-[0.2em] text-gold">YOUR STARTUP</div>
              <div className="mt-1 font-display text-[26px] leading-tight font-bold compact:text-[22px]">Prof. Meera is fitting this one to your startup…</div>
              {idea && <p className="mt-2 text-[14px] text-cream/65 italic">“{idea}”</p>}
              <div className="mt-5 h-1.5 w-full animate-pulse rounded-full bg-gold/50" />
              <button onClick={() => skipIdea(cardId!)} className="mt-5 text-[12.5px] text-cream/55 underline underline-offset-2 hover:text-cream">
                Don't wait, play the standard version{touch ? '' : ' (Enter)'}
              </button>
            </div>
          ) : !card ? (
            <div className="p-8">
              <div className="font-display text-[26px] font-bold">Quiet today.</div>
              <p className="mt-2 text-[15px] text-cream/75">
                You've already had every conversation worth having here. The real decisions are waiting somewhere else on the block.
              </p>
              <button onClick={leave} autoFocus className="mt-6 rounded-xl bg-cream px-5 py-3 font-semibold text-ink hover:bg-peach">
                Back to the street
              </button>
            </div>
          ) : (
            <div className="p-7 compact:p-4">
              <div className="font-mono text-[11px] font-bold tracking-[0.2em] text-cream/50">
                {card.kicker.toUpperCase()}
                {ideaCard && <span className="ml-2 text-gold">· YOUR STARTUP</span>}
              </div>
              <h2 className="mt-1 font-display text-[32px] leading-[1.1] font-bold compact:text-[25px]">{card.title}</h2>
              <div className="mt-4">
                {result ? (
                  <p className="text-[14px] leading-relaxed text-cream/60">{card.scenario}</p>
                ) : (
                  <MentorLine key={card.id} text={card.scenario} onDone={markHeard} />
                )}
              </div>

              {!result && !heard ? (
                <button onClick={markHeard} className="mt-5 w-full rounded-xl border border-dashed border-cream/15 py-2.5 text-[12.5px] text-cream/50 hover:text-cream">
                  {touch ? 'Tap to see your options' : 'Press Space to see your options'}
                </button>
              ) : !result ? (
                // the decision as a hands-on activity; it resolves to one option id via the same choose()
                <Activity key={card.id} card={card} stats={stats} previews={previews} accent={venue.color} onChoose={choose} />
              ) : (
                <div className="anim-fade-up mt-6">
                  <div className="rounded-2xl border border-cream/10 bg-ink/50 p-5">
                    <div className="font-mono text-[10.5px] font-bold tracking-[0.22em] text-gold">
                      YOU CHOSE · {card.options.find((o) => o.id === result.optionId)!.label.toUpperCase()}
                    </div>
                    <div className="mt-3">
                      <MentorLine text={result.outcome} size={touch ? 56 : 64} />
                    </div>
                    <div className="mt-4 mb-1.5 font-mono text-[10px] font-bold tracking-[0.2em] text-cream/45">
                      {result.months > 0 ? `${result.months} MONTH${result.months > 1 ? 'S' : ''} LATER` : 'IMMEDIATELY'}
                    </div>
                    <DeltaChips delta={result.delta} />
                  </div>
                  <div className="mt-5 flex items-center justify-between gap-3">
                    <span className="text-[12px] text-cream/45">{touch ? '' : 'Press Enter to continue'}</span>
                    <button
                      autoFocus
                      onClick={leave}
                      className={`rounded-xl px-6 py-3 font-semibold transition-colors ${pendingEnd ? 'bg-bad text-ink hover:bg-peach' : 'bg-cream text-ink hover:bg-peach'}`}
                    >
                      {continueLabel}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

import { compact, millions, money } from '../../game/format'
import type { Debrief, DebriefMistake, DecisionLogEntry } from '../../game/types'
import { runBurnMultiple, type GameContext } from '../context'

export const PROFESSOR = 'Prof. Adaeze Okafor'
export const PROFESSOR_TITLE = 'Venture Lab · Founder Studio'

interface Candidate extends DebriefMistake {
  weight: number
}

const first = (c: GameContext, tag: string): DecisionLogEntry | undefined => c.log.find((e) => e.tags.includes(tag))
const all = (c: GameContext, tag: string) => c.log.filter((e) => e.tags.includes(tag))
const m = (e: DecisionLogEntry) => `Month ${e.month}`

function mistakes(c: GameContext): Candidate[] {
  const out: Candidate[] = []
  const s = c.stats
  const funded = c.endReason === 'funded'

  const angel = first(c, 'priced-angel')
  if (angel) {
    const tripped = c.vcHistory.length > 0 && (s.lastPricedPost ?? 0) > s.valuation
    out.push({
      weight: tripped || !funded ? 10 : 6,
      decision: `${m(angel)}: took $800K at a $3.2M pre-money ($4.0M post) with ${money(angel.before.mrr)} of MRR.`,
      concept: 'The down-round trap',
      explanation: `You raised at a $4.0M post-money valuation with ${angel.before.mrr < 0.1 ? 'zero revenue' : `only ${money(angel.before.mrr)} a month in revenue`}. That number became the floor for every future investor: anyone who prices you lower is leading a "down round," which triggers anti-dilution protections and signals that something went wrong. ${tripped ? `When you pitched, your fundamentals supported about ${millions(s.valuation)} — below your own last price.` : funded ? 'You got past it, but it narrowed your options.' : 'You never got far enough to hit that wall: the burn that came with the check got you first.'} A SAFE with a cap, or a smaller check, would have bought the same runway without setting a bar the business couldn't clear yet.`,
    })
  }

  const noVest = first(c, 'no-vesting')
  if (noVest)
    out.push({
      weight: 7,
      decision: `${m(noVest)}: gave a friend 5% on a handshake, no vesting.`,
      concept: 'Vesting and dead equity',
      explanation:
        'Without vesting, equity is earned on day one. If your friend leaves in month three, they walk away with all 5% — "dead equity" owned by someone no longer building. Every seed investor checks for this in diligence. The industry standard is a four-year vest with a one-year cliff precisely because most early working relationships don\'t last four years. Kind founders vest everyone, including themselves.',
    })

  const scale = all(c, 'premature-scaling').filter((e) => e.before.mrr < 3)
  if (scale.length) {
    const e = scale[0]
    const burnUp = Math.max(0, e.after.burn - e.before.burn)
    const cashSpent = Math.max(0, e.before.cash - e.after.cash - e.before.burn + e.before.mrr)
    out.push({
      weight: 9,
      decision: `${m(e)}: "${e.optionLabel}" with ${money(e.before.mrr)} of MRR.`,
      concept: 'Premature scaling',
      explanation: `${burnUp > 0 ? `You added ${money(burnUp)} a month of permanent burn` : `You spent roughly ${money(cashSpent || 20)} on growth`} before you had proof that customers would pay and stay. The Startup Genome study of over 3,200 startups found premature scaling — spending on hiring, marketing or infrastructure ahead of product-market fit — was the most common pattern among the companies that failed. Scale is an amplifier. It makes a working engine faster and a broken one fail faster. Hire to relieve a bottleneck your customers are creating, not one you're predicting.`,
    })
  }

  const vanity = all(c, 'vanity')
  if (vanity.length) {
    const e = vanity[0]
    const perUser = (s.mrr * 1000) / Math.max(1, s.users)
    out.push({
      weight: 8,
      decision: `${m(e)}: "${e.optionLabel}".`,
      concept: 'False PMF: vanity metrics',
      explanation: `Users went from ${compact(c.startStats.users)} to ${compact(s.users)} while MRR ended at ${money(s.mrr)} — about ${perUser < 1 ? `${Math.round(perUser * 100)} cents` : `$${perUser.toFixed(2)}`} per user per month. Signups feel like product-market fit; they aren't. Real PMF shows up as a retention curve that flattens and people willing to pay. Sean Ellis's test asks whether 40% or more of your users would be "very disappointed" if you disappeared. Growth you buy is growth you rent: when the spend stops, so does the curve.`,
    })
  }

  const services = first(c, 'services-trap')
  if (services)
    out.push({
      weight: 6,
      decision: `${m(services)}: signed a $4.8K/month deal that required custom features for one customer.`,
      concept: 'The services trap',
      explanation:
        'The revenue was real — but you spent two months building for one buyer while your product score fell. Revenue that requires custom work scales with headcount, not software, and investors discount it accordingly. It also creates customer concentration: one champion leaving can take a third of your MRR with them. Custom work is fine when it generalizes; this one didn\'t.',
    })

  const leaky = first(c, 'leaky-bucket')
  if (leaky)
    out.push({
      weight: 7,
      decision: `${m(leaky)}: shipped the promised feature instead of fixing onboarding after your biggest account churned.`,
      concept: 'The leaky bucket',
      explanation: `MRR went from ${money(leaky.before.mrr)} to ${money(leaky.after.mrr)} that month. Acquisition pours water in; churn is a hole in the bucket. When a customer tells you exactly why they left, that is the most valuable product research you will ever get for free. Fix retention before you chase more acquisition, or every new user you win is just refilling the leak.`,
    })

  const burnout = all(c, 'burnout')
  if (burnout.length && (s.morale < 50 || c.endReason === 'morale'))
    out.push({
      weight: c.endReason === 'morale' ? 10 : 6,
      decision: `${m(burnout[0])}: "${burnout[0].optionLabel}" — morale fell from ${burnout[0].before.morale} to ${burnout[0].after.morale}.`,
      concept: 'Morale is a lagging indicator',
      explanation:
        'Burnout never shows up on the dashboard the week you cause it. It shows up two months later as slower shipping, quiet meetings and a resignation letter. For a seed-stage team, losing one person can be losing a third of the company. Sustainable pace isn\'t softness; it\'s risk management for your scarcest resource.',
    })

  const ignored = first(c, 'ignored-signal')
  if (ignored)
    out.push({
      weight: 7,
      decision: `${m(ignored)}: ignored a segment using your product 4x more than everyone else — and asking to pay.`,
      concept: 'Listening for product-market fit',
      explanation:
        'Product-market fit rarely arrives where you planned it. It shows up as an outlier: a small group using you far more intensely than anyone else, unprompted, and asking to pay. Plenty of well-known companies started life as a side feature of a different product. "It\'s a niche" is often what a beachhead looks like from the inside.',
    })

  const hype = c.vcAnswers.filter((a) => a.score < 0)
  const hypeDeck = first(c, 'hype-deck')
  if (hype.length || hypeDeck)
    out.push({
      weight: hype.length >= 2 ? 8 : 5,
      decision: hype.length
        ? `In the partner meeting, asked "${hype[0].question.split(/(?<=[.?!])\s/)[0]}", you answered: "${hype[0].answer.slice(0, 90)}${hype[0].answer.length > 90 ? '…' : ''}"`
        : `${m(hypeDeck!)}: kept the hockey-stick projection in your deck.`,
      concept: 'Credibility compounds',
      explanation:
        'An investor\'s hard question is rarely about the answer. It\'s a test of whether you know your own numbers and will tell the truth when they\'re bad, because for the next ten years they\'ll only know what you tell them. "We\'re focused on growth" or a projection you can\'t defend says you either don\'t know or won\'t say. The founder who says "you\'re right, here\'s my plan" usually wins the room.',
    })

  const bm = runBurnMultiple(c)
  if (bm !== null && bm > 2.5)
    out.push({
      weight: 6,
      decision: `Across the run: burned ${money(c.cumNetBurn)} to add ${money((s.mrr - c.startStats.mrr) * 12)} of annual recurring revenue.`,
      concept: 'Burn multiple',
      explanation: `Burn multiple = net cash burned ÷ net new ARR. Yours was ${bm}. David Sacks' rule of thumb: under 1 is exceptional, 1–1.5 is great, 2 is acceptable, and above 3 means you are buying growth too expensively to keep doing it. It's the single fastest way an investor checks whether your growth is efficient or just funded.`,
    })
  else if (bm === null && c.cumNetBurn > 40 && s.mrr < 1)
    out.push({
      weight: 6,
      decision: `Across the run: burned ${money(c.cumNetBurn)} and ended with ${s.mrr < 0.05 ? 'no' : money(s.mrr)} recurring revenue.`,
      concept: 'Burn multiple',
      explanation: `Burn multiple = net cash burned ÷ net new ARR. When new ARR is close to zero, the multiple is effectively infinite: every dollar spent bought learning, not revenue. That's acceptable for a month or two of discovery. Over ${c.month} months it means the company was spending to stay alive, not to grow.`,
    })

  if (c.endReason === 'runway') {
    const nb = s.burn - s.mrr
    out.push({
      weight: 9,
      decision: `Month ${c.month}: cash hit zero with ${money(s.burn)}/month burn and ${money(s.mrr)} MRR.`,
      concept: 'Default alive vs. default dead',
      explanation: `Paul Graham's question: on your current trajectory — burn and growth held constant — do you reach profitability before the money runs out? With ${money(nb)} a month net burn and revenue not compounding fast enough to close the gap, you were "default dead" months before the bank balance said so. The fix — cutting burn, charging more, or raising — takes 3–6 months to work, so the question has to be asked while there's still time to act on the answer.`,
    })
  }

  if (funded && c.terms) {
    const after = s.equity
    const projected = Math.round(after * 0.8 * 0.85 * 0.9 * 10) / 10
    out.push({
      weight: after < 70 ? 7 : 3,
      decision: `Closed: ${money(c.terms.raise)} at ${millions(c.terms.preMoney)} pre — you now own ${after}%.`,
      concept: 'Dilution math',
      explanation: `Each round sells a slice of what's left, not of the original pie. Selling ${c.terms.dilution}% now takes you to ${after}%. A typical path — ~20% at Series A, ~15% at Series B, plus a 10% option pool refresh — leaves you around ${projected}% before any exit. That's why the early percentages you give away${c.startStats.equity - s.equity > c.terms.dilution + 1 ? ' before a priced round' : ''} matter more than they feel like they do at the time.`,
    })
  }

  return out.sort((a, b) => b.weight - a.weight)
}

function strengths(c: GameContext): string[] {
  const out: { w: number; t: string }[] = []
  const s = c.stats
  const add = (w: number, t: string) => out.push({ w, t })
  const e = (tag: string) => first(c, tag)

  const cd = e('customer-dev')
  if (cd)
    add(9, `${m(cd)}: you emailed every signup and interviewed twenty of them instead of buying more traffic. That's Paul Graham's "do things that don't scale" — and it's why your product score jumped ${cd.after.product - cd.before.product} points in one month.`)
  const boot = e('bootstrap')
  if (boot) add(8, `${m(boot)}: you turned down an $800K check to chase a paying customer. That $1.5K pilot was proof of demand you didn't have to price or dilute for.`)
  const vest = e('vesting')
  if (vest) add(6, `${m(vest)}: you put your first equity grant on a four-year vest with a one-year cliff. Boring, correct, and it saves you a painful conversation in diligence.`)
  const price = all(c, 'pricing')[0]
  if (price) add(7, `${m(price)}: you tested willingness to pay ("${price.optionLabel}"). Pricing is the fastest product-market-fit experiment there is — people lie in interviews, not at checkout.`)
  const ret = e('retention-first')
  if (ret) add(8, `${m(ret)}: you fixed onboarding before shipping the shiny feature. Retention first, acquisition second — the leaky-bucket rule, applied under pressure.`)
  const pace = e('sustainable-pace')
  if (pace) add(5, `${m(pace)}: you protected the team's energy over the launch date. Morale ended at ${s.morale}; teams that don't burn out keep shipping in month twelve.`)
  const pivot = e('pivot')
  if (pivot) add(8, `${m(pivot)}: you followed the usage data into a pivot even though it cost you most of your users. Product-market fit was hiding in a side feature, and you went and got it.`)
  const wedge = e('wedge') ?? e('focus')
  if (wedge) add(6, `${m(wedge)}: you chose focus ("${wedge.optionLabel}"). Small, sharp wedges beat broad, blurry products at seed stage.`)
  const safe = e('safe')
  if (safe) add(6, `${m(safe)}: you took a capped SAFE instead of a priced round and kept the board seat off the table. You bought runway without setting a valuation floor or giving up control.`)
  const adv = e('capital-efficient')
  if (adv) add(5, `${m(adv)}: you got staff-engineer judgment for 0.25% instead of $18K a month of burn. Capital efficiency is a skill investors pay for.`)
  const honest = c.vcAnswers.filter((a) => a.score >= 2).length
  if (honest >= 2)
    add(8, `In the partner meeting you answered ${honest} of ${c.vcAnswers.length} hard questions with specifics instead of spin. Investors fund founders who know where the bodies are buried in their own numbers.`)
  if (e('honest-metrics') || e('investor-update'))
    add(5, 'Before the meeting, you led with real numbers instead of a projection. That\'s how you get a second meeting even when the numbers aren\'t perfect yet.')
  if (e('customer-first') && !boot) {
    const cf = e('customer-first')!
    add(6, `${m(cf)}: under pressure, you went back to customers instead of reacting to the noise. Calm is a competitive advantage.`)
  }
  const bm = runBurnMultiple(c)
  if (bm !== null && bm <= 1.5) add(7, `Your burn multiple was ${bm}: you added a dollar of annual recurring revenue for every $${bm.toFixed(1)} you burned. That is genuinely efficient growth, and it's the number seed investors check first.`)
  if (c.endReason === 'funded' && c.terms && c.terms.preMoney > c.startStats.valuation * 1.5)
    add(7, `You closed at ${millions(c.terms.preMoney)} pre-money, up from a ${millions(c.startStats.valuation)} starting value. You created real value, and you got paid for it.`)
  if (!out.length) {
    if (s.mrr > 0.5) add(3, `You ended with ${money(s.mrr)} in monthly recurring revenue. Someone paid you for something you built — never take that for granted.`)
    else add(2, `You made it ${c.month} months and got yourself into a partner meeting${c.vcHistory.length ? '' : '-ready position'}. Most first-time founders quit before either.`)
  }
  return out
    .sort((a, b) => b.w - a.w)
    .slice(0, 3)
    .map((x) => x.t)
}

function grade(c: GameContext, ms: Candidate[], st: number): string {
  let score = c.endReason === 'funded' ? 76 : c.endReason === 'morale' ? 44 : 48
  score += st * 3
  score -= ms.filter((x) => x.weight >= 8).length * 5
  score -= ms.filter((x) => x.weight >= 6 && x.weight < 8).length * 3
  if (!ms.some((x) => x.weight >= 6)) score += 4
  if (c.terms && c.terms.preMoney > c.startStats.valuation * 1.6) score += 4
  if (c.stats.equity >= 75 && c.endReason === 'funded') score += 2
  const bands: [number, string][] = [
    [93, 'A'],
    [88, 'A−'],
    [83, 'B+'],
    [78, 'B'],
    [72, 'B−'],
    [66, 'C+'],
    [60, 'C'],
    [54, 'C−'],
    [46, 'D'],
  ]
  for (const [t, g] of bands) if (score >= t) return g
  return 'F'
}

function closing(c: GameContext, g: string): string {
  if (c.endReason === 'funded') {
    if (g.startsWith('A'))
      return 'You didn\'t win because you got lucky. You won because you kept asking what the numbers were telling you. Keep doing that when the numbers get bigger — they only get harder to hear.'
    return 'Congratulations. Now the hard part: money doesn\'t fix a strategy, it amplifies one. Make sure yours is worth amplifying before you spend a dollar of it.'
  }
  if (c.endReason === 'morale')
    return 'You ran out of people before you ran out of money. It\'s the failure founders see last and investors see first. Next time, put morale on the same dashboard as cash.'
  return 'Startups rarely die from one bad decision. They die from a series of reasonable ones that nobody added up. Next run, add them up every month — and do it out loud.'
}

export function mockDebrief(ctx: GameContext): Debrief {
  const ms = mistakes(ctx)
  const st = strengths(ctx)
  const picked = ms.slice(0, 3)
  // Always teach at least two concepts.
  if (picked.length < 2) {
    const s = ctx.stats
    const growthNeeded = s.burn - s.mrr
    picked.push({
      weight: 1,
      decision: `End state: ${money(s.burn)}/month burn against ${money(s.mrr)} of MRR.`,
      concept: 'Default alive vs. default dead',
      explanation: `Paul Graham's test: hold burn and growth constant — does revenue overtake spending before the money runs out? ${growthNeeded <= 0 ? 'You were default alive: revenue already covered burn. That is the strongest negotiating position a founder can have, because you can walk away from any term sheet.' : `You still needed ${money(growthNeeded)} more monthly revenue to break even. Knowing that number, and the month you'll hit it, is the first slide of any good board meeting.`}`,
    })
  }
  if (picked.length < 2)
    picked.push({
      weight: 1,
      decision: `End state: you own ${ctx.stats.equity}% of the company.`,
      concept: 'Dilution math',
      explanation: `Each round sells a slice of what's left. From ${ctx.stats.equity}%, a typical seed (~20%), Series A (~20%) and Series B (~15%) leaves you near ${Math.round(ctx.stats.equity * 0.8 * 0.8 * 0.85 * 10) / 10}% before option-pool refreshes. Early percentages are the most expensive ones you'll ever give away.`,
    })
  const g = grade(ctx, ms, st.length)
  return {
    grade: g,
    strengths: st,
    mistakes: picked.map(({ decision, concept, explanation }) => ({ decision, concept, explanation })),
    closingLine: closing(ctx, g),
  }
}

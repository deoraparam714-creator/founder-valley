import { compact, millions, money } from '../../game/format'
import type { Debrief, DebriefMistake, DecisionLogEntry } from '../../game/types'
import { runBurnMultiple, type GameContext } from '../context'

export const PROFESSOR = 'Prof. Meera Iyer'
export const PROFESSOR_TITLE = 'Bengaluru Venture Lab'

interface Candidate extends DebriefMistake {
  weight: number
}

const first = (c: GameContext, tag: string): DecisionLogEntry | undefined => c.log.find((e) => e.tags.includes(tag))
const all = (c: GameContext, tag: string) => c.log.filter((e) => e.tags.includes(tag))
const m = (e: DecisionLogEntry) => `Month ${e.month}`

/** Rupees of MRR per user per month, spoken plainly. */
function perUserLabel(rupees: number): string {
  if (rupees < 1) return 'less than one rupee'
  return `₹${rupees < 10 ? rupees.toFixed(1).replace(/\.0$/, '') : Math.round(rupees)}`
}

function mistakes(c: GameContext): Candidate[] {
  const out: Candidate[] = []
  const s = c.stats
  const funded = c.endReason === 'funded'

  const angel = first(c, 'priced-angel')
  if (angel) {
    const tripped = c.vcHistory.length > 0 && (s.lastPricedPost ?? 0) > s.valuation
    out.push({
      weight: tripped || !funded ? 10 : 6,
      decision: `${m(angel)}: took ${money(800)} at a ${millions(3.2)} pre-money valuation, ${millions(4.0)} post-money, with ${money(angel.before.mrr)} of MRR.`,
      concept: 'The down-round trap',
      explanation: `Remember the angel at Kaapi Katte? I told you that cheque came with a price tag, and I don't only mean the 20%. You raised at a ${millions(4.0)} post-money valuation with ${angel.before.mrr < 0.1 ? 'zero revenue' : `only ${money(angel.before.mrr)} a month in revenue`}. That number became the floor for every future investor. Anyone who prices you lower is leading a down round, which triggers anti-dilution protection for the earlier investors and tells the whole ecosystem that something went wrong. ${tripped ? `When you pitched, your fundamentals supported about ${millions(s.valuation)}, which is below your own last price.` : funded ? 'You got past it, but it narrowed your options.' : 'You never got far enough to hit that wall. The burn that came with the cheque got you first.'} An iSAFE note with a valuation cap, or a smaller cheque, would have bought the same runway without setting a bar the business could not clear yet.`,
    })
  }

  const noVest = first(c, 'no-vesting')
  if (noVest)
    out.push({
      weight: 7,
      decision: `${m(noVest)}: gave a friend 5% on a handshake, with no vesting.`,
      concept: 'Vesting and dead equity',
      explanation:
        'Without vesting, equity is earned on day one. If your friend takes a placement offer in month three, they walk away with the full 5%. That is dead equity, owned by someone who is no longer building. Every seed investor checks the cap table for this in diligence. The standard is a four-year vest with a one-year cliff, precisely because most early working relationships do not last four years, even ones that started in the same hostel wing. Kind founders vest everyone, including themselves.',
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
      explanation: `${burnUp > 0 ? `You added ${money(burnUp)} a month of permanent burn` : `You spent roughly ${money(cashSpent || 20)} on growth`} before you had proof that customers would pay and stay. The Startup Genome study of over 3,200 startups found that premature scaling, meaning spending on hiring, marketing or infrastructure ahead of product-market fit, was the most common pattern among the companies that failed. You have seen the Indian version in the news: startups that hired in thousands during the boom and laid off in thousands when the funding winter came. Scale is an amplifier. It makes a working engine faster and a broken one fail faster. Hire to relieve a bottleneck your customers are creating, not one you are predicting.`,
    })
  }

  const vanity = all(c, 'vanity')
  if (vanity.length) {
    const e = vanity[0]
    const perUser = (s.mrr * 10000) / Math.max(1, s.users)
    out.push({
      weight: 8,
      decision: `${m(e)}: "${e.optionLabel}".`,
      concept: 'False PMF: vanity metrics',
      explanation: `Users went from ${compact(c.startStats.users)} to ${compact(s.users)}, while MRR ended at ${money(s.mrr)}. That is about ${perUserLabel(perUser)} per user per month. Signups feel like product-market fit. They are not. In India especially, people will happily download anything that is free and walk away the day you ask for ₹99. Real product-market fit shows up as a retention curve that flattens, and people willing to pay. Sean Ellis's test asks whether 40% or more of your users would be very disappointed if you disappeared. Growth you buy is growth you rent. When the spend stops, so does the curve.`,
    })
  }

  const services = first(c, 'services-trap')
  if (services)
    out.push({
      weight: 6,
      decision: `${m(services)}: signed a ${money(4.8)} a month deal that needed custom features for one customer.`,
      concept: 'The services trap',
      explanation:
        'The revenue was real. But you spent two months building for one buyer while your product score fell. Revenue that needs custom work scales with headcount, not software, and investors discount it accordingly. Bengaluru is full of product startups that quietly turned into IT services shops this way, one big client at a time. It also creates customer concentration: one champion leaving can take a third of your MRR with them. Custom work is fine when it generalises. This one did not.',
    })

  const leaky = first(c, 'leaky-bucket')
  if (leaky)
    out.push({
      weight: 7,
      decision: `${m(leaky)}: shipped the promised feature instead of fixing onboarding after your biggest account churned.`,
      concept: 'The leaky bucket',
      explanation: `MRR went from ${money(leaky.before.mrr)} to ${money(leaky.after.mrr)} that month. Acquisition pours water in. Churn is a hole in the bucket. When a customer tells you exactly why they left, maybe the OTP never arrived or the KYC step lost them, that is the most valuable product research you will ever get for free. Fix retention before you chase more acquisition, or every new user you win is just refilling the leak.`,
    })

  const burnout = all(c, 'burnout')
  if (burnout.length && (s.morale < 50 || c.endReason === 'morale'))
    out.push({
      weight: c.endReason === 'morale' ? 10 : 6,
      decision: `${m(burnout[0])}: "${burnout[0].optionLabel}". Morale fell from ${burnout[0].before.morale} to ${burnout[0].after.morale}.`,
      concept: 'Morale is a lagging indicator',
      explanation:
        'Burnout never shows up on the dashboard in the week you cause it. It shows up two months later as slower shipping, quiet stand-ups and a resignation message on WhatsApp. For a seed-stage team, losing one person can mean losing a third of the company. Sustainable pace is not softness. It is risk management for your scarcest resource.',
    })

  const ignored = first(c, 'ignored-signal')
  if (ignored)
    out.push({
      weight: 7,
      decision: `${m(ignored)}: ignored a group using your product 4 times more than everyone else, and asking to pay.`,
      concept: 'Listening for product-market fit',
      explanation:
        'That dashboard at Jugaad Labs was the most important thing I showed you all game. Product-market fit rarely arrives where you planned it. It shows up as an outlier: a small group using you far more intensely than anyone else, without being asked, and offering to pay. Plenty of well-known companies started life as a side feature of a different product. Calling it a niche is often what a beachhead looks like from the inside.',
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
        'An investor\'s hard question is rarely about the answer. It is a test of whether you know your own numbers and will tell the truth when they are bad, because for the next ten years they will only know what you tell them. Saying "we are focused on growth", or showing a projection you cannot defend, tells them you either do not know or will not say. A slide promising one percent of 1.4 billion people does the same. The founder who says "you are right, here is my plan" usually wins the room.',
    })

  const bm = runBurnMultiple(c)
  if (bm !== null && bm > 2.5)
    out.push({
      weight: 6,
      decision: `Across the run: burned ${money(c.cumNetBurn)} to add ${money((s.mrr - c.startStats.mrr) * 12)} of annual recurring revenue.`,
      concept: 'Burn multiple',
      explanation: `Burn multiple is net cash burned divided by net new annual recurring revenue. Yours was ${bm}. David Sacks' rule of thumb: under 1 is exceptional, 1 to 1.5 is great, 2 is acceptable, and above 3 means you are buying growth too expensively to keep doing it. In a funding winter, it is the first number an investor checks to see whether your growth is efficient or just funded.`,
    })
  else if (bm === null && c.cumNetBurn > 40 && s.mrr < 1)
    out.push({
      weight: 6,
      decision: `Across the run: burned ${money(c.cumNetBurn)} and ended with ${s.mrr < 0.05 ? 'no' : money(s.mrr)} recurring revenue.`,
      concept: 'Burn multiple',
      explanation: `Burn multiple is net cash burned divided by net new annual recurring revenue. When new revenue is close to zero, the multiple is effectively infinite. Every rupee spent bought learning, not revenue. That is acceptable for a month or two of discovery. Over ${c.month} months, it means the company was spending to stay alive, not to grow.`,
    })

  if (c.endReason === 'runway') {
    const nb = s.burn - s.mrr
    out.push({
      weight: 9,
      decision: `Month ${c.month}: cash hit zero with ${money(s.burn)} a month of burn and ${money(s.mrr)} of MRR.`,
      concept: 'Default alive vs. default dead',
      explanation: `Paul Graham's question: on your current path, with burn and growth held constant, do you reach profitability before the money runs out? With ${money(nb)} a month of net burn and revenue not compounding fast enough to close the gap, you were default dead months before the bank balance said so. The fixes, which are cutting burn, charging more or raising, take three to six months to work. So the question has to be asked while there is still time to act on the answer.`,
    })
  }

  if (funded && c.terms) {
    const after = s.equity
    const projected = Math.round(after * 0.8 * 0.85 * 0.9 * 10) / 10
    out.push({
      weight: after < 70 ? 7 : 3,
      decision: `Closed: ${money(c.terms.raise)} at ${millions(c.terms.preMoney)} pre-money. You now own ${after}%.`,
      concept: 'Dilution math',
      explanation: `Each round sells a slice of what is left, not of the original pie. Selling ${c.terms.dilution}% now takes you to ${after}%. A typical path, about 20% at Series A, about 15% at Series B, plus a 10% ESOP pool top-up, leaves you around ${projected}% before any exit. That is why the early percentages you give away${c.startStats.equity - s.equity > c.terms.dilution + 1 ? ' before a priced round' : ''} matter more than they feel like they do at the time.`,
    })
  }

  // ---- the founder's own life ----
  const L = c.life
  if (c.endReason === 'burnout' && L)
    out.push({
      weight: 10,
      decision: `Day ${L.day}: your body and mind gave out. Functional ${Math.round(L.functional)}, emotional ${Math.round(L.emotional)}.`,
      concept: 'The founder is the company\'s single point of failure',
      explanation:
        'At seed stage nobody else can do your job for a month. Sleep, food, movement and the people who love you are not rewards for after the round. They are the infrastructure the company runs on. Founders who treat their health as a budget line last long enough to win.',
    })
  if (L && L.smokes >= 2)
    out.push({
      weight: c.endReason === 'burnout' ? 7 : 5,
      decision: `You reached for a cigarette on ${L.smokes} evenings to take the edge off.`,
      concept: 'Coping is not recovery',
      explanation:
        'Stress needs somewhere to go, and a smoke feels like relief. But it borrows energy from tomorrow, and the habit compounds just like burn does. Swap the valve: a walk round the lake, a call home, ten minutes of breathing. Same relief, and it pays you back instead of charging interest.',
    })

  return out.sort((a, b) => b.weight - a.weight)
}

function strengths(c: GameContext): string[] {
  const out: { w: number; t: string }[] = []
  const s = c.stats
  const add = (w: number, t: string) => out.push({ w, t })
  const e = (tag: string) => first(c, tag)

  const cd = e('customer-dev')
  if (cd)
    add(9, `${m(cd)}: you personally messaged every signup and interviewed twenty of them instead of buying more traffic. That is Paul Graham's advice to do things that don't scale, and it is why your product score jumped ${cd.after.product - cd.before.product} points in one month.`)
  const boot = e('bootstrap')
  if (boot) add(8, `${m(boot)}: you turned down a ${money(800)} cheque at Kaapi Katte to chase a paying customer. That ${money(1.5)} a month pilot was proof of demand you did not have to price or dilute for.`)
  const vest = e('vesting')
  if (vest) add(6, `${m(vest)}: you put your first equity grant on a four-year vest with a one-year cliff. Boring, correct, and it saves you a painful conversation in diligence.`)
  const price = all(c, 'pricing')[0]
  if (price) add(7, `${m(price)}: you tested willingness to pay with "${price.optionLabel}". Indian users are famously price-sensitive, which is exactly why you have to test it. People lie in interviews, not at checkout.`)
  const ret = e('retention-first')
  if (ret) add(8, `${m(ret)}: you fixed onboarding before shipping the shiny feature. Retention first, acquisition second. That is the leaky-bucket rule, applied under pressure.`)
  const pace = e('sustainable-pace')
  if (pace) add(5, `${m(pace)}: you protected the team's energy over the launch date. Morale ended at ${s.morale}. Teams that don't burn out are still shipping in month twelve.`)
  const pivot = e('pivot')
  if (pivot) add(8, `${m(pivot)}: you followed the usage data into a pivot even though it cost you most of your users. Product-market fit was hiding in a side feature, and you went and got it.`)
  const wedge = e('wedge') ?? e('focus')
  if (wedge) add(6, `${m(wedge)}: you chose focus with "${wedge.optionLabel}". At seed stage, a small, sharp wedge beats a broad, blurry product.`)
  const safe = e('safe')
  if (safe) add(6, `${m(safe)}: you took an iSAFE note with a valuation cap instead of a priced round, and kept the board seat off the table. You bought runway without setting a valuation floor or giving up control.`)
  const adv = e('capital-efficient')
  if (adv) add(5, `${m(adv)}: you got senior engineering judgment for a quarter of a percent instead of ${money(18)} a month of burn. Capital efficiency is a skill investors pay for.`)
  const honest = c.vcAnswers.filter((a) => a.score >= 2).length
  if (honest >= 2)
    add(8, `At Kaveri Ridge, you answered ${honest} of ${c.vcAnswers.length} hard questions with specifics instead of spin. Investors fund founders who know where the problems are hiding in their own numbers.`)
  if (e('honest-metrics') || e('investor-update'))
    add(5, 'Before the meeting, you led with real numbers instead of a projection. That is how you get a second meeting even when the numbers are not perfect yet.')
  if (e('customer-first') && !boot) {
    const cf = e('customer-first')!
    add(6, `${m(cf)}: under pressure, you went back to customers instead of reacting to the noise. Calm is a competitive advantage.`)
  }
  const bm = runBurnMultiple(c)
  if (bm !== null && bm <= 1.5) add(7, `Your burn multiple was ${bm}. You added one rupee of annual recurring revenue for every ₹${bm.toFixed(1)} you burned. That is genuinely efficient growth, and it is the number seed investors check first.`)
  if (c.endReason === 'funded' && c.terms && c.terms.preMoney > c.startStats.valuation * 1.5)
    add(7, `You closed at ${millions(c.terms.preMoney)} pre-money, up from a ${millions(c.startStats.valuation)} starting value. You created real value, and you got paid for it.`)
  const L = c.life
  if (L && L.social + L.functional + L.emotional >= 210)
    add(6, `You looked after yourself while you built: social ${Math.round(L.social)}, functional ${Math.round(L.functional)}, emotional ${Math.round(L.emotional)} at the end. Founders who stay whole make better decisions in month twelve than founders who burn bright in month two.`)
  if (!out.length) {
    if (s.mrr > 0.5) add(3, `You ended with ${money(s.mrr)} in monthly recurring revenue. Someone paid you, through UPI or otherwise, for something you built. Never take that for granted.`)
    else add(2, `You made it ${c.month} months and got yourself into a partner meeting${c.vcHistory.length ? '' : '-ready position'}. Most first-time founders quit before either.`)
  }
  return out
    .sort((a, b) => b.w - a.w)
    .slice(0, 3)
    .map((x) => x.t)
}

function grade(c: GameContext, ms: Candidate[], st: number): string {
  let score = c.endReason === 'funded' ? 76 : c.endReason === 'morale' ? 44 : c.endReason === 'burnout' ? 42 : 48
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
      return 'You did not win because you got lucky. You won because you kept asking what the numbers were telling you. Keep doing that when the numbers get bigger. They only get harder to hear. Now go and call home, and then come and buy me a filter coffee.'
    return 'Congratulations. Now the hard part. Money does not fix a strategy, it amplifies one. Make sure yours is worth amplifying before you spend a single rupee of it.'
  }
  if (c.endReason === 'burnout')
    return 'You ran out of yourself before you ran out of money. I have seen it in this city too many times. The company can raise again; you cannot. When you start the next one, and you will, guard your sleep the way you guard your cap table.'
  if (c.endReason === 'morale')
    return 'You ran out of people before you ran out of money. It is the failure founders see last and investors see first. Next time, put morale on the same dashboard as cash. And listen, my door at the Lab is open whenever you want to try again.'
  return 'Startups rarely die from one bad decision. They die from a series of reasonable ones that nobody added up. Next time, add them up every month, and do it out loud. You are not the first founder in this city to run out of runway, and the good ones come back sharper.'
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
      decision: `End state: ${money(s.burn)} a month of burn against ${money(s.mrr)} of MRR.`,
      concept: 'Default alive vs. default dead',
      explanation: `Paul Graham's test: hold burn and growth constant. Does revenue overtake spending before the money runs out? ${growthNeeded <= 0 ? 'You were default alive: revenue already covered burn. That is the strongest negotiating position a founder can have, because you can walk away from any term sheet, even in a funding winter.' : `You still needed ${money(growthNeeded)} more monthly revenue to break even. Knowing that number, and the month you will hit it, is the first slide of any good board meeting.`}`,
    })
  }
  if (picked.length < 2)
    picked.push({
      weight: 1,
      decision: `End state: you own ${ctx.stats.equity}% of the company.`,
      concept: 'Dilution math',
      explanation: `Each round sells a slice of what is left. From ${ctx.stats.equity}%, a typical seed of about 20%, Series A of about 20% and Series B of about 15% leaves you near ${Math.round(ctx.stats.equity * 0.8 * 0.8 * 0.85 * 10) / 10}%, before any ESOP pool top-ups. Early percentages are the most expensive ones you will ever give away.`,
    })
  const g = grade(ctx, ms, st.length)
  return {
    grade: g,
    strengths: st,
    mistakes: picked.map(({ decision, concept, explanation }) => ({ decision, concept, explanation })),
    closingLine: closing(ctx, g),
  }
}

import { compact, millions, money, runwayLabel } from '../../game/format'
import { hashStr, mulberry32 } from '../../game/rng'
import type { VCAnswer, VCAnswerOption, VCInterrogation } from '../../game/types'
import { mrrMonthsAgo, runBurnMultiple, type GameContext } from '../context'
import { finalizeVerdict, houseVerdict, readiness } from '../vcRules'

export const VC_NAME = 'Vikram Shetty'
export const VC_FIRM = 'Kaveri Ridge Capital'

interface Topic {
  id: string
  priority: (c: GameContext) => number // ≤0 = not applicable
  q: (c: GameContext) => string
  data: (c: GameContext) => string
  vision: (c: GameContext) => string
  deflect: (c: GameContext) => string
}

const has = (c: GameContext, tag: string) => c.log.some((e) => e.tags.includes(tag))
const mrrWord = (m: number) => (m < 0.05 ? 'zero' : money(m))
/** Rupees of MRR per user per month (MRR unit = ₹10,000). */
const perUser = (c: GameContext) => {
  const v = (c.stats.mrr * 10000) / Math.max(1, c.stats.users)
  if (v < 1) return `${Math.round(v * 100)} paise`
  return v < 10 ? `₹${v.toFixed(1).replace(/\.0$/, '')}` : `₹${Math.round(v)}`
}

const TOPICS: Topic[] = [
  {
    id: 'down-round',
    priority: (c) => (c.stats.lastPricedPost !== null && c.stats.valuation < c.stats.lastPricedPost * 1.15 ? 100 : 0),
    q: (c) =>
      `Your angel round priced you at ${millions(c.stats.lastPricedPost!)} post-money. On today's numbers I'd put you closer to ${millions(c.stats.valuation)}. Why should I pay more than your angel did?`,
    data: () =>
      'Honestly, we priced that round too early. I would rather take a fair number and keep a clean story than defend a valuation our revenue can\'t support yet. I\'ve already spoken to our angel about it.',
    vision: () => 'That price reflects where we\'re going, not where we are. In twelve months it will look cheap.',
    deflect: () => 'Our angel has backed twenty startups. I trust that she priced it correctly.',
  },
  {
    id: 'burn-no-revenue',
    priority: (c) => (c.stats.mrr < 1 && c.stats.burn >= 12 ? 95 : c.stats.mrr < 1 ? 60 : 0),
    q: (c) =>
      `You burn ${money(c.stats.burn)} a month and your MRR is ${mrrWord(c.stats.mrr)}. Will Indians actually pay for this, and how do you reach ${money(10)} MRR in ${runwayLabel(c.stats.runway)} months of runway?`,
    data: (c) =>
      `On the current plan, we don't. That's the honest answer. This month I'm moving our ${Math.max(8, Math.round(c.stats.users * 0.05))} most active users to a ₹299 plan on UPI autopay, and if fewer than five convert, I cut burn to ${money(c.stats.burn * 0.6)} and stretch the runway.`,
    vision: () =>
      'Indians pay once they see the value. Every big consumer app looked like this at our stage. Usage first, money later.',
    deflect: () => 'We\'re focused on users right now. With 1.4 billion people, the revenue will follow.',
  },
  {
    id: 'vanity',
    priority: (c) => (c.stats.users >= 1200 && (c.stats.mrr * 1000) / Math.max(1, c.stats.users) < 1.6 ? 92 : 0),
    q: (c) =>
      `You have ${compact(c.stats.users)} users and ${mrrWord(c.stats.mrr)} in MRR. That's about ${perUser(c)} per user per month. Are these customers, or tourists?`,
    data: (c) =>
      `Mostly tourists, if I'm honest. About ${Math.max(30, Math.round(c.stats.users * 0.06))} come back every week, many from Tier-2 cities, and they're the ones paying. Everything we build next is for them.`,
    vision: () => 'They\'re early adopters. Once we hit scale, we switch on the paid plan and the money comes.',
    deflect: () => 'Our WhatsApp community is super active. Engagement is going up every week.',
  },
  {
    id: 'runway',
    priority: (c) => (c.stats.runway < 3 ? 90 : 0),
    q: (c) =>
      `You have ${runwayLabel(c.stats.runway)} months of runway. If I say no today, what happens on day ${Math.max(15, Math.round(c.stats.runway * 30))}?`,
    data: (c) =>
      `I cut burn to ${money(c.stats.burn * 0.55)}, we go back to just the founders on small stipends, and that buys roughly ${Math.max(2, Math.round((c.stats.cash / Math.max(1, c.stats.burn * 0.55 - c.stats.mrr)) * 10) / 10)} months. I'd rather raise from you, but I won't die waiting for a yes.`,
    vision: () => 'I\'m confident we close this round. Two other funds have already asked for our data room.',
    deflect: () => 'We\'ll do some jugaad and figure it out. We always have.',
  },
  {
    id: 'burn-multiple',
    priority: (c) => {
      const bm = runBurnMultiple(c)
      return bm !== null && bm > 2.5 ? 85 : 0
    },
    q: (c) =>
      `You've burned ${money(c.cumNetBurn)} to add ${money((c.stats.mrr - c.startStats.mrr) * 12)} of annual revenue. That's a burn multiple of ${runBurnMultiple(c)}. Why does that get better and not worse?`,
    data: () =>
      'A lot of that spend was one-time: GST and compliance setup, one bad hire, and Instagram ads that cost far more per user than WhatsApp referrals. We\'ve stopped the ads, and I\'ll send you last month\'s breakdown tonight.',
    vision: () => 'Early burn is an investment. Once we hit scale, the efficiency takes care of itself.',
    deflect: () => 'I don\'t think burn multiple is the right way to look at us at this stage.',
  },
  {
    id: 'cap-table',
    priority: (c) => (c.stats.equity < 90 ? 80 : 0),
    q: (c) =>
      `You own ${c.stats.equity}% before a priced round. Who holds the other ${Math.round((100 - c.stats.equity) * 10) / 10}%, and are your co-founders actually vesting?`,
    data: (c) =>
      has(c, 'no-vesting')
        ? 'Our designer got 5% with no vesting. That was a mistake, and I\'ll fix it with a re-vest before we close. Everyone else vests over four years with a one-year cliff.'
        : 'Every share, including my co-founders\', vests over four years with a one-year cliff. The ESOP pool is set aside, and I can walk you through every line.',
    vision: () => 'Everyone on our cap table believes in the mission. Alignment matters more than percentages.',
    deflect: () => 'It\'s pretty standard. Our CA set it all up, so I haven\'t looked too closely.',
  },
  {
    id: 'growth',
    priority: (c) => (c.stats.mrr >= 2.5 ? 75 : 0),
    q: (c) => {
      const prev = mrrMonthsAgo(c, 2)
      return prev > 0.2
        ? `${money(c.stats.mrr)} MRR, up from ${money(prev)} two months ago. Good. What breaks first when that's ten times bigger?`
        : `${money(c.stats.mrr)} MRR from a standing start. Good. What breaks first when that's ten times bigger?`
    },
    data: () =>
      'Onboarding and payments. I still personally set up every account paying over ₹3,000 a month, and about one in five UPI autopay mandates fails at renewal. Fixing both is the first use of your money.',
    vision: () => 'Nothing. We built this to scale across India from day one.',
    deflect: () => 'Honestly, we\'re focused on next month. We\'ll solve scale when we get there.',
  },
  {
    id: 'product',
    priority: (c) => (c.stats.product < 45 ? 70 : 0),
    q: () => 'Be straight with me. If I open your app right now, will I be impressed, or will I be filing bug reports?',
    data: () =>
      'Filing bug reports. The core flow works, the edges are rough, and too many users drop off at the OTP screen. I\'d rather show you the one thing users keep coming back for than pretend it\'s polished.',
    vision: () => 'Impressed. We\'ve obsessed over every detail of the experience.',
    deflect: () => 'We\'re in beta, so a few rough edges are expected.',
  },
  {
    id: 'morale',
    priority: (c) => (c.stats.morale < 45 ? 68 : 0),
    q: () => 'How is the team holding up? Founders lie to me about this more than anything else.',
    data: () =>
      'Tired. We had a brutal stretch and I made one bad call pushing through it. We\'ve reset the pace, and I\'ll tell you if it slips again.',
    vision: () => 'The team is incredibly mission-driven. They would run through walls for this.',
    deflect: () => 'Everyone\'s great. We\'re like a family.',
  },
  {
    id: 'origin',
    priority: () => 50,
    q: (c) =>
      c.founder.origin === 'student'
        ? 'Placement season is coming. If I fund you on Monday, do you take the job offer or drop out, and what do your parents say?'
        : 'You left a big product company, and you\'ve clearly built something good. But who is selling it? Right now it looks like nobody is.',
    data: (c) =>
      c.founder.origin === 'student'
        ? 'I\'ve told the placement cell I\'m opting out. My parents are nervous, so we agreed on an eighteen-month deadline. If you fund us, I apply for startup leave from college that same week.'
        : `Me. I've closed every customer we have myself, and I was bad at it at first. I've done ${20 + c.month * 6} sales calls so far and I get better every week.`,
    vision: (c) =>
      c.founder.origin === 'student'
        ? 'Plenty of great founders dropped out. I\'m all in, and my parents will come around.'
        : 'Great products sell themselves. Our users are our sales team.',
    deflect: (c) =>
      c.founder.origin === 'student'
        ? 'I\'d rather keep the placement option open until the round is closed.'
        : 'We plan to hire a head of sales with this round.',
  },
  {
    id: 'why-you',
    priority: () => 30,
    q: () => 'A competitor in your space just raised ₹100 crore. Why do you win, and why won\'t a big company simply copy you?',
    data: (c) =>
      `Because we talk to more customers than any of them. ${c.stats.mrr > 0 ? `Our ${money(c.stats.mrr)} of MRR came from conversations and WhatsApp referrals, not ads.` : 'Every feature we shipped this year came from a user interview, not a brainstorm.'} At our stage, speed of learning is the only moat.`,
    vision: () => 'Because we\'re building the platform the whole country will run on in five years.',
    deflect: () => 'Honestly, I don\'t think about competitors much.',
  },
  {
    id: 'secret',
    priority: () => 20,
    q: () => 'What do you believe about this market that most smart people disagree with?',
    data: () =>
      'That the real buyer isn\'t who everyone thinks. Everyone builds for English-speaking metro users. The people with the pain and the budget are in Tier-2 towns, and they want it in their own language.',
    vision: () => 'That this is a ₹1 lakh crore market hiding in plain sight.',
    deflect: () => 'I think most people agree with us. It\'s pretty obvious once you see it.',
  },
]

function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function opener(c: GameContext): string {
  const s = c.stats
  const visits = c.vcHistory.length
  if (visits > 0) {
    const last = c.vcHistory[visits - 1]
    return last.outcome === 'pass'
      ? `"You came back. Most founders don't." He doesn't offer chai this time. "You have fifteen minutes. Show me what changed."`
      : `"Month ${c.month}. Last time I said come back with better numbers." He opens your data room. "Let's see if you did."`
  }
  if (s.runway < 3)
    return `He has your numbers open before you sit down. "I'll be direct, because you don't have time for me not to be. ${runwayLabel(s.runway)} months of runway. Let's talk."`
  if (s.mrr >= 3)
    return `"${money(s.mrr)} a month. People in Koramangala have started mentioning your name to me." He turns his screen so you can see your own dashboard. "Convince me they're right."`
  return `He shakes your hand without fully standing up. "I read your deck in the car. Silk Board gave me forty minutes. I have three questions. Most founders don't make it past two."`
}

export function mockVCQuestions(ctx: GameContext): VCInterrogation {
  const rand = mulberry32(hashStr(`${ctx.seed}:vc:${ctx.month}:${ctx.vcHistory.length}`))
  const picked = TOPICS.map((t) => ({ t, p: t.priority(ctx) }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p)
    .slice(0, 3)
    .map((x) => x.t)
  const options: VCAnswerOption[][] = picked.map((t) =>
    shuffle<VCAnswerOption>(
      [
        { text: t.data(ctx), tone: 'data' },
        { text: t.vision(ctx), tone: 'vision' },
        { text: t.deflect(ctx), tone: 'deflect' },
      ],
      rand,
    ),
  )
  return {
    questions: picked.map((t) => t.q(ctx)),
    options,
    opener: opener(ctx),
    reaction: '',
    outcome: 'maybe',
    valuationDelta: 0,
  }
}

export function mockVCVerdict(ctx: GameContext, answers: VCAnswer[]): VCInterrogation {
  const house = houseVerdict(ctx, answers)
  const { r, valuationDelta } = house
  // Pre-check the hard rules so the words match the money.
  const check = finalizeVerdict(ctx, { questions: [], reaction: '', outcome: house.outcome, valuationDelta })
  const outcome = check.outcome
  const s = ctx.stats
  const best = [...answers].sort((a, b) => b.score - a.score)[0]
  const worst = [...answers].sort((a, b) => a.score - b.score)[0]

  const parts: string[] = []
  // 1. Reaction to how they answered.
  const honest = answers.filter((a) => a.score >= 2).length
  if (honest >= 2) parts.push('You didn\'t flinch when I pushed. You know exactly where the problems are in your own numbers, and that\'s rarer than you\'d think.')
  else if (worst && worst.score < 0)
    parts.push(`When I asked "${trimQ(worst.question)}", you gave me the answer every founder gives. I've heard it four times this week.`)
  else parts.push('You were fine. Fine is the problem. I see forty fine pitches a month in this city.')

  // 2. The numbers.
  if (r.downRound)
    parts.push(
      `Here's the real issue: your last round was priced at ${millions(s.lastPricedPost!)} and your business today supports about ${millions(s.valuation)}. Anyone who leads this is leading a down round, and that's a conversation with your angel I don't want to have for you.`,
    )
  else if (s.mrr >= 4)
    parts.push(`${money(s.mrr)} in MRR${r.growth !== null && r.growth > 0.2 ? `, growing ${Math.round(r.growth * 50)}% a month` : ''}, on ${money(s.burn)} of burn. That's a business, not a college project.`)
  else if (s.mrr >= 1.5) parts.push(`${money(s.mrr)} in MRR is a real signal. It's not yet a pattern.`)
  else if (s.users >= 1200) parts.push(`${compact(s.users)} users and ${mrrWord(s.mrr)} in MRR. Attention isn't the same thing as demand.`)
  else parts.push(`${mrrWord(s.mrr)} in MRR and ${money(s.burn)} a month going out the door. I can't underwrite hope.`)

  // 3. Verdict line.
  if (outcome === 'fund') {
    parts.push('We\'d like to lead your seed round. I\'ll send you a term sheet tonight. Don\'t shop it around.')
  } else if (check.downgradeReason) {
    parts.push(VC_DOWNGRADE_LINES[check.downgradeReason](ctx).trim())
  } else if (outcome === 'maybe') {
    const target = Math.max(4, Math.ceil(s.mrr * 1.8))
    parts.push(
      `I'm not saying no. Get to ${money(target)} in MRR without burning the place down, and I'll take the meeting again${best && best.score >= 2 ? '. And I\'ll remember how you answered the hard question' : ''}.`,
    )
  } else {
    parts.push(
      honest >= 2
        ? `I'm going to pass for now. Not on you, on the business. Nobody is paying you enough yet to prove demand. Get ${s.mrr < 1 ? 'your first few customers to pay real rupees' : `MRR past ${money(Math.max(4, Math.ceil(s.mrr * 2)))}`}, and call me before you call anyone else.`
        : 'I\'m going to pass, and I\'ll tell you why, because most investors won\'t: I don\'t yet believe you know what\'s working. Figure that out, and the money gets easy.',
    )
  }
  return { questions: answers.map((a) => a.question), reaction: parts.map(cap).join(' '), outcome, valuationDelta }
}

/** The sentence that actually asks the question, trimmed for quoting. */
const trimQ = (q: string) => {
  const sentences = q.split(/(?<=[.?!])\s+/)
  const ask = [...sentences].reverse().find((x) => x.trim().endsWith('?')) ?? sentences[0]
  return ask.length > 110 ? ask.slice(0, 107) + '…' : ask
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

export const VC_DOWNGRADE_LINES = {
  'down-round': (ctx: GameContext) =>
    ` One more thing. On the terms I'd offer, this is a down round from your ${millions(ctx.stats.lastPricedPost!)} angel price. I won't lead that. Grow into your last valuation and call me.`,
  'below-start': () =>
    ' Truthfully, the price I could justify today is below where you started. Build a little more value and I\'ll pay you properly for it.',
}

export const readinessFor = readiness

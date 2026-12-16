import { compact, millions, money, runwayLabel } from '../../game/format'
import { hashStr, mulberry32 } from '../../game/rng'
import type { VCAnswer, VCAnswerOption, VCInterrogation } from '../../game/types'
import { mrrMonthsAgo, runBurnMultiple, type GameContext } from '../context'
import { finalizeVerdict, houseVerdict, readiness } from '../vcRules'

export const VC_NAME = 'Margot Vance'
export const VC_FIRM = 'Sandhill & Partners'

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
const perUser = (c: GameContext) => {
  const v = (c.stats.mrr * 1000) / Math.max(1, c.stats.users)
  return v < 1 ? `${Math.round(v * 100)} cents` : `$${v.toFixed(2)}`
}

const TOPICS: Topic[] = [
  {
    id: 'down-round',
    priority: (c) => (c.stats.lastPricedPost !== null && c.stats.valuation < c.stats.lastPricedPost * 1.15 ? 100 : 0),
    q: (c) =>
      `Your angel round priced you at ${millions(c.stats.lastPricedPost!)} post-money. On today's numbers I'd put you closer to ${millions(c.stats.valuation)}. Why should I pay a step-up — and what happens to your cap table if I don't?`,
    data: () =>
      'Honestly, we priced that round too early. I would rather take a fair number and keep a clean story than defend a valuation the revenue can\'t support yet. I\'ve already talked to our angel about it.',
    vision: () => 'That price reflects where we\'re going, not where we are. In twelve months it will look cheap.',
    deflect: () => 'Our angel is a sophisticated investor. I trust that she priced it correctly.',
  },
  {
    id: 'burn-no-revenue',
    priority: (c) => (c.stats.mrr < 1 && c.stats.burn >= 12 ? 95 : c.stats.mrr < 1 ? 60 : 0),
    q: (c) =>
      `You're burning ${money(c.stats.burn)} a month and your MRR is ${mrrWord(c.stats.mrr)}. Walk me through how this gets to $10K MRR before your ${runwayLabel(c.stats.runway)} months of runway run out.`,
    data: (c) =>
      `On the current plan, it doesn't — that's the honest answer. I'm converting our ${Math.max(8, Math.round(c.stats.users * 0.05))} most active users into paid pilots this month, and if fewer than five convert, I cut burn to ${money(c.stats.burn * 0.6)} and extend the runway.`,
    vision: () =>
      'Revenue lags in this category. Every winner looked like this at our stage — once usage compounds, monetization is the easy part.',
    deflect: () => 'We\'ve deliberately not focused on revenue yet. Growth first. The money follows.',
  },
  {
    id: 'vanity',
    priority: (c) => (c.stats.users >= 1200 && (c.stats.mrr * 1000) / Math.max(1, c.stats.users) < 1.6 ? 92 : 0),
    q: (c) =>
      `You have ${compact(c.stats.users)} users and ${mrrWord(c.stats.mrr)} in MRR. That's about ${perUser(c)} per user per month. Are these customers — or tourists?`,
    data: (c) =>
      `Mostly tourists, if I'm honest. The ~${Math.max(30, Math.round(c.stats.users * 0.06))} who come back every week behave completely differently — they're the ones paying, and everything we build next is for them.`,
    vision: () => 'They\'re early adopters. Monetization is a switch we can flip once we hit critical mass.',
    deflect: () => 'Engagement is up and to the right. We\'re really happy with how the community is growing.',
  },
  {
    id: 'runway',
    priority: (c) => (c.stats.runway < 3 ? 90 : 0),
    q: (c) =>
      `You have ${runwayLabel(c.stats.runway)} months of runway. If I say no today, what happens on day ${Math.max(15, Math.round(c.stats.runway * 30))}?`,
    data: (c) =>
      `I cut burn to ${money(c.stats.burn * 0.55)}, go down to the two of us, and that buys roughly ${Math.max(2, Math.round((c.stats.cash / Math.max(1, c.stats.burn * 0.55 - c.stats.mrr)) * 10) / 10)} months. I'd rather raise from you, but I'm not going to die waiting for a yes.`,
    vision: () => 'I\'m confident we close this round. We have strong interest from a few other firms.',
    deflect: () => 'We\'ll figure it out. We always have.',
  },
  {
    id: 'burn-multiple',
    priority: (c) => {
      const bm = runBurnMultiple(c)
      return bm !== null && bm > 2.5 ? 85 : 0
    },
    q: (c) =>
      `You've burned ${money(c.cumNetBurn)} to add ${money((c.stats.mrr - c.startStats.mrr) * 12)} of ARR. That's a burn multiple of ${runBurnMultiple(c)}. Why does that get better instead of worse?`,
    data: () =>
      'Because a lot of that spend was one-time: setup, a bad hire decision, an experiment that failed. Last month\'s marginal number is much better, and I\'ll send you the monthly breakdown tonight.',
    vision: () => 'Early burn is an investment. Once we hit scale, the efficiency takes care of itself.',
    deflect: () => 'I don\'t think burn multiple is the right lens at our stage.',
  },
  {
    id: 'cap-table',
    priority: (c) => (c.stats.equity < 90 ? 80 : 0),
    q: (c) =>
      `You own ${c.stats.equity}% before a priced round. Who has the other ${Math.round((100 - c.stats.equity) * 10) / 10}% — and did they earn it?`,
    data: (c) =>
      has(c, 'no-vesting')
        ? 'Our designer has 5% with no vesting — that was a mistake, and I\'ll fix it with a re-vest before we close. Everything else is on a standard four-year vest with a one-year cliff.'
        : 'Every grant is on a four-year vest with a one-year cliff, and I can walk you through each line. Nobody on the cap table is dead equity.',
    vision: () => 'Everyone on the cap table is a true believer. Alignment matters more than percentages.',
    deflect: () => 'It\'s pretty standard. Every startup gives up equity early.',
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
      'Onboarding. It\'s still half manual — I personally set up every account over $300 a month. Automating that is the first use of your money.',
    vision: () => 'Nothing. We architected this to scale from day one.',
    deflect: () => 'Honestly, we\'re focused on next month. We\'ll solve scale when we get there.',
  },
  {
    id: 'product',
    priority: (c) => (c.stats.product < 45 ? 70 : 0),
    q: () => 'Be straight with me. If I opened your product right now, would I be impressed — or would I be filing bug reports?',
    data: () =>
      'Filing bug reports. The core workflow is solid and the edges are rough. I\'d rather show you the one thing users keep repeating back to us than pretend it\'s polished.',
    vision: () => 'Impressed. We\'ve obsessed over every detail of the experience.',
    deflect: () => 'We\'re in beta, so some rough edges are expected.',
  },
  {
    id: 'morale',
    priority: (c) => (c.stats.morale < 45 ? 68 : 0),
    q: () => 'How is the team holding up? It\'s the thing founders lie to me about most.',
    data: () =>
      'Tired. We had a brutal stretch and I made one bad call pushing through it. We\'ve reset the pace — and I\'ll tell you if it slips again.',
    vision: () => 'The team is incredibly mission-driven. They\'d run through walls for this.',
    deflect: () => 'Everyone\'s great. We\'re like a family.',
  },
  {
    id: 'origin',
    priority: () => 50,
    q: (c) =>
      c.founder.origin === 'student'
        ? 'You\'re still enrolled. If I wire the money on Monday, are you dropping out on Tuesday?'
        : 'You\'ve clearly built something good. Who is selling it? Because right now it looks like nobody is.',
    data: (c) =>
      c.founder.origin === 'student'
        ? 'I moved to part-time last term and the leave-of-absence form is already filled out. If you fund us, I file it that afternoon.'
        : `Me. I've closed every customer we have myself, and I was bad at it at first. I've done ${20 + c.month * 6} sales calls so far and I'm getting better every week.`,
    vision: (c) =>
      c.founder.origin === 'student'
        ? 'Some of the best companies in the world were started by dropouts. I\'m all in.'
        : 'Great products sell themselves. Our users are our sales team.',
    deflect: (c) =>
      c.founder.origin === 'student'
        ? 'I\'d rather not commit to that until the round is closed.'
        : 'We plan to hire a head of sales with this round.',
  },
  {
    id: 'why-you',
    priority: () => 30,
    q: () => 'There are fifty teams building in this space. Why does yours win?',
    data: (c) =>
      `Because we've talked to more customers than any of them. ${c.stats.mrr > 0 ? `Our ${money(c.stats.mrr)} of MRR came from conversations, not ads.` : 'Every feature we shipped this year came from an interview, not a brainstorm.'} Speed of learning is the only moat at our stage.`,
    vision: () => 'Because we\'re building the platform the whole industry will run on in five years.',
    deflect: () => 'Honestly, I don\'t think about competitors much.',
  },
  {
    id: 'secret',
    priority: () => 20,
    q: () => 'What do you believe about this market that most smart people disagree with?',
    data: () =>
      'That the buyer isn\'t who everyone thinks. Everyone sells to the CTO. The person with the budget and the pain is two levels down, and nobody\'s built for them.',
    vision: () => 'That this is a hundred-billion-dollar market hiding in plain sight.',
    deflect: () => 'I think most people agree with us — it\'s pretty obvious once you see it.',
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
      ? `"You came back. Most founders don't." She doesn't offer coffee this time. "You have fifteen minutes. Show me what changed."`
      : `"Month ${c.month}. Last time I said come back with better numbers." She opens your data room. "Let's see if you did."`
  }
  if (s.runway < 3)
    return `She has your numbers open before you sit down. "I'll be direct, because you don't have time for me not to be. ${runwayLabel(s.runway)} months of runway. Let's talk."`
  if (s.mrr >= 3)
    return `"${money(s.mrr)} a month. People have started mentioning your name to me." She turns her screen so you can see your own dashboard. "Convince me they're right."`
  return `She shakes your hand without standing all the way up. "I read your deck on the way in. I have three questions. Most founders don't make it past two."`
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
  if (honest >= 2) parts.push('You didn\'t flinch when I pushed. You know where the bodies are buried in your own numbers, and that\'s rarer than you\'d think.')
  else if (worst && worst.score < 0)
    parts.push(`When I asked "${trimQ(worst.question)}", you gave me the answer every founder gives. I've heard it four times this week.`)
  else parts.push('You were fine. Fine is the problem — I see forty "fine" pitches a month.')

  // 2. The numbers.
  if (r.downRound)
    parts.push(
      `Here's the real issue: your last round was priced at ${millions(s.lastPricedPost!)} and your business today supports about ${millions(s.valuation)}. Anyone who leads this is leading a down round, and that's a conversation with your angel I don't want to have for you.`,
    )
  else if (s.mrr >= 4)
    parts.push(`${money(s.mrr)} in MRR${r.growth !== null && r.growth > 0.2 ? `, growing ${Math.round(r.growth * 50)}% a month` : ''}, on ${money(s.burn)} of burn — that's a business, not a science project.`)
  else if (s.mrr >= 1.5) parts.push(`${money(s.mrr)} in MRR is a real signal. It's not yet a pattern.`)
  else if (s.users >= 1200) parts.push(`${compact(s.users)} users and ${mrrWord(s.mrr)} in MRR. Attention isn't the same thing as demand.`)
  else parts.push(`${mrrWord(s.mrr)} in MRR and ${money(s.burn)} a month going out the door. I can't underwrite hope.`)

  // 3. Verdict line.
  if (outcome === 'fund') {
    parts.push('We\'d like to lead your seed. I\'ll have a term sheet to you tonight. Don\'t shop it.')
  } else if (check.downgradeReason) {
    parts.push(VC_DOWNGRADE_LINES[check.downgradeReason](ctx).trim())
  } else if (outcome === 'maybe') {
    const target = Math.max(4, Math.ceil(s.mrr * 1.8))
    parts.push(
      `I'm not saying no. Get to $${target}K in MRR without lighting the building on fire, and I'll take the meeting again${best && best.score >= 2 ? ' — and I\'ll remember how you answered the hard question' : ''}.`,
    )
  } else {
    parts.push(
      honest >= 2
        ? `I'm going to pass for now — not on you, on the business. Nobody is paying you enough yet to prove demand. Get ${s.mrr < 1 ? 'your first few customers to pay real money' : `MRR past $${Math.max(4, Math.ceil(s.mrr * 2))}K`}, and call me before you call anyone else.`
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
    ` One more thing — on the terms I'd offer, this is a down round from your ${millions(ctx.stats.lastPricedPost!)} angel price. I won't lead that. Grow into your last valuation and call me.`,
  'below-start': () =>
    ' Truthfully, the price I could justify today is below where you started. Build a little more value and I\'ll pay you properly for it.',
}

export const readinessFor = readiness

import { compact, millions, money } from '../../game/format'
import { hashStr, mulberry32 } from '../../game/rng'
import type { MarketEvent } from '../../game/types'
import type { GameContext } from '../context'

interface EventDef {
  id: string
  when: (c: GameContext) => boolean
  make: (c: GameContext) => MarketEvent
}

const EVENTS: EventDef[] = [
  {
    id: 'rates',
    when: () => true,
    make: (c) => ({
      headline: 'Funding Winter Is Back and Seed Investors Get Pickier',
      body: `Foreign funds are pulling back from Indian startups, and every seed investor in Bengaluru is suddenly talking about discipline. Valuations at your stage drop about 15 percent, so your ${millions(c.stats.valuation)} just got harder to defend.`,
      resourceDelta: { valuation: -0.25 },
    }),
  },
  {
    id: 'hot-category',
    when: () => true,
    make: () => ({
      headline: 'New Government Startup Scheme Backs Your Sector',
      body: 'The government announces a new startup fund and tax benefits aimed squarely at your category, and every startup news site calls it the next big wave. Investors who ghosted you last month now want a quick call.',
      resourceDelta: { valuation: 0.35, brand: 4 },
    }),
  },
  {
    id: 'credits',
    when: (c) => c.month >= 2,
    make: (c) => ({
      headline: 'Your Free Cloud Credits Just Ran Out',
      body: `The startup cloud credits you forgot about expired on the 1st. Your first real server bill is ${money(7.8)}, paid out of a ${money(c.stats.cash)} bank balance.`,
      resourceDelta: { cash: -7.8 },
    }),
  },
  {
    id: 'newsletter',
    when: () => true,
    make: (c) => ({
      headline: 'Your LinkedIn Post Goes Viral Across Bengaluru',
      body: `Your honest post about what went wrong in your first month gets shared by half the startup crowd in HSR Layout and Indiranagar. Signups jump overnight, and your ${compact(c.stats.users)} users just got company.`,
      resourceDelta: { users: 520, brand: 6 },
    }),
  },
  {
    id: 'outage',
    when: (c) => c.stats.users > 100,
    make: (c) => ({
      headline: 'Monsoon Power Cut Takes You Offline for Six Hours',
      body: `A 2am storm knocks out power in Koramangala halfway through a database migration someone ran from a laptop. You are down for six hours, ${c.stats.mrr > 0 ? 'two paying customers ask for refunds' : 'your loudest user posts the error page'}, and nobody on the team sleeps.`,
      resourceDelta: { morale: -8, brand: -3, ...(c.stats.mrr > 0.5 ? { mrr: -0.3 } : {}) },
    }),
  },
  {
    id: 'competitor-dies',
    when: () => true,
    make: () => ({
      headline: 'A Food Delivery Giant Shuts Its Copycat App',
      body: 'A food-delivery giant that launched a side app in your category quietly shuts it down to cut costs. Its users need a new home by the end of the month, and some of them find you.',
      resourceDelta: { users: 340, mrr: 0.6 },
    }),
  },
  {
    id: 'champion-leaves',
    when: (c) => c.stats.mrr >= 2,
    make: (c) => ({
      headline: 'Your Champion at Your Biggest Client Quits',
      body: `The manager who bought your product just left for another company, and her replacement is reviewing all vendors. About ${money(c.stats.mrr * 0.15)} of your ${money(c.stats.mrr)} MRR is now at risk, and some of it walks.`,
      resourceDelta: { mrr: -Math.round(c.stats.mrr * 0.15 * 10) / 10, morale: -4 },
    }),
  },
  {
    id: 'poaching',
    when: (c) => c.stats.morale < 75,
    make: () => ({
      headline: 'Recruiter Season Hits Bengaluru',
      body: 'A global AI lab opens a Whitefield office and offers ₹90 lakh a year to anyone who can spell inference. Two people on your team get LinkedIn messages the same morning, and nobody leaves, but everybody thinks about it.',
      resourceDelta: { morale: -7 },
    }),
  },
  {
    id: 'enterprise-pilot',
    when: (c) => c.stats.product >= 55,
    make: () => ({
      headline: 'A Big IT Services Firm Wants a Paid Pilot',
      body: 'The innovation team at a giant IT services company in Electronic City found you on LinkedIn and wants a 90-day paid pilot. Their vendor registration form is 41 pages long, but the logo will look incredible on your deck.',
      resourceDelta: { mrr: 1.2, brand: 4 },
    }),
  },
  {
    id: 'acquired-friend',
    when: () => true,
    make: () => ({
      headline: 'Founders You Know Get Acquired for a Rumoured ₹300 Crore',
      body: 'Two founders who used to share your table at the co-working space sell their startup to a big product company. The WhatsApp group explodes, and your team remembers why they signed up for this.',
      resourceDelta: { morale: 8, brand: 2 },
    }),
  },
  {
    id: 'platform',
    when: (c) => c.stats.users > 300,
    make: () => ({
      headline: 'New UPI Autopay Rules Break Your Payment Flow',
      body: 'A new rule on recurring payments means every user has to re-approve their UPI autopay mandate with an extra step. You spend a week rewriting the payment flow instead of shipping, and some users never come back.',
      resourceDelta: { product: -5, users: -90 },
    }),
  },
  {
    id: 'tax',
    when: (c) => c.month >= 3,
    make: () => ({
      headline: 'The GST Notice Nobody Expected',
      body: `Your CA calls and says it is a small thing. It is not a small thing: a filing mistake from your first quarter means you owe ${money(6)} in late GST and penalties.`,
      resourceDelta: { cash: -6 },
    }),
  },
]

export function mockMarketEvent(ctx: GameContext): MarketEvent {
  const rand = mulberry32(hashStr(`${ctx.seed}:market:${ctx.month}`))
  // usedEvents holds headlines already shown this run.
  const pool = EVENTS.filter((e) => e.when(ctx) && !ctx.usedEvents.includes(e.make(ctx).headline))
  const list = pool.length ? pool : EVENTS
  return list[Math.floor(rand() * list.length)].make(ctx)
}

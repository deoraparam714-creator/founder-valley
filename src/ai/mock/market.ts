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
      headline: 'Rates Tick Up. Seed Investors Get Pickier.',
      body: `The Fed nudged rates again and every fund on Sand Hill Road is re-reading its own memo about "discipline." Market-implied valuations at your stage drop about 15%. Your ${millions(c.stats.valuation)} just got harder to defend.`,
      resourceDelta: { valuation: -0.25 },
    }),
  },
  {
    id: 'hot-category',
    when: () => true,
    make: () => ({
      headline: 'Your Category Is Suddenly Hot',
      body: 'A big-tech keynote name-checks your exact problem space. Three newsletters run "the next big wave" pieces by noon. Investors who ghosted you last month are now asking for "a quick catch-up."',
      resourceDelta: { valuation: 0.35, brand: 4 },
    }),
  },
  {
    id: 'credits',
    when: (c) => c.month >= 2,
    make: (c) => ({
      headline: 'Your Cloud Credits Just Expired',
      body: `The $25K in startup credits you forgot about ran out on the 1st. Your first real infrastructure bill is $7.8K — paid out of a ${money(c.stats.cash)} bank balance.`,
      resourceDelta: { cash: -7.8 },
    }),
  },
  {
    id: 'newsletter',
    when: () => true,
    make: (c) => ({
      headline: 'Featured in a 200K-Reader Newsletter',
      body: `A widely-read operator newsletter calls you "the most underrated tool I tried this quarter." Signups jump overnight. Your ${compact(c.stats.users)} users just got company.`,
      resourceDelta: { users: 520, brand: 6 },
    }),
  },
  {
    id: 'outage',
    when: (c) => c.stats.users > 100,
    make: (c) => ({
      headline: 'Six-Hour Production Outage',
      body: `A migration script deletes an index at 2am. You are down for six hours. ${c.stats.mrr > 0 ? 'Two paying customers ask for credits.' : 'Your loudest user posts the error page.'} The team doesn\'t sleep.`,
      resourceDelta: { morale: -8, brand: -3, ...(c.stats.mrr > 0.5 ? { mrr: -0.3 } : {}) },
    }),
  },
  {
    id: 'competitor-dies',
    when: () => true,
    make: () => ({
      headline: 'A Competitor Quietly Shuts Down',
      body: 'A seed-stage rival announces it is "winding down to explore other opportunities." Their users need a new home by the end of the month. Some of them find you.',
      resourceDelta: { users: 340, mrr: 0.6 },
    }),
  },
  {
    id: 'champion-leaves',
    when: (c) => c.stats.mrr >= 2,
    make: (c) => ({
      headline: 'Your Champion at Your Biggest Account Quits',
      body: `The person who bought your product just left for another company. Her replacement "is reviewing all vendors." Roughly ${money(c.stats.mrr * 0.15)} of your ${money(c.stats.mrr)} MRR is now at risk — and some of it walks.`,
      resourceDelta: { mrr: -Math.round(c.stats.mrr * 0.15 * 10) / 10, morale: -4 },
    }),
  },
  {
    id: 'poaching',
    when: (c) => c.stats.morale < 75,
    make: () => ({
      headline: 'Recruiter Season',
      body: 'An AI lab is offering $400K packages to anyone who can spell "inference." Two people on your team get LinkedIn messages the same morning. Nobody leaves. Everybody thinks about it.',
      resourceDelta: { morale: -7 },
    }),
  },
  {
    id: 'enterprise-pilot',
    when: (c) => c.stats.product >= 55,
    make: () => ({
      headline: 'An Enterprise Logo Wants a Paid Pilot',
      body: 'A Fortune 500 innovation team found you on a forum and wants a 90-day paid pilot. The procurement form is 41 pages long. The logo will look incredible on your deck.',
      resourceDelta: { mrr: 1.2, brand: 4 },
    }),
  },
  {
    id: 'acquired-friend',
    when: () => true,
    make: () => ({
      headline: 'A Friend\'s Startup Gets Acquired',
      body: 'Founders from your accelerator batch sell for a rumored nine figures. The group chat explodes. Your team remembers why they signed up for this.',
      resourceDelta: { morale: 8, brand: 2 },
    }),
  },
  {
    id: 'platform',
    when: (c) => c.stats.users > 300,
    make: () => ({
      headline: 'A Platform Changes Its API Terms',
      body: 'The platform you depend on for login and data sync changes its API terms with 30 days\' notice. You spend a week rewriting integrations instead of shipping.',
      resourceDelta: { product: -5, users: -90 },
    }),
  },
  {
    id: 'tax',
    when: (c) => c.month >= 3,
    make: () => ({
      headline: 'The Payroll Tax Surprise',
      body: 'Your accountant emails with the subject line "small thing." It is not a small thing. You owe $6K in back payroll taxes from a filing error in your first quarter.',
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

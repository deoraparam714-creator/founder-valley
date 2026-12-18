import type { Life } from '../game/life'
import type { DecisionLogEntry, EndReason, Founder, FundingTerms, Stats, VCAnswer } from '../game/types'
import { burnMultiple } from '../game/sim'
import { ORIGINS } from '../game/origins'

/** Everything an AI surface is allowed to know about the run. */
export interface GameContext {
  seed: number
  founder: Founder
  stats: Stats
  startStats: Stats
  month: number
  log: DecisionLogEntry[]
  cumNetBurn: number
  vcHistory: { month: number; outcome: string; reaction: string }[]
  pitchMod: number
  endReason: EndReason | null
  terms: FundingTerms | null
  vcAnswers: VCAnswer[]
  usedEvents: string[]
  /** the founder's own life (Life mode) */
  life?: Life
  chapter?: 1 | 2
}

/** MRR as it stood `n` months ago, reconstructed from the decision log. */
export function mrrMonthsAgo(ctx: GameContext, n: number): number {
  const target = ctx.month - n
  if (target <= 1) return ctx.startStats.mrr
  // The first decision taken at or after the target month still holds the "before" snapshot.
  const e = ctx.log.find((x) => x.month >= target)
  return e ? e.before.mrr : ctx.stats.mrr
}

export function runBurnMultiple(ctx: GameContext) {
  return burnMultiple(ctx.cumNetBurn, ctx.startStats.mrr, ctx.stats.mrr)
}

/** Compact, model-friendly snapshot for prompts. */
export function promptSnapshot(ctx: GameContext) {
  const s = ctx.stats
  return {
    founder: { name: ctx.founder.name, origin: ORIGINS[ctx.founder.origin]?.name ?? 'Founder', startupIdea: ctx.founder.idea || undefined },
    month: ctx.month,
    resources: {
      runwayMonths: Number.isFinite(s.runway) ? s.runway : 'default alive (MRR covers burn)',
      cashK: s.cash,
      monthlyBurnK: s.burn,
      users: s.users,
      mrrK: s.mrr,
      mrrTwoMonthsAgoK: mrrMonthsAgo(ctx, 2),
      product0to100: s.product,
      brand0to100: s.brand,
      morale0to100: s.morale,
      impliedValuationM: s.valuation,
      founderEquityPct: s.equity,
      lastPricedPostMoneyM: s.lastPricedPost,
      startingValuationM: ctx.startStats.valuation,
      cumulativeNetBurnK: Math.round(ctx.cumNetBurn),
      burnMultiple: runBurnMultiple(ctx),
    },
    decisions: ctx.log.map((e) => ({
      month: e.month,
      where: e.venue,
      situation: e.cardTitle,
      choice: e.optionLabel,
      tags: e.tags,
      mrrBeforeK: e.before.mrr,
      burnBeforeK: e.before.burn,
      usersBefore: e.before.users,
    })),
    vcMeetings: ctx.vcHistory,
    founderLife: ctx.life
      ? {
          social: Math.round(ctx.life.social),
          functional: Math.round(ctx.life.functional),
          emotional: Math.round(ctx.life.emotional),
          lifestyleTier: ctx.life.tier,
          cigarettesAsEveningActivity: ctx.life.smokes,
          eveningsSpent: ctx.life.evenings,
          daysLived: ctx.life.day,
        }
      : undefined,
  }
}

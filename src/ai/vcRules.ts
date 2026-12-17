/**
 * House rules for the VC partner. Both providers go through these so the game
 * stays fair: the model can write the words, but the money follows the numbers.
 */
import { termsFor } from '../game/sim'
import type { FundingTerms, VCAnswer, VCInterrogation } from '../game/types'
import { mrrMonthsAgo, type GameContext } from './context'

export interface Readiness {
  base: number
  notes: string[]
  growth: number | null
  downRound: boolean
}

export function readiness(ctx: GameContext): Readiness {
  const s = ctx.stats
  const notes: string[] = []
  let base = 0
  if (s.mrr >= 8) base += 3
  else if (s.mrr >= 4) base += 2
  else if (s.mrr >= 1.5) base += 1
  if (s.product >= 70) base += 1
  if (s.users >= 1500 && s.mrr >= 1.5) base += 1
  const prev = mrrMonthsAgo(ctx, 2)
  const growth = prev > 0.4 ? (s.mrr - prev) / prev : null
  if (growth !== null && growth > 0.2 && s.mrr >= 1) {
    base += 1
    notes.push('growing')
  }
  if (!Number.isFinite(s.runway)) {
    base += 1
    notes.push('default-alive')
  }
  if (s.mrr < 0.5 && s.burn >= 20) {
    base -= 1
    notes.push('burn-no-revenue')
  }
  if (s.runway < 2) {
    base -= 1
    notes.push('desperate')
  }
  if (s.equity < 75) {
    base -= 1
    notes.push('cap-table')
  }
  if (s.morale < 30) {
    base -= 1
    notes.push('team-fragile')
  }
  const downRound = s.lastPricedPost !== null && s.valuation < s.lastPricedPost
  if (downRound) {
    base -= 2
    notes.push('down-round')
  }
  return { base, notes, growth, downRound }
}

const HYPE = /(billion|unicorn|disrupt|no competition|guarantee|trillion|10x|next uber|next facebook|can't fail|cannot fail)/i
const SUBSTANCE = /(customer|user|retention|churn|cohort|paying|revenue|mrr|arr|pilot|interview|burn|runway|margin|convert|conversion|pricing|price|contract|weekly|activation)/i

/** Heuristic score for a free-text answer: −1 … 2. */
export function scoreFreeText(text: string): number {
  const t = text.trim()
  let sc = 0
  if (/\d/.test(t)) sc += 1
  if (SUBSTANCE.test(t)) sc += 1
  if (t.length > 70) sc += 1
  if (HYPE.test(t)) sc -= 2
  if (t.length < 20) sc -= 1
  if (/(honest|you're right|youre right|fair point|i don't know|we don't|we haven't|mistake)/i.test(t)) sc += 1
  return Math.max(-1, Math.min(2, sc - 1))
}

export function scoreTone(tone: VCAnswer['tone'], r: Readiness): number {
  if (tone === 'data') return 2
  if (tone === 'vision') return r.base >= 3 ? 1 : 0
  if (tone === 'deflect') return -1
  return 0
}

export function microReaction(score: number, i: number): string {
  const lines: Record<number, string[]> = {
    2: ['He writes something down and underlines it twice.', 'A small nod. "Good. That\'s the real answer."', 'He stops typing and looks up from his laptop. That was the right answer.'],
    1: ['"Achha. Okay." He tilts his head. "Go on."', 'He types a note. You can\'t tell if it is good.', 'A half-smile over his filter coffee. "Fair."'],
    0: ['Silence. He waits to see if you have more.', 'He glances out of the glass wall at the MG Road traffic.', '"Hmm." He doesn\'t write anything.'],
    [-1]: ['He puts the pen down.', '"That\'s what everyone says." He is not smiling.', 'He leans back. The air conditioning suddenly feels very cold.'],
  }
  const set = lines[Math.max(-1, Math.min(2, score))]
  return set[i % set.length]
}

export function answerTotal(answers: VCAnswer[]) {
  return answers.reduce((a, b) => a + b.score, 0)
}

export function houseVerdict(ctx: GameContext, answers: VCAnswer[]) {
  const r = readiness(ctx)
  const ans = answerTotal(answers)
  const total = r.base + ans + ctx.pitchMod
  let outcome: VCInterrogation['outcome'] =
    (total >= 7 && r.base >= 3) || (r.base >= 5 && ans >= 2) ? 'fund' : total >= 3 ? 'maybe' : 'pass'
  let valuationDelta = (ans - 3) * 0.12 + ctx.pitchMod * 0.1 - (r.notes.includes('desperate') ? 0.3 : 0)
  valuationDelta = Math.round(Math.max(-0.6, Math.min(0.8, valuationDelta)) * 100) / 100
  return { r, ans, total, outcome, valuationDelta }
}

export interface FinalVerdict extends VCInterrogation {
  terms: FundingTerms | null
  downgradeReason: 'below-start' | 'down-round' | null
}

/** Enforce the hard rules regardless of provider: a fund must beat start valuation and any prior priced round. */
export function finalizeVerdict(ctx: GameContext, v: VCInterrogation): FinalVerdict {
  const valuationDelta = Math.max(-1, Math.min(1, Number(v.valuationDelta) || 0))
  const out: FinalVerdict = { ...v, valuationDelta, terms: null, downgradeReason: null }
  if (v.outcome !== 'fund') return out
  const pre = ctx.stats.valuation + valuationDelta
  const terms = termsFor(pre)
  if (ctx.stats.lastPricedPost !== null && terms.preMoney < ctx.stats.lastPricedPost) {
    out.outcome = 'maybe'
    out.downgradeReason = 'down-round'
    return out
  }
  if (terms.preMoney <= ctx.startStats.valuation) {
    out.outcome = 'maybe'
    out.downgradeReason = 'below-start'
    return out
  }
  out.terms = terms
  return out
}

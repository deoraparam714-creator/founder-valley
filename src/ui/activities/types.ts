import type { CardOption, DecisionCard, DecisionLogEntry, Resources, Stats } from '../../game/types'
import type { GlyphName } from './glyphs'

/** A number the player can inspect on the dashboard (all read from the live store). */
export type Metric = 'cash' | 'mrr' | 'users' | 'runway' | 'burn' | 'morale' | 'product' | 'brand' | 'equity' | 'valuation'

/**
 * One activity per decision card. Every variant maps its outcome to exactly one of the card's option ids.
 * Copy in a config must be neutral mechanic copy (or numbers): cards can be rewritten for the player's own
 * startup, and only ids, effects and numbers survive a rewrite.
 */
export type ActivityConfig =
  /** drag a handle along ordered stops; a live chart reacts */
  | {
      kind: 'tuner'
      skin: 'demand' | 'calendar'
      /** in order along the track; `at` drives the chart (₹ for demand, time slots for calendar), `tick` labels the stop */
      stops: { id: string; at: number; tick: string }[]
      legend?: [string, string]
      prompt?: string
    }
  /** drop coins into jars; the fullest jar wins (or `split` when no jar has `focus` of them) */
  | { kind: 'allocate'; jars: string[]; coins: number; unit: 'rupee' | 'time'; split?: { id: string; focus: number }; prompt?: string }
  /** swipe the options left (pass) or right (keep); pick among your keeps */
  | { kind: 'swipe'; skin: 'candidate' | 'slide' | 'card'; prompt?: string }
  /** tap your real numbers for clues, compare where each path takes them, then commit */
  | { kind: 'investigate'; lens: 'dashboard' | 'history'; clues: Metric[]; chart: Metric[]; need?: number; prompt?: string }
  /** an offer meter: from their ask (first stop) to walking away (last stop) */
  | { kind: 'negotiate'; stops: string[]; walk?: string; prompt?: string }
  /** drag into priority order; the top one decides */
  | { kind: 'rank'; prompt?: string }
  /** a phone thread: pick a reply, watch it type, send it */
  | { kind: 'chat'; prompt?: string }
  /** hold while a risk meter fills; where you let go decides (stops from least to most push) */
  | { kind: 'hold'; stops: string[]; prompt?: string }
  /** open doors / flip cards to peek at consequences, then go with one */
  | { kind: 'flip'; skin: 'doors' | 'cards'; prompt?: string }
  /** sort a stack of neutral work items into bins (the options); the habit decides */
  | { kind: 'triage'; items: number; bins?: string[]; prompt?: string }

export type ActivityKind = ActivityConfig['kind']

export type CardActivity = ActivityConfig & {
  /** icon overrides by option id (when two options share a concept tag) */
  glyphs?: Record<string, GlyphName>
}

/** Everything a mechanic needs about the card and the player's state. */
export interface ActivityEnv {
  card: DecisionCard
  stats: Stats
  startStats: Stats
  log: DecisionLogEntry[]
  month: number
  accent: string
  reduced: boolean
  touch: boolean
  opt: (id: string) => CardOption
  /** visible stat changes if this option is chosen (from the state when the card opened) */
  delta: (id: string) => Partial<Resources>
  glyph: (id: string) => GlyphName
  /** 1-based position of the option on the card (the keyboard shortcut) */
  num: (id: string) => number
}

export interface MechanicProps<K extends ActivityKind> {
  env: ActivityEnv
  config: Extract<ActivityConfig, { kind: K }>
  /** commit to an option: plays the seal (unless `seal: false`), then calls the store */
  commit: (id: string, opts?: { seal?: boolean }) => void
  /** true while the seal plays (inputs are frozen) */
  busy: boolean
  /** report the option the activity currently points at (for tests and the plain list) */
  onLean: (id: string | null) => void
}

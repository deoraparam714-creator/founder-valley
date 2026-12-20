/**
 * Which hands-on activity each decision card becomes, and how its outcome maps to the card's option ids.
 *
 * Rules (cards can be rewritten by live AI for the player's own startup; only ids, effects and numbers survive):
 *  - every option id of the card must be reachable, and nothing else may be referenced;
 *  - copy here is neutral mechanic copy or numbers (₹ / % / counts), never story text;
 *  - a card without a (valid) entry falls back to FALLBACK.
 */
import type { DecisionCard } from '../../game/types'
import type { ActivityConfig, ActivityKind, CardActivity } from './types'

export const CARD_ACTIVITIES: Record<string, CardActivity> = {
  // ─────────────── Kaapi Katte
  'angel-window': {
    kind: 'negotiate',
    stops: ['take', 'safe', 'bootstrap'],
    walk: 'bootstrap',
    prompt: 'The offer is on the table. Counter it, or shake on it.',
  },
  'equity-friend': { kind: 'chat', prompt: 'Pick your reply. Watch it type. Send it.' },
  'hn-moment': {
    kind: 'allocate',
    jars: ['ads', 'interviews', 'paywall'],
    coins: 8,
    unit: 'rupee',
    prompt: 'Drop your coins where the effort goes. The fullest jar wins.',
  },
  'cafe-chain': {
    kind: 'negotiate',
    stops: ['sign', 'price-up', 'pilot', 'decline'],
    walk: 'decline',
    prompt: 'Their terms are on the table. Counter, or shake on it.',
  },
  pricing: {
    kind: 'tuner',
    skin: 'demand',
    stops: [
      { id: 'freemium', at: 0, tick: 'Free' },
      { id: 'annual', at: 99, tick: '₹99' },
      { id: 'raise', at: 299, tick: '₹299' },
    ],
    prompt: 'Drag the price. Watch who stays and what they pay.',
  },

  // ─────────────── Jugaad Labs
  'onboarding-churn': {
    kind: 'allocate',
    jars: ['fix', 'feature'],
    coins: 8,
    unit: 'time',
    split: { id: 'both', focus: 6 },
    prompt: 'Spend the team’s month, one block at a time.',
  },
  'senior-hire': { kind: 'swipe', skin: 'candidate', glyphs: { juniors: 'people' }, prompt: 'One card per option. Keep the ones you would really do.' },
  'pivot-signal': {
    kind: 'investigate',
    lens: 'dashboard',
    clues: ['users', 'mrr', 'runway', 'morale'],
    chart: ['mrr', 'users', 'cash'],
    prompt: 'Tap your numbers for clues. Then see where each path takes them.',
  },
  'cofounder-burnout': {
    kind: 'hold',
    stops: ['break', 'reset', 'push'],
    glyphs: { reset: 'scissors' },
    prompt: 'How hard do you push? Hold, and let go when it feels right.',
  },
  'competitor-raise': { kind: 'rank', prompt: 'Which matters most this month? Drag to rank. The top one is your move.' },

  // ─────────────── Kaveri Ridge Capital
  'vc-intro': { kind: 'flip', skin: 'doors', prompt: 'Three doors. Open each to peek, then walk through one.' },
  'vc-deck': { kind: 'swipe', skin: 'slide', prompt: 'Flick through the slides. Keep the one that goes in.' },

  // ─────────────── Chapter 2
  'parents-visit': {
    kind: 'tuner',
    skin: 'calendar',
    stops: [
      { id: 'hotel', at: 0, tick: 'None' },
      { id: 'office-evening', at: 1, tick: '1 evening' },
      { id: 'week-off', at: 14, tick: 'All week' },
    ],
    legend: ['With family', 'Work'],
    glyphs: { 'office-evening': 'briefcase' },
    prompt: 'Block out your week. Drag to give them time.',
  },
  bottleneck: { kind: 'triage', items: 7, glyphs: { rules: 'doc' }, prompt: 'Everything is waiting on you. Sort each one; your habit decides.' },
  'first-board': {
    kind: 'investigate',
    lens: 'history',
    clues: ['mrr', 'burn', 'runway', 'users'],
    chart: ['mrr', 'cash', 'users'],
    prompt: 'Study your real numbers first. Then choose how you face the board.',
  },
}

/** Works for any card. */
export const FALLBACK: CardActivity = { kind: 'flip', skin: 'cards' }

export const KIND_META: Record<ActivityKind, { title: string; glyph: string; prompt: string }> = {
  tuner: { title: 'TUNE IT', glyph: 'chart', prompt: 'Drag to set it.' },
  allocate: { title: 'SPLIT THE POT', glyph: 'coin', prompt: 'Drop the coins where they matter most.' },
  swipe: { title: 'SWIPE', glyph: 'check', prompt: 'One card per option. Keep the ones you would really do.' },
  investigate: { title: 'INVESTIGATE', glyph: 'search', prompt: 'Tap your numbers for clues, then pick a path.' },
  negotiate: { title: 'NEGOTIATE', glyph: 'handshake', prompt: 'Counter, ease off, or shake on it.' },
  rank: { title: 'RANK IT', glyph: 'list', prompt: 'Which matters most this month? Drag to rank.' },
  chat: { title: 'REPLY', glyph: 'send', prompt: 'Pick your reply, then send it.' },
  hold: { title: 'HOLD YOUR NERVE', glyph: 'flame', prompt: 'Hold to push harder. Let go when it feels right.' },
  flip: { title: 'PEEK, THEN PICK', glyph: 'door', prompt: 'Turn each one over, then commit.' },
  triage: { title: 'TRIAGE', glyph: 'mail', prompt: 'Sort what is waiting on you. Your habit decides.' },
}

const same = (a: string[], b: string[]) => a.length === b.length && new Set(a).size === a.length && a.every((x) => b.includes(x))

/** Every option reachable, nothing unknown referenced. */
export function validFor(c: ActivityConfig, card: DecisionCard): boolean {
  const ids = card.options.map((o) => o.id)
  if (ids.length < 2) return false
  switch (c.kind) {
    case 'tuner':
      return same(c.stops.map((s) => s.id), ids)
    case 'allocate': {
      if (c.jars.length < 2 || c.jars.length > 4 || c.coins < 3) return false
      return same(c.split ? [...c.jars, c.split.id] : c.jars, ids)
    }
    case 'negotiate':
      return same(c.stops, ids) && (!c.walk || c.walk === c.stops[c.stops.length - 1])
    case 'hold':
      return same(c.stops, ids)
    case 'triage':
      return (c.bins ? same(c.bins, ids) : true) && ids.length <= 4 && c.items >= 3
    case 'flip':
    case 'swipe':
    case 'rank':
    case 'chat':
      return ids.length <= 4
    case 'investigate':
      return ids.length <= 4 && c.clues.length > 0 && c.chart.length > 0
  }
}

/** The activity for a card: its own config when valid, else the generic one. */
export function activityFor(card: DecisionCard): CardActivity {
  const c = CARD_ACTIVITIES[card.id]
  if (c && validFor(c, card)) return c
  return FALLBACK
}

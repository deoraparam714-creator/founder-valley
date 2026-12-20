/**
 * Small line icons for activity tiles. Chosen from an option's concept tags (which never change when a card
 * is rewritten for the player's own startup), so every tile gets a picture without any story words.
 */
import type { CardOption } from '../../game/types'

const P: Record<string, string> = {
  handshake: 'M2 11l4-4 4 2 3-2 4 1 5 3M6 7l-1 7 5 5 2-1 2 1 2-2 2 0 2-3-5-4M10 19l-3-3M13 18l-3-3M16 16l-3-3',
  doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 11h6M9 14h6M9 17h4',
  shop: 'M3 9l2-5h14l2 5M3 9h18M3 9c0 2 4 2 4 0 0 2 5 2 5 0 0 2 5 2 5 0 0 2 4 2 4 0M5 11v9h14v-9M10 20v-5h4v5',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M8 14h2M12 14h2M8 17h2',
  rupee: 'M7 4h10M7 8h10M7 4c7 0 7 8 0 8h-0l8 8',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  'person-plus': 'M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 4-6 8-6 2 0 4 .5 5 1.5M19 14v6M16 17h6',
  people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.8c2.2.6 4 2.2 4 5.2',
  megaphone: 'M3 10v4h3l7 4V6L6 10zM16 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11M6 14l1 6h3l-1-5',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z',
  tag: 'M3 12V4h8l10 10-8 8zM7.5 8.5h.01',
  wrench: 'M14 6a4 4 0 0 0 5 5l-9 9-3-3 9-9a4 4 0 0 0-2-2zM6 17l-1 1',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  stop: 'M8 3h8l5 5v8l-5 5H8l-5-5V8zM8 12h8',
  gift: 'M4 10h16v4H4zM6 14v7h12v-7M12 10v11M12 10c-2-4-6-5-6-2 0 2 6 2 6 2zM12 10c2-4 6-5 6-2 0 2-6 2-6 2z',
  bucket: 'M4 7h16l-2 13H6zM4 7c0-2 16-2 16 0M9 11v5M15 11v5',
  drop: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM9 15a3 3 0 0 0 3 3',
  flame: 'M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-5 5-5 8-1-1-2-2-2-4-2 2-2 5-2 8 0 4 3 7 7 7zM12 22c-2 0-3-1.5-3-3.5S11 15 12 13c1 2 3 3.5 3 5.5S14 22 12 22z',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c1 1 1 2 1 3h6c0-1 0-2 1-3A6 6 0 0 0 12 3z',
  pivot: 'M4 18h7a5 5 0 0 0 5-5V5M12 9l4-4 4 4',
  split: 'M12 21v-8M12 13L5 5M12 13l7-8M5 5v4M5 5h4M19 5v4M19 5h-4',
  'eye-off': 'M3 3l18 18M10.5 6.2A10 10 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3 3.5M6.5 7.5A17 17 0 0 0 2 12s4 6 10 6a9.6 9.6 0 0 0 4-.9M9.9 9.9a3 3 0 0 0 4.2 4.2',
  leaf: 'M5 19C5 9 11 4 20 4c0 9-5 15-15 15zM5 19l8-8',
  scissors: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.2 7.8L20 19M8.2 16.2L20 5',
  door: 'M5 21V3h11v18M3 21h16M13 12h.01M16 5l3 1v15',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  hockey: 'M3 20h18M4 17c5 0 8-1 11-4s4-7 5-10M16 3h4v4',
  bars: 'M4 20h16M6 20v-6M10 20V9M14 20v-8M18 20V6',
  quote: 'M7 7h4v5c0 3-1.5 5-4 6M15 7h4v5c0 3-1.5 5-4 6',
  home: 'M3 11l9-7 9 7M5 9.5V20h14V9.5M10 20v-6h4v6',
  briefcase: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18M11 13v2h2v-2',
  bed: 'M3 19V7M3 14h18v5M21 14v-2a3 3 0 0 0-3-3h-7v5M7 12a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  spin: 'M4 12a8 8 0 0 1 14-5.3M20 4v4h-4M20 12a8 8 0 0 1-14 5.3M4 20v-4h4',
  rocket: 'M5 15c-1 1-2 4-2 6 2 0 5-1 6-2M9 15l-3-3c2-5 6-9 14-9 0 8-4 12-9 14zM15 9h.01M12 15l-1 4 3-1M9 12l-4 1 1-3',
  spark: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
  // evenings
  pot: 'M4 10h16M5 10v6a4 4 0 0 0 4 4h6a4 4 0 0 0 4-4v-6M2 10h2M20 10h2M9 6c0-1 1-1 1-2M14 6c0-1 1-1 1-2',
  shoe: 'M3 17h17a1 1 0 0 0 1-1c0-2-3-3-6-3.5L12 9 9 11 7 7H3zM3 17v2h18v-2',
  dumbbell: 'M3 10v4M6 8v8M18 8v8M21 10v4M6 12h12',
  laptop: 'M5 6h14v9H5zM3 18h18l-1.5-3h-15z',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21a2 2 0 0 1 2-2h13M8 7h7',
  pen: 'M16 3l5 5L9 20l-6 1 1-6zM14 5l5 5',
  tv: 'M3 6h18v12H3zM8 21h8M9 3l3 3 3-3',
  cup: 'M4 8h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 9h2a2 2 0 0 1 0 4h-2M8 3v2M12 3v2',
  smoke: 'M3 16h14v3H3zM19 16v3M21 16v3M16 12c0-2 2-2 2-4s-2-2-2-4M20 12c0-2 1-2 1-4',
  moon: 'M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z',
  music: 'M9 18V6l11-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  building: 'M4 21V8l8-5 8 5v13M9 21v-5h6v5M8 11h2M14 11h2',
  scroll: 'M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM10 7h4M10 11h4M10 15h2',
  bug: 'M9 7a3 3 0 0 1 6 0M7 10h10v5a5 5 0 0 1-10 0zM12 10v10M3 13h4M17 13h4M4 8l3 2M20 8l-3 2M4 19l3-2M20 19l-3-2',
  chart: 'M4 4v16h16M8 15l3-4 3 2 5-6',
  cart: 'M3 4h2l2 11h11l2-8H6M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM17 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  check: 'M4 12l5 5L20 6',
  cross: 'M6 6l12 12M18 6L6 18',
  undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  send: 'M3 11l18-8-8 18-2-8z',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  lock: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v10M9 9.5c0-1 1.3-2 3-2s3 .8 3 2-1.3 1.7-3 2.3-3 1-3 2.2 1.3 2 3 2 3-.9 3-2',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  bowl: 'M3 11h18a9 9 0 0 1-18 0zM8 7c0-1.5 1-1.5 1-3M12 7c0-1.5 1-1.5 1-3M16 7c0-1.5 1-1.5 1-3',
  party: 'M4 20l4-12 8 8zM8 8l8 8M14 4l1 2M19 5l-2 1M20 10l-2-.5M12 7c1-2 3-2 4-1',
}

export type GlyphName = keyof typeof P

export function Glyph({ name, className = 'h-5 w-5', strokeWidth = 1.8 }: { name: GlyphName | string; className?: string; strokeWidth?: number }) {
  const d = P[name] ?? P.spark
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  )
}

/** Most specific concept first. */
const TAG_GLYPH: [string, GlyphName][] = [
  ['hire', 'person-plus'],
  ['vesting', 'calendar'],
  ['no-vesting', 'handshake'],
  ['contractor', 'rupee'],
  ['solo', 'person'],
  ['priced-angel', 'handshake'],
  ['safe', 'doc'],
  ['bootstrap', 'shop'],
  ['freemium', 'gift'],
  ['pricing', 'tag'],
  ['cash-not-revenue', 'calendar'],
  ['customer-dev', 'phone'],
  ['services-trap', 'wrench'],
  ['focus-no-revenue', 'stop'],
  ['retention-first', 'bucket'],
  ['leaky-bucket', 'drop'],
  ['burnout', 'flame'],
  ['founder-burnout', 'flame'],
  ['capital-efficient', 'bulb'],
  ['pivot', 'pivot'],
  ['split-focus', 'split'],
  ['ignored-signal', 'eye-off'],
  ['sustainable-pace', 'leaf'],
  ['wedge', 'target'],
  ['cold-pitch', 'door'],
  ['warm-intro', 'handshake'],
  ['investor-update', 'mail'],
  ['hype-deck', 'hockey'],
  ['honest-metrics', 'bars'],
  ['story-first', 'quote'],
  ['family', 'home'],
  ['absent', 'bed'],
  ['delegation', 'people'],
  ['spin', 'spin'],
  ['customer-first', 'phone'],
  ['vanity', 'megaphone'],
  ['premature-scaling', 'rocket'],
  ['focus', 'target'],
  ['revenue', 'rupee'],
]

export function glyphForOption(o: CardOption, override?: string): GlyphName {
  if (override && override in P) return override as GlyphName
  const tags = o.tags ?? []
  for (const [t, g] of TAG_GLYPH) if (tags.includes(t)) return g
  return 'spark'
}

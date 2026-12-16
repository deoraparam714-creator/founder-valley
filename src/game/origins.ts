import type { Ledger, OriginId, Resources } from './types'

export interface OriginDef {
  id: OriginId
  name: string
  tagline: string
  blurb: string
  perks: string[]
  risks: string[]
  color: string
  accent: string
  start: Omit<Resources, 'runway' | 'valuation'> & Pick<Ledger, 'burn'>
}

export const ORIGINS: Record<OriginId, OriginDef> = {
  student: {
    id: 'student',
    name: 'College Student',
    tagline: 'Ramen budget. Infinite optimism.',
    blurb:
      'You run on dining-hall coffee and a campus group chat with 4,000 people in it. Rent is cheap, your friends are your first users, and nobody takes you seriously yet.',
    perks: ['Longest runway', 'Campus network: 120 users on day one', 'High brand & morale'],
    risks: ['Low cash', 'Thin product', 'VCs ask if you will drop out'],
    color: '#ff7a59',
    accent: '#ffd166',
    start: { cash: 70, burn: 8, users: 120, mrr: 0, product: 20, brand: 38, morale: 82 },
  },
  techy: {
    id: 'techy',
    name: 'Techy',
    tagline: 'Shipped at scale. Never sold a thing.',
    blurb:
      'Six years at a big-tech infra team, a vested RSU cushion, and a prototype that already works. You can build anything. The question is whether anyone will buy it.',
    perks: ['Strong product from day one', 'More starting cash', 'Easier to build'],
    risks: ['Shorter runway — Bay Area burn', 'Low brand', 'Harder to sell'],
    color: '#3cc6b8',
    accent: '#9ad8ff',
    start: { cash: 160, burn: 24, users: 15, mrr: 0, product: 52, brand: 12, morale: 66 },
  },
}

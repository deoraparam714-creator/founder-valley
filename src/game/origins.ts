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
    name: 'Engineering Student',
    tagline: 'Mess-food budget. Infinite optimism.',
    blurb:
      'Third-year B.Tech, a hostel room, and two batchmates building with you. Your campus WhatsApp groups reach 4,000 students. You have ₹7 L from a hackathon prize, savings and a little family help. Placement season is coming, and your parents keep asking about a safe job.',
    perks: ['Longest runway, burn of just ₹80K a month', 'Campus network gives 120 users on day one', 'High brand and morale'],
    risks: ['Only ₹7 L in the bank', 'Thin product', 'Placement offers, parents, and VCs asking if you will drop out'],
    color: '#ff7a59',
    accent: '#ffd166',
    start: { cash: 70, burn: 8, users: 120, mrr: 0, product: 20, brand: 38, morale: 82 },
  },
  techy: {
    id: 'techy',
    name: 'Ex-Big Tech Engineer',
    tagline: 'Shipped at scale. Never sold a thing.',
    blurb:
      'You quit an SDE-2 job at a big product company in Whitefield. Savings and sold ESOPs give you ₹16 L, and two ex-colleagues joined on discounted salaries. Your prototype already works. You can build anything. The question is whether anyone will pay for it.',
    perks: ['Strong product from day one', 'More starting cash, ₹16 L', 'Easier to build'],
    risks: ['Shorter runway, ₹2.4 L a month burn on Bengaluru rent and salaries', 'Low brand', 'Has never sold anything'],
    color: '#3cc6b8',
    accent: '#9ad8ff',
    start: { cash: 160, burn: 24, users: 15, mrr: 0, product: 52, brand: 12, morale: 66 },
  },
}

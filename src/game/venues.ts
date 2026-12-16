import type { VenueId } from './types'

export interface VenueDef {
  id: VenueId
  name: string
  kind: string
  tagline: string
  enterLine: string
  color: string
  accent: string
}

export const VENUES: Record<VenueId, VenueDef> = {
  coffee: {
    id: 'coffee',
    name: 'Runway Roasters',
    kind: 'Coffee Shop',
    tagline: 'Third-wave coffee. First-round money.',
    enterLine: 'The espresso machine hisses. Half the room is pitching the other half.',
    color: '#ff8a5b',
    accent: '#ffd8b5',
  },
  cowork: {
    id: 'cowork',
    name: 'The Garage',
    kind: 'Co-working Space',
    tagline: 'Hot desks. Cold brew. Big dreams.',
    enterLine: 'Whiteboards everywhere. Someone is on a call in the phone booth, whispering about churn.',
    color: '#4fd1c5',
    accent: '#c6fff8',
  },
  vc: {
    id: 'vc',
    name: 'Sandhill & Partners',
    kind: 'Venture Capital',
    tagline: 'Seed & Series A. By appointment.',
    enterLine: 'Marble floors. A receptionist who has seen a thousand founders. The elevator smells like ambition.',
    color: '#ffd166',
    accent: '#fff1c1',
  },
}

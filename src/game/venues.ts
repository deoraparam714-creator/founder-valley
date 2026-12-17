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
    name: 'Kaapi Katte',
    kind: 'Filter-coffee café',
    tagline: 'Strong decoction. First cheques.',
    enterLine: 'Steel tumblers clink. Half the room is pitching the other half, and the dosas are going cold.',
    color: '#ff8a5b',
    accent: '#ffd8b5',
  },
  cowork: {
    id: 'cowork',
    name: 'Jugaad Labs',
    kind: 'Co-working',
    tagline: 'Hot desks. Power backup. Big dreams.',
    enterLine: 'Whiteboards everywhere. The inverter hums through another power cut. Someone on the terrace is whispering about churn.',
    color: '#4fd1c5',
    accent: '#c6fff8',
  },
  vc: {
    id: 'vc',
    name: 'Kaveri Ridge Capital',
    kind: 'Seed fund',
    tagline: 'Seed and Series A. By appointment.',
    enterLine: 'Ninth floor of a glass tower off MG Road. A receptionist who has seen a thousand founders. Even the lift smells of ambition.',
    color: '#ffd166',
    accent: '#fff1c1',
  },
}

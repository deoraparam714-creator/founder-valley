/** Small stroke icons for the place panel (24×24, currentColor). */
import type { PlaceKind } from '../../game/places'

type Shape = string | { c: [number, number, number] } | { r: [number, number, number, number, number] }

function Svg({ shapes, className = 'h-5 w-5', strokeWidth = 1.9 }: { shapes: Shape[]; className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {shapes.map((s, i) =>
        typeof s === 'string' ? (
          <path key={i} d={s} />
        ) : 'c' in s ? (
          <circle key={i} cx={s.c[0]} cy={s.c[1]} r={s.c[2]} />
        ) : (
          <rect key={i} x={s.r[0]} y={s.r[1]} width={s.r[2]} height={s.r[3]} rx={s.r[4]} />
        ),
      )}
    </svg>
  )
}

const I = {
  close: ['M18 6 6 18', 'M6 6l12 12'],
  send: ['M12 19V5', 'M5 12l7-7 7 7'],
  sparkle: ['M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z', 'M19 15.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z'],
  users: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', { c: [9, 7, 4] }, 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  mute: ['M11 5 6 9H2v6h4l5 4V5z', 'M22 9l-6 6', 'M16 9l6 6'],
  speaker: ['M11 5 6 9H2v6h4l5 4V5z', 'M15.5 8.5a5 5 0 0 1 0 7', 'M18.5 5.5a9 9 0 0 1 0 13'],
  store: ['M2 10l2-6h16l2 6z', 'M4 10v10h16V10', 'M10 20v-5h4v5'],
  chevron: ['M6 9l6 6 6-6'],
  chat: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
  leave: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
  check: ['M20 6 9 17l-5-5'],
  info: [{ c: [12, 12, 10] }, 'M12 16v-4', 'M12 8h.01'],
  cup: ['M17 8h1a4 4 0 1 1 0 8h-1', 'M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z', 'M6 2v2', 'M10 2v2', 'M14 2v2'],
  glass: ['M6 3h12l-1.6 17.1a1 1 0 0 1-1 .9H8.6a1 1 0 0 1-1-.9z', 'M6.6 9h10.8'],
  plate: ['M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2', 'M7 2v20', 'M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7'],
  cake: ['M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8', 'M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1', 'M2 21h20', 'M7 8v3', 'M12 8v3', 'M17 8v3'],
  scissors: [{ c: [6, 6, 3] }, { c: [6, 18, 3] }, 'M20 4 8.12 15.88', 'M14.47 14.48 20 20', 'M8.12 8.12 12 12'],
  train: [{ r: [4, 3, 16, 15, 3] }, 'M4 11h16', 'M8 18l-2 3', 'M16 18l2 3', 'M8.5 14.5h.01', 'M15.5 14.5h.01'],
  bus: [{ r: [4, 3, 16, 15, 2] }, 'M4 11h16', 'M12 3v8', 'M7 18v2', 'M17 18v2', 'M8 14.5h.01', 'M16 14.5h.01'],
  book: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z', 'M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5'],
  leaf: ['M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z', 'M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12'],
  waves: ['M2 7c2-2 4-2 6 0s4 2 6 0 4-2 6 0', 'M2 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0', 'M2 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0'],
  dumbbell: ['M6.5 6.5l11 11', 'M21 21l-1-1', 'M3 3l1 1', 'M18 22l4-4', 'M2 6l4-4', 'M3 10l7-7', 'M14 21l7-7'],
  heart: ['M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z'],
  pulse: ['M22 12h-4l-3 9L9 3l-3 9H2'],
  bag: ['M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z', 'M3 6h18', 'M16 10a4 4 0 0 1-8 0'],
  ticket: ['M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z', 'M13 5v2', 'M13 17v2', 'M13 11v2'],
  laptop: ['M20 16V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9m16 0H4m16 0 1.28 2.55a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45L4 16'],
  truck: ['M10 17h4V5H2v12h3', 'M20 17h2v-3.34a4 4 0 0 0-1.17-2.83L19 9h-5', 'M14 17h1', { c: [7.5, 17.5, 2.5] }, { c: [17.5, 17.5, 2.5] }],
  wrench: ['M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z'],
  fuel: ['M3 22h12', 'M4 9h10', 'M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18', 'M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.83a2 2 0 0 0-.59-1.42L18 5'],
  shield: ['M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z', 'M9 12l2 2 4-4'],
  bank: ['M3 22h18', 'M6 18v-7', 'M10 18v-7', 'M14 18v-7', 'M18 18v-7', 'M12 2l8 5H4z'],
  bat: ['M14.5 3.5l6 6-9 9a2 2 0 0 1-2.8 0l-3.2-3.2a2 2 0 0 1 0-2.8z', 'M5.5 18.5 3 21', { c: [19, 18.5, 2] }],
  pin: ['M12 17v5', 'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z'],
  home: ['M3 10l9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M9 22V12h6v10'],
  flower: [{ c: [12, 12, 3] }, 'M12 9V3', 'M12 21v-6', 'M9 12H3', 'M21 12h-6', 'M9.9 9.9 5.6 5.6', 'M18.4 18.4l-4.3-4.3', 'M14.1 9.9l4.3-4.3', 'M5.6 18.4l4.3-4.3'],
  cap: ['M22 10 12 5 2 10l10 5 10-5z', 'M6 12v5c3 3 9 3 12 0v-5'],
  building: [{ r: [4, 2, 16, 20, 2] }, 'M9 22v-4h6v4', 'M8 6h.01', 'M16 6h.01', 'M12 6h.01', 'M12 10h.01', 'M12 14h.01', 'M16 10h.01', 'M16 14h.01', 'M8 10h.01', 'M8 14h.01'],
  star: ['M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z'],
} satisfies Record<string, Shape[]>

export type IconName = keyof typeof I

export function Icon({ name, className, strokeWidth }: { name: IconName; className?: string; strokeWidth?: number }) {
  return <Svg shapes={I[name]} className={className} strokeWidth={strokeWidth} />
}

/** An icon for each kind of place (header badge, activity title). */
export const KIND_ICON: Record<PlaceKind, IconName> = {
  cafe: 'cup',
  chai: 'glass',
  restaurant: 'plate',
  bakery: 'cake',
  juice: 'glass',
  canteen: 'plate',
  cowork: 'laptop',
  office: 'building',
  home: 'home',
  mall: 'bag',
  bank: 'bank',
  metro: 'train',
  techpark: 'building',
  library: 'book',
  boatclub: 'waves',
  stadium: 'bat',
  market: 'bag',
  police: 'shield',
  hospital: 'pulse',
  trucks: 'truck',
  petrol: 'fuel',
  garage: 'wrench',
  flowers: 'flower',
  busstand: 'bus',
  cinema: 'ticket',
  books: 'book',
  gym: 'dumbbell',
  supermarket: 'bag',
  garden: 'leaf',
  school: 'cap',
  college: 'cap',
  salon: 'scissors',
  rental: 'truck',
}

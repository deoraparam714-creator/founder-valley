/**
 * How each kind of place reads in the panel: its label, the quick replies a visitor gets, the ones a
 * player running the counter gets, and the name of its activity tab.
 */
import type { PlaceDef, PlaceKind } from '../../game/places'

export const KIND_LABEL: Record<PlaceKind, string> = {
  cafe: 'Café',
  chai: 'Chai stall',
  restaurant: 'Restaurant',
  bakery: 'Bakery',
  juice: 'Juice bar',
  cowork: 'Co-working',
  office: 'Office',
  home: 'Home',
  mall: 'Mall',
  bank: 'Bank',
  metro: 'Metro station',
  techpark: 'Tech park',
  library: 'Library',
  boatclub: 'Boat club',
  stadium: 'Stadium',
  market: 'Market',
  police: 'Police station',
  hospital: 'Hospital',
  trucks: 'Truck rentals',
  petrol: 'Fuel station',
  garage: 'Garage',
  flowers: 'Flower market',
  busstand: 'Bus stand',
  cinema: 'Cinema',
  books: 'Bookshop',
  gym: 'Gym',
  supermarket: 'Supermarket',
  garden: 'Garden',
  school: 'School',
  college: 'College',
  canteen: 'Canteen',
  salon: 'Salon',
  rental: 'Rentals',
}

const FOOD = ["What's up?", "What's good here?", "How's business?", 'Any advice for a founder?']
const SHOP = ["What's up?", "What's good here?", "How's business?", 'Any advice for a founder?']
const MOVE = ["What's up?", 'Where can I go from here?', "How's business?", 'Any advice for a founder?']
const CALM = ["What's up?", "I'm a bit stressed", "What's good here?", 'Any advice for a founder?']
const WORK = ["What's up?", 'How do I find investors?', "How's business?", 'Any advice for a founder?']

const VISITOR: Partial<Record<PlaceKind, string[]>> = {
  cafe: FOOD,
  chai: FOOD,
  restaurant: FOOD,
  bakery: FOOD,
  juice: FOOD,
  canteen: FOOD,
  mall: SHOP,
  supermarket: SHOP,
  market: SHOP,
  flowers: SHOP,
  books: CALM,
  salon: ["What's up?", "What's the news?", "How's business?", 'Any advice for a founder?'],
  metro: MOVE,
  busstand: MOVE,
  trucks: MOVE,
  petrol: MOVE,
  garage: MOVE,
  rental: MOVE,
  library: CALM,
  boatclub: CALM,
  garden: CALM,
  cowork: WORK,
  office: ["What's up?", 'What do investors look for?', 'How do I pitch well?', 'Any advice for a founder?'],
  techpark: WORK,
  bank: ["What's up?", 'How do business loans work?', 'Any advice for a founder?'],
  home: ["What's up, Aunty?", "I'm hungry!", "I'm a bit stressed", 'Any advice?'],
  hospital: ["What's up?", "I'm exhausted lately", "I can't sleep properly", 'Any advice for a founder?'],
  gym: ["What's up?", "I'm tired all the time", "How's business?", 'Any advice for a founder?'],
  police: ["What's up?", 'Where can I go from here?', "How's it going?", 'Any advice for a founder?'],
  school: ["What's up?", 'Can I give a career talk?', 'Any advice for a founder?'],
  college: ["What's up?", 'Is my idea any good?', 'How do I find my first users?', 'What is runway, really?'],
  cinema: ["What's up?", "What's good here?", "How's business?", 'Any advice for a founder?'],
  stadium: ["What's up?", "What's good here?", "How's business?", 'Any advice for a founder?'],
}

/** Quick replies for a visitor (minus the ones already used this visit). */
export function visitorChips(place: PlaceDef): string[] {
  return VISITOR[place.kind] ?? ["What's up?", "How's business?", 'Any advice for a founder?']
}

const FOOD_KINDS = new Set<PlaceKind>(['cafe', 'chai', 'restaurant', 'bakery', 'juice', 'canteen'])

/** Quick replies for the player running the counter. */
export function keeperChips(place: PlaceDef): string[] {
  return FOOD_KINDS.has(place.kind)
    ? ["Hi! What's up?", 'What can I get you?', 'Coming right up, made fresh.', 'Thanks, come again!']
    : ["Hi! What's up?", 'How can I help?', 'One minute, checking for you.', 'Thanks, come again!']
}

/** What the activity tab is called (null: this place is all about the conversation). */
export const ACTIVITY_LABEL: Partial<Record<PlaceKind, string>> = {
  cafe: 'Order',
  chai: 'Order',
  restaurant: 'Order',
  bakery: 'Order',
  juice: 'Order',
  canteen: 'Order',
  home: 'Dinner',
  salon: 'Services',
  metro: 'Travel',
  busstand: 'Travel',
  library: 'Read',
  books: 'Browse',
  boatclub: 'Breathe',
  garden: 'Breathe',
  gym: 'Work out',
  hospital: 'Check-up',
  mall: 'Shop',
  supermarket: 'Shop',
  market: 'Shop',
  flowers: 'Shop',
  cinema: 'Seats',
  cowork: 'Hot desk',
  trucks: 'Rent',
  garage: 'Tune-up',
  petrol: 'Fill up',
  police: 'Quiz',
  bank: 'Balance',
  stadium: 'Bat',
  techpark: 'Notices',
  office: 'Notices',
}

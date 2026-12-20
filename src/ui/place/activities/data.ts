/**
 * What places offer: menus, bookshelves, bus routes, notices, shop shelves, quiz questions.
 * All names are fictional; prices are flavour (nothing is ever charged).
 */
import type { LifeMeters } from '../../../game/life'
import type { PlaceKind } from '../../../game/places'
import type { IconName } from '../icons'

export interface MenuItem {
  name: string
  price?: string
  note: string
  icon: IconName
}
export interface Menu {
  title: string
  sub: string
  items: MenuItem[]
  /** what happens while it's being made, in order */
  steps: string[]
  /** said by the keeper when the order goes in / is served ({items} = what you ordered) */
  ordered: string
  served: string
  verb: string
  reward: Partial<LifeMeters>
}

const FOOD_REWARD = { emotional: 2, social: 1 }

const MENUS: Record<string, Menu> = {
  chai: {
    title: 'Order at the stall',
    sub: 'Tap what you want, then order.',
    items: [
      { name: 'Cutting chai', price: '₹15', note: 'Half glass, full strength', icon: 'glass' },
      { name: 'Masala chai', price: '₹20', note: 'Ginger and elaichi', icon: 'glass' },
      { name: 'Bun maska', price: '₹30', note: 'Soft bun, thick butter', icon: 'cake' },
      { name: 'Osmania biscuit', price: '₹10', note: 'For dunking', icon: 'cake' },
    ],
    steps: ['Boiling the milk', 'Crushing ginger and elaichi', 'Pouring from a height', 'Ready'],
    ordered: '{items}, coming up! Two minutes.',
    served: 'Here, hot hot. Careful, the glass is hot!',
    verb: 'Order',
    reward: FOOD_REWARD,
  },
  coffee: {
    title: 'Order a coffee',
    sub: 'Pick something, Shruti makes it fresh.',
    items: [
      { name: 'Filter coffee', price: '₹40', note: 'Strong decoction, in a davara', icon: 'cup' },
      { name: 'Badam milk', price: '₹50', note: 'Warm, with saffron', icon: 'glass' },
      { name: 'Bun maska', price: '₹40', note: 'Pitch fuel', icon: 'cake' },
      { name: 'Butter biscuits', price: '₹20', note: 'Fresh from the bakery', icon: 'cake' },
    ],
    steps: ['Pulling the decoction', 'Heating the milk', 'Pouring tumbler to davara', 'Ready'],
    ordered: '{items}, got it. Sit, sit.',
    served: 'There you go. Now, who are you pitching today?',
    verb: 'Order',
    reward: FOOD_REWARD,
  },
  thirdplace: {
    title: 'Order at the bar',
    sub: 'Slow coffee, fast Wi-Fi.',
    items: [
      { name: 'Pour-over', price: '₹180', note: 'Single estate, Chikmagalur', icon: 'cup' },
      { name: 'Cold brew', price: '₹160', note: 'Steeped for 18 hours', icon: 'glass' },
      { name: 'Almond croissant', price: '₹140', note: 'Flaky, buttery', icon: 'cake' },
      { name: 'Masala chai latte', price: '₹150', note: 'Chai, but make it foam', icon: 'cup' },
    ],
    steps: ['Grinding the beans', 'Blooming the coffee', 'Slow pour, in circles', 'Ready'],
    ordered: '{items}. Give me three minutes, it is worth it.',
    served: 'Enjoy. The corner table has the best light.',
    verb: 'Order',
    reward: FOOD_REWARD,
  },
  darshini: {
    title: 'Order at the counter',
    sub: 'Pay, take the token, eat standing. Bengaluru style.',
    items: [
      { name: 'Masala dosa', price: '₹70', note: 'Crisp, with extra chutney', icon: 'plate' },
      { name: 'Idli vada', price: '₹50', note: 'Fastest breakfast in town', icon: 'plate' },
      { name: 'Kesari bath', price: '₹40', note: 'Sweet, with ghee', icon: 'cake' },
      { name: 'Filter coffee', price: '₹25', note: 'By the glass', icon: 'cup' },
    ],
    steps: ['Spreading the batter', 'Crisping it on the tawa', 'Chutney and sambar', 'Ready'],
    ordered: '{items}! Token number 42.',
    served: 'Token 42! Hot and crisp, eat fast.',
    verb: 'Order',
    reward: FOOD_REWARD,
  },
  biryani: {
    title: 'Order a plate',
    sub: 'Slow dum since morning.',
    items: [
      { name: 'Chicken biryani', price: '₹220', note: 'Dum, with raita', icon: 'plate' },
      { name: 'Veg dum biryani', price: '₹180', note: 'Saffron and mint', icon: 'plate' },
      { name: 'Chicken 65', price: '₹160', note: 'Crispy, spicy', icon: 'plate' },
      { name: 'Phirni', price: '₹60', note: 'Cold, in a clay cup', icon: 'cake' },
    ],
    steps: ['Opening the dum', 'Layering the rice', 'Raita and salan', 'Ready'],
    ordered: '{items}. Good choice, today it is too good.',
    served: 'Here. Eat slowly, enjoy, then go build your company.',
    verb: 'Order',
    reward: FOOD_REWARD,
  },
  juice: {
    title: 'Pick a juice',
    sub: 'Fresh squeezed, no sugar unless you ask.',
    items: [
      { name: 'Mosambi', price: '₹50', note: 'Sweet lime, fresh', icon: 'glass' },
      { name: 'Watermelon', price: '₹40', note: 'Very sweet today', icon: 'glass' },
      { name: 'Sugarcane', price: '₹30', note: 'With lemon and ginger', icon: 'glass' },
      { name: 'Mango shake', price: '₹70', note: 'Thick, in season', icon: 'glass' },
    ],
    steps: ['Washing the fruit', 'Squeezing', 'Ice or no ice?', 'Ready'],
    ordered: '{items}, one minute.',
    served: 'Fresh, drink it now before it gets warm.',
    verb: 'Order',
    reward: FOOD_REWARD,
  },
  bakery: {
    title: 'Fresh from the oven',
    sub: 'Since 1962. Buns come out every hour.',
    items: [
      { name: 'Hot bun', price: '₹15', note: 'Just out of the oven', icon: 'cake' },
      { name: 'Honey cake', price: '₹25', note: 'The classic', icon: 'cake' },
      { name: 'Veg puff', price: '₹20', note: 'Flaky, spicy', icon: 'cake' },
      { name: 'Dil pasand', price: '₹30', note: 'Coconut and tutti-frutti', icon: 'cake' },
    ],
    steps: ['Opening the oven', 'Warming it up', 'Wrapping in paper', 'Ready'],
    ordered: '{items}. Fresh batch, you are lucky.',
    served: 'Still warm. Eat one now, one for later.',
    verb: 'Order',
    reward: FOOD_REWARD,
  },
  canteen: {
    title: 'Quick, before the bell',
    sub: 'Uncle gives credit till month end.',
    items: [
      { name: 'Maggi', price: '₹40', note: 'Two minutes (really five)', icon: 'plate' },
      { name: 'Chai', price: '₹10', note: 'In a paper cup', icon: 'glass' },
      { name: 'Samosa', price: '₹15', note: 'With green chutney', icon: 'plate' },
      { name: 'Bread omelette', price: '₹35', note: 'Double egg', icon: 'plate' },
    ],
    steps: ['Boiling water', 'Extra masala', 'Stirring like a pro', 'Ready'],
    ordered: '{items}, write it in the book.',
    served: 'Eat, eat. Then go to class, no bunking.',
    verb: 'Order',
    reward: FOOD_REWARD,
  },
  home: {
    title: "Aunty's kitchen",
    sub: 'Free, but you have to eat properly.',
    items: [
      { name: 'Rice and sambar', note: 'With palya', icon: 'plate' },
      { name: 'Ragi mudde', note: 'With saaru', icon: 'plate' },
      { name: 'Curd rice', note: 'Good for the stomach', icon: 'plate' },
      { name: 'Payasam', note: 'Because it is a good day', icon: 'cake' },
    ],
    steps: ['Heating it up', 'Serving on a plate', 'Extra ghee', 'Eat'],
    ordered: '{items}? Sit, I will bring it.',
    served: 'Eat properly. No phone while eating.',
    verb: 'Ask Aunty',
    reward: { emotional: 3, functional: 1 },
  },
  salon: {
    title: 'Services',
    sub: 'Sit back. Anwar knows all the news.',
    items: [
      { name: 'Haircut', price: '₹150', note: 'Same style as last time?', icon: 'scissors' },
      { name: 'Beard trim', price: '₹80', note: 'Sharp lines', icon: 'scissors' },
      { name: 'Head massage', price: '₹100', note: 'Ten minutes of peace', icon: 'leaf' },
      { name: 'Hot towel shave', price: '₹70', note: 'Old school', icon: 'scissors' },
    ],
    steps: ['Wrapping the cape', 'Snip snip', 'Hot towel', 'Done'],
    ordered: '{items}, sit sit.',
    served: 'Look at you! Ready for any investor meeting.',
    verb: 'Book',
    reward: { emotional: 2, social: 2 },
  },
}

const KIND_MENU: Partial<Record<PlaceKind, string>> = {
  chai: 'chai',
  cafe: 'thirdplace',
  restaurant: 'darshini',
  juice: 'juice',
  bakery: 'bakery',
  canteen: 'canteen',
  home: 'home',
  salon: 'salon',
}

export function menuFor(id: string, kind: PlaceKind): Menu | null {
  return MENUS[id] ?? (KIND_MENU[kind] ? MENUS[KIND_MENU[kind]!] : null)
}

// ────────────────────────────────────────────────────────────── books

export interface Book {
  title: string
  lesson: string
  color: string
  h: number
}
export const BOOKS: Book[] = [
  { title: 'Cash Is Oxygen', lesson: 'Know your runway to the week. Startups rarely die of bad ideas; they run out of cash first.', color: '#ff8a5b', h: 0.92 },
  { title: 'Talk to Ten Users', lesson: 'Before you build, talk to ten people who have the problem. Strangers, not friends.', color: '#4fd1c5', h: 0.84 },
  { title: 'The Ten-Rupee Startup', lesson: 'Charge something from day one. Ten rupees tells you more than a hundred compliments.', color: '#ffd166', h: 0.97 },
  { title: 'Hire Slow', lesson: 'Hire slowly and carefully. When it is not working, part ways kindly and quickly.', color: '#9f7aea', h: 0.8 },
  { title: 'Default Alive', lesson: 'Every month ask: at this growth and this burn, do we reach profit before the money ends?', color: '#7ee2a8', h: 0.9 },
  { title: 'Margins & Monsoons', lesson: 'Revenue is vanity, margin is sanity, cash is reality.', color: '#ff6b81', h: 0.86 },
  { title: 'Small Bets, Big City', lesson: 'Run cheap experiments. Double down only on what the numbers say works.', color: '#63b3ed', h: 0.95 },
  { title: 'The Patient Founder', lesson: 'Most overnight successes took seven years. Pace yourself, sleep, eat proper meals.', color: '#f6ad55', h: 0.82 },
  { title: 'Say No Often', lesson: 'Focus means saying no to good ideas so you can do one great one.', color: '#ecc94b', h: 0.88 },
  { title: 'Dilution Without Tears', lesson: 'Every round shrinks your slice. Raise what the next milestone needs, not what flatters you.', color: '#fc8181', h: 0.93 },
]

// ────────────────────────────────────────────────────────────── travel

export const METRO_NAMES: Record<string, string> = {
  'metro-lake': 'Ulsoor Lake',
  'metro-tech': 'Tech Park',
  'metro-mg': 'MG Road',
  'metro-stadium': 'Stadium',
}

export interface BusRoute {
  route: string
  to: string
  label: string
  via: string
  eta: number
}
export const BUS_ROUTES: BusRoute[] = [
  { route: '12', to: 'coffee', label: 'Koramangala', via: '80 Feet Road', eta: 2 },
  { route: '7A', to: 'chai', label: 'Food Street', via: "Ravi's Chai Point", eta: 4 },
  { route: '21', to: 'mall', label: 'MG Road', via: 'Lotus Mall', eta: 5 },
  { route: '9', to: 'college', label: 'Basavanagudi', via: 'Vidya Institute', eta: 7 },
  { route: '5', to: 'garden', label: 'Lalbagh', via: 'Glass House', eta: 9 },
  { route: '335', to: 'gym', label: 'Whitefield', via: 'FitZone', eta: 12 },
]

// ────────────────────────────────────────────────────────────── notice boards

export interface Notice {
  title: string
  body: string
  color: string
}
export const NOTICES: Record<string, Notice[]> = {
  techpark: [
    { title: 'Hackathon this Saturday', body: '48 hours, free food, teams of two to four. Last time three founders met their co-founders here.', color: '#ffd166' },
    { title: 'Lunch & learn: pricing', body: 'Price on value, not on cost. If nobody ever complains about your price, it is too low.', color: '#4fd1c5' },
    { title: 'Now hiring: SDE-1', body: 'A good job post shows the salary range and the real work. Good people skip vague posts.', color: '#ff8a5b' },
    { title: 'Lost: blue water bottle', body: 'Floor 3 reception. Also: drink water. Long debugging sessions run on it.', color: '#9ae6b4' },
  ],
  office: [
    { title: 'Pitch tip: problem first', body: 'One sentence: who hurts, how much, and how you know. Then the product.', color: '#ffd166' },
    { title: 'What we look for', body: 'A big market, a team that ships, and proof people want it: usage, revenue, retention.', color: '#4fd1c5' },
    { title: 'Term sheet basics', body: 'Valuation is one line. Read the rest too: liquidation preference, board seats, vesting.', color: '#ff8a5b' },
    { title: 'Office hours: Thursdays', body: 'Bring numbers, not adjectives: MRR, growth, churn, burn.', color: '#9ae6b4' },
  ],
}

// ────────────────────────────────────────────────────────────── shops

export interface ShopItem {
  name: string
  price: number
  icon: IconName
}
export const SHOPS: Partial<Record<PlaceKind, { title: string; sub: string; items: ShopItem[]; haggle: boolean }>> = {
  mall: {
    title: 'Window shopping',
    sub: 'Tap to add to the bag.',
    haggle: false,
    items: [
      { name: 'Cotton kurta', price: 999, icon: 'bag' },
      { name: 'Sneakers', price: 2499, icon: 'bag' },
      { name: 'Headphones', price: 1499, icon: 'speaker' },
      { name: 'Notebook', price: 199, icon: 'book' },
      { name: 'Coffee mug', price: 299, icon: 'cup' },
    ],
  },
  supermarket: {
    title: 'Weekly groceries',
    sub: 'Founders forget to buy food. Not today.',
    haggle: false,
    items: [
      { name: 'Rice, 5 kg', price: 350, icon: 'bag' },
      { name: 'Milk, 1 L', price: 54, icon: 'glass' },
      { name: 'Bread', price: 45, icon: 'cake' },
      { name: 'Eggs, 6', price: 48, icon: 'bag' },
      { name: 'Bananas, dozen', price: 60, icon: 'leaf' },
      { name: 'Instant noodles', price: 14, icon: 'plate' },
    ],
  },
  market: {
    title: 'Vegetables and fruit',
    sub: 'Everything is negotiable. Try it.',
    haggle: true,
    items: [
      { name: 'Tomatoes, 1 kg', price: 30, icon: 'leaf' },
      { name: 'Onions, 1 kg', price: 40, icon: 'leaf' },
      { name: 'Tender coconut', price: 35, icon: 'glass' },
      { name: 'Bananas, dozen', price: 50, icon: 'leaf' },
      { name: 'Coriander', price: 10, icon: 'leaf' },
    ],
  },
  flowers: {
    title: 'Flowers by the string',
    sub: 'Haggling is half the fun.',
    haggle: true,
    items: [
      { name: 'Jasmine string', price: 30, icon: 'flower' },
      { name: 'Marigold garland', price: 60, icon: 'flower' },
      { name: 'Roses, dozen', price: 120, icon: 'flower' },
      { name: 'Tuberose', price: 40, icon: 'flower' },
    ],
  },
}

// ────────────────────────────────────────────────────────────── police quiz

export interface Question {
  q: string
  options: string[]
  answer: number
  why: string
}
export const SAFETY_QUIZ: Question[] = [
  {
    q: 'On a scooter, who needs a helmet?',
    options: ['Rider and pillion, always', 'Only the rider', 'Only on highways'],
    answer: 0,
    why: 'Both heads count. Strap it, too: an unstrapped helmet flies off.',
  },
  {
    q: 'Which side of the road does India drive on?',
    options: ['The right', 'The left', 'Whichever lane is free'],
    answer: 1,
    why: 'Keep left, overtake from the right, and give way at roundabouts.',
  },
  {
    q: 'One number for police, fire and ambulance in India?',
    options: ['999', '101 for everything', '112'],
    answer: 2,
    why: '112 reaches every emergency service. Save it in your phone.',
  },
]

// ────────────────────────────────────────────────────────────── vehicles

export const RENT_CARDS: { title: string; body: string; icon: IconName }[] = [
  { title: 'Goods truck', body: 'Moves a whole office in one trip. The yard is right next door: walk up to a truck and press E, or tap Rent & drive.', icon: 'truck' },
  { title: 'City bus', body: 'Big, slow, loved by everyone in the back seat. Wide turns, please.', icon: 'bus' },
  { title: 'Drive big, brake early', body: 'Heavy vehicles need more room to stop. Check mirrors, signal early, never rush a turn.', icon: 'shield' },
  { title: 'Smaller rides', body: 'Scooters, bikes, autos and cars wait at GoKey Rentals stands around the city. Look for them on the map.', icon: 'info' },
]

export const TUNE_UP: { name: string; done: string }[] = [
  { name: 'Tyre pressure', done: '32 psi, perfect' },
  { name: 'Brakes', done: 'Pads are fine' },
  { name: 'Engine oil', done: 'Topped up' },
  { name: 'Lights and horn', done: 'All working' },
  { name: 'Chain and belt', done: 'Oiled and tight' },
]

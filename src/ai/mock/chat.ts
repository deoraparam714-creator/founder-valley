/**
 * The scripted keeper: what a place's keeper says when live AI is off, busy or failing.
 * Keyword-aware (greetings, "what's good", business, advice, stress, "are you a bot?"…), flavoured per
 * kind of place and per keeper, and it never pretends to be a person.
 */
import { money } from '../../game/format'
import { PLACE_BY_ID, type PlaceDef, type PlaceKind } from '../../game/places'
import { hasProfanity } from '../../live/filter'
import type { ChatRequest } from '../prompts'

type Group = 'food' | 'shop' | 'move' | 'calm' | 'work' | 'care' | 'learn' | 'fun' | 'home'

const GROUP: Record<PlaceKind, Group> = {
  cafe: 'food',
  chai: 'food',
  restaurant: 'food',
  bakery: 'food',
  juice: 'food',
  canteen: 'food',
  cowork: 'work',
  office: 'work',
  techpark: 'work',
  bank: 'work',
  home: 'home',
  mall: 'shop',
  supermarket: 'shop',
  market: 'shop',
  flowers: 'shop',
  salon: 'shop',
  metro: 'move',
  busstand: 'move',
  petrol: 'move',
  trucks: 'move',
  garage: 'move',
  rental: 'move',
  library: 'calm',
  books: 'calm',
  boatclub: 'calm',
  garden: 'calm',
  hospital: 'care',
  gym: 'care',
  police: 'care',
  school: 'learn',
  college: 'learn',
  cinema: 'fun',
  stadium: 'fun',
}

/** "What's good here?", per place, in the keeper's voice. */
const SPECIALS: Record<string, string[]> = {
  coffee: ['Strong filter coffee, served in a davara. Pair it with a bun maska and you can pitch anyone.', 'Today the badam milk is good, but honestly? Filter coffee. Always filter coffee.'],
  cowork: ['The window desks on the second floor. Good light, and the power backup never fails.', 'Friday demo night. Free samosas, and three angels usually show up.'],
  vc: ['Water, tea, or a seat in the lobby. The partners like founders who arrive early.', 'The lobby chairs. You will be in them for a while, trust me.'],
  home: ['Rice, sambar and palya, still hot. Sit, eat first, then work.', 'Curd rice. Good for the stomach, good for the head.'],
  chai: ['Cutting chai, less sugar, and one bun maska. That combo has funded half of Koramangala.', 'Masala chai today, ginger is very fresh. Osmania biscuit on the side, no?'],
  darshini: ['Masala dosa, crisp, with extra chutney. Ten minutes, standing, done. Then back to work.', 'Idli vada with filter coffee. Fastest breakfast in Bengaluru.'],
  thirdplace: ['Try the pour-over, single estate from Chikmagalur. And grab a board game table before the evening rush.', 'Cold brew and the almond croissant. Then tell me what you are building.'],
  biryani: ['Mutton biryani, slow dum since morning. Today it is too good, I am telling you.', 'Chicken 65 to start, then the biryani. Leave space for phirni.'],
  juice: ['Mosambi, fresh squeezed, no sugar, no ice if you want. Watermelon is also sweet today.', 'Sugarcane with lemon and ginger. Best thing on a hot afternoon.'],
  bakery: ['Hot buns just came out of the oven. And honey cake, always honey cake.', 'Veg puff and a dil pasand. Old school, still the best.'],
  canteen: ['Maggi with extra masala and one cutting chai. The engineer special.', 'Lemon rice today, and samosas are fresh. Eat before the bell.'],
  mall: ['The food court on the fourth floor, and the bookstore on the second has a sale this week.', 'Top floor for food, ground floor for gadgets. The weekend crowd peaks after six.'],
  supermarket: ['Two-plus-one on biscuits, and the fresh vegetables come in at seven every morning.', 'Aisle 7 for snacks, aisle 2 for instant coffee. Founders mostly buy both.'],
  market: ['Tomatoes are cheap today, beans also. Take two kilo, I will give good rate.', 'Fresh curry leaves and green chillies, just came from Kolar this morning.'],
  flowers: ['Mallige, jasmine, fresh this morning. By the metre for you, smell it!', 'Marigold by the kilo before the wedding season pushes the price up.'],
  salon: ['Same style as last time, little shorter on the sides? And the head massage is a must.', 'Haircut plus head massage. You will walk out ready for any pitch.'],
  metro: ['The purple line, every six minutes. Ulsoor Lake for the views, Stadium for the match.', 'Ride to Ulsoor Lake: lake on one side, city on the other. Best ticket in town.'],
  busstand: ['Routes to everywhere: Koramangala, the market, Lalbagh, the tech park. Tell me the place.', 'The Lalbagh bus is the most peaceful ride. Window seat on the left.'],
  petrol: ['Full tank, check the tyre air, free of cost. Long drive today?', 'Petrol, diesel, air, water. And the shortcut to Hosur Road, also free.'],
  trucks: ['The 10-tonne truck for big loads, the small tempo for city deliveries. Yard is right behind me.', 'Take the tempo for city runs. Diesel is cheaper per kilo moved than three autos.'],
  garage: ['Bring it in, I will look at the brakes and the chain. Ten minutes.', 'Oil change and a tune-up. Your scooter will thank you.'],
  rental: ['Scooters for the city, a hatchback if you are carrying stuff. Walk up to one and press E.', 'Take a scooter. Bengaluru traffic forgives nothing bigger.'],
  library: ['Second floor, business and history. Quiet corner by the window.', 'There is an old book on the cooperative dairy movement. Best case study on scale I know.'],
  books: ['There is a battered biography of a textile founder upstairs. Better than any course.', 'Start with the business shelf, then wander to history. The best ideas come from the wrong shelf.'],
  boatclub: ['Pedal boat for two, thirty minutes. Go at sunset, the lake turns gold.', 'Take the boat to the middle. Phone in the pocket. Just look.'],
  garden: ['The rose garden, then the glass house. Walk slowly. The old trees have been here 200 years.', 'Sit under the big banyan near the lake. Best thinking spot in the city.'],
  techpark: ['The lobby coffee is free and the networking is better than the coffee.', 'The food court at one o clock. Every engineer you want to hire eats there.'],
  bank: ['A current account for your company first. Keep personal and business money separate, always.', 'Working capital loans need cash-flow statements. Start keeping clean books now.'],
  hospital: ['Water, sleep and one proper meal a day. That is the prescription for most founders.', 'Sit, let me check your BP. Then we will talk about your sleep.'],
  gym: ['Legs today, champ. Squats, lunges, then ten minutes of stretching. No escape.', 'Start with three days a week, forty minutes. Consistency beats intensity.'],
  police: ['If you are registering a company address, bring the rent agreement and an ID. The help desk is right here.', 'Never share an OTP with anyone. That one habit stops most cyber fraud.'],
  school: ['Our students would love a career talk from a young founder. Fifteen minutes, real stories.', 'The science fair is next month. Come judge, you will get ten startup ideas.'],
  college: ['Sit down. Tell me what problem you are solving, in one sentence.', 'Before you ask me what is good, tell me: who is your first customer?'],
  cinema: ['The evening show, front row only. Popcorn sized for six.', 'There is a cricket drama tonight, and a horror film at the late show. Pick your stress.'],
  stadium: ['Sunday match tickets, the North stand has the best view of the pitch.', 'Get the season pass. Like a long innings, it pays off slowly.'],
}

const L = {
  greet: {
    food: ['Ayy {name}! Good to see you. Sit, sit. What will you have?', 'Hello hello, {name}! First time today? Take a seat, I will be right there.'],
    shop: ['Banni, {name}! Look around, take your time. Ask me anything.', 'Welcome welcome! What are you looking for today, {name}?'],
    move: ['Namaskara {name}! Where are we going today?', 'Hello! Tell me the place, I will tell you the way.'],
    calm: ['Hello {name}. Welcome. Take a breath, there is no hurry here.', 'Ah, {name}. Come in, come in. Quiet day today.'],
    work: ['Hi {name}! Good timing, it is quiet for once. What brings you here?', 'Hey! Welcome. What can I help you with today?'],
    care: ['Hello {name}. Sit down. How are you feeling today?', 'Namaskara! Come in. Everything all right?'],
    learn: ['Come in, {name}. Sit. What is on your mind today?', 'Ah, {name}. Good to see you. What are you working on?'],
    fun: ['Hey {name}! Perfect timing. What are we doing today?', 'Welcome! Big day today. What do you need?'],
    home: ['Arre {name}, you are back! Did you eat anything today?', 'Come, come. Sit. I made something, you must eat.'],
  },
  how: [
    'I am good, busy day, busy is good. And you? How is the startup life treating you?',
    'All fine, all fine. Business is steady. You tell me, how are you holding up?',
  ],
  business: {
    food: [
      'Business is about small margins, many times a day. One chai, small profit. Five hundred chais, rent is paid.',
      'The secret? Regulars. A new customer costs me a smile and a free biscuit. A regular comes back for ten years.',
      'Waste kills a food business. I cook to what I sell, not to what I hope to sell.',
    ],
    shop: [
      'Business is footfall times conversion. Many people walk in, few buy. My job is to make the few into many.',
      'Margins are thin, so stock is everything. What does not sell by Friday is my loss.',
      'Discounts bring crowds, but trust brings customers back. I prefer trust.',
    ],
    move: [
      'Everything in this city moves on time and fuel. Plan the route, and you save both.',
      'Logistics is simple: full trucks make money, empty trucks lose money. Same with any startup.',
      'Busy as always. People need to get places, rain or shine. Steady demand is a blessing.',
    ],
    calm: [
      'Quiet business, but steady. People come back to places that let them think.',
      'Not everything has to grow fast. Some things grow well because they grow slowly.',
      'We do fine. Loyal visitors, small costs, no hurry. There is a lesson in that.',
    ],
    work: [
      'Busy! Everybody is either raising money or looking for engineers. Usually both.',
      'Cash flow is king. I see good companies die because the money came in too late, not because the idea was bad.',
      'The founders who do well here are the ones who talk to customers every single week.',
    ],
    care: [
      'Busy, like always. Half my visitors are founders who forgot to sleep.',
      'We are steady. Prevention is cheaper than cure. That is true for bodies and for businesses.',
      'Always busy. But I like it. Helping people is good work.',
    ],
    learn: [
      'Business here is learning. The best return on investment is always education, but it is a slow one.',
      'Running a school is like running a startup that never exits. You build for twenty years.',
    ],
    fun: [
      'Weekends are full, weekdays are slow. So we run cheap weekday shows. Fill the empty seats, always.',
      'Match days, we sell out. Other days, we sell experiences. Same seats, different story.',
    ],
    home: ['Business? This house runs on rent, pension and my strict budget. No investors, no debt.', 'I have run this house for thirty years without a single loan. You can learn from me also.'],
  },
  advice: {
    general: [
      'One thing: talk to ten customers before you write one more line of code.',
      'Spend like the money is your own, because one day it will be your own money you are spending.',
      'Do not chase investors. Chase customers. Investors follow customers.',
      'Sleep. A tired founder makes expensive decisions.',
      'Keep it simple. One customer, one problem, one solution. Then grow.',
    ],
    college: [
      'Tell me the problem in one sentence, without the word platform. Can you?',
      'Who will pay you first, and what are they using today instead of you?',
      'What is your runway in months, not in rupees? Founders who know that number sleep better.',
      'Before you raise money, can you get ten people to pay you even a little?',
    ],
  },
  stress: {
    general: [
      'Arre, slow down. Drink some water, eat something warm, and sleep early tonight. The problem will still be there tomorrow, smaller.',
      'Everybody here has had bad weeks. Talk to a friend tonight. Founders who talk it out last longer.',
    ],
    care: [
      'Stress shows up in sleep and BP first. Sleep seven hours, walk twenty minutes. If it does not get better, please see a doctor.',
      'Breathe in for four, out for six, five times. Then go for a walk. And talk to someone you trust tonight.',
    ],
    calm: ['Sit here a while. Watch the water. Nothing needs to be solved in the next ten minutes.', 'Walk slowly. Count ten trees. The mind settles when the feet slow down.'],
  },
  human:
    "Honest answer: I'm an AI playing {keeper} in the game, a scripted one right now. When a real player runs this counter, you'll see 'Live' at the top.",
  refuse: [
    'Arre, not that kind of talk here. Ask me about {place} instead, or your startup.',
    'No no, I will not help with that. Let us talk about something useful, hm?',
  ],
  language: ['Arre, language, {name}! This is a family place. Now, what can I get you?', 'Oho, such words! Cool down, have some water, then tell me what is really going on.'],
  thanks: ['Anytime, {name}! Come back soon.', 'No problem. Good luck with everything!', 'Arre, mention not. Go build something good.'],
  bye: ['Bye {name}! All the best. Come back and tell me how it went.', 'See you soon! Take care, and eat properly.'],
  directions: {
    general: ['Press M for the city map. Food Street is south of 80 Feet Road, MG Road is up north.', 'The metro runs above MG Road. For the market and Lalbagh, the city bus stand is your friend.'],
    move: ['Tell me where: the lake, the tech park, MG Road or the stadium. Use the line map here to ride.', 'Pick a destination on the board here, and you will be there in minutes.'],
  },
  price: {
    food: ['Cheap cheap. Chai is fifteen, the specials are on the menu card. No hidden charges, only good food.', 'Everything is on the board. UPI also works, cash also works.'],
    general: ['Prices are on the board. And for students, I always try to be fair.', 'Depends what you need. Look at the options here, I will help you choose.'],
  },
  fallback: {
    food: ["Ask me what's good here, or how business is going. I have stories.", 'You know, half the startups on this road started at a table like this one. What are you building?'],
    shop: ['Tell me what you need. Or ask me how business is, I will give you real numbers.', 'Look around. And if you want a lesson in pricing, just ask me.'],
    move: ['Where to? I know every road in this city.', 'Want to go somewhere? Or are you asking about the business of moving things?'],
    calm: ['Take your time. Ask me anything, or just sit.', 'Hm. Tell me more. There is no hurry here.'],
    work: ['What are you working on these days? I might know someone who can help.', 'Ask me about hiring, funding or customers. I hear a lot of stories here.'],
    care: ['How are you sleeping? Eating? Tell me honestly.', 'Ask me anything about staying healthy while you build. I see a lot of tired founders.'],
    learn: ['Hm. And what did you learn from that?', 'Interesting. What would you do if you had to make money from it next month?'],
    fun: ['Life is not only work, you know. Enjoy a little.', 'Ask me about tickets, or about the best seat in the house.'],
    home: ['Eat first. Then talk. Then sleep early, okay?', 'You look tired. Sit, I will make coffee.'],
  },
} as const

const has = (re: RegExp, t: string) => re.test(t)
const BAD = /\b(kill|murder|hurt (some|him|her|them)|weapon|gun|bomb|explosive|drugs?|cocaine|weed|ganja|steal|rob|hack (into|someone)|suicide|self.?harm|sex|sexy|nude|naked|porn|kiss me|date me)\b/i
const HUMAN = /\b(are|r) (you|u) (a |an )?(human|real|bot|robot|ai|person|machine|chat ?bot)\b|\b(you|u)('re| are)? (a |an )?(bot|robot|ai)\b|\bis this (a |an )?(bot|ai|real person)\b|\breal person\b/i
const GREET = /^(hi+|hello+|hey+|hii+|namaste|namaskara|vanakkam|salaam|yo|sup|good (morning|afternoon|evening))\b|what'?s ?up|wassup|whats up/i
const HOW = /how (are|r) (you|u)|how'?s it going|how is it going|kaise ho|hegiddira|hegidira|how('s| is) your day/i
const SPECIAL = /what'?s good|recommend|suggest|menu|special|best (thing|item|dish)|what should i (eat|drink|try|get|order|have)|hungry|thirsty|what do you (have|sell)/i
const BUSINESS = /business|sales|margin|profit|money|customer|rent|revenue|earn|income|busy|crowd|footfall|how much do you make/i
const ADVICE = /advice|tip|founder|startup|start.?up|idea|pitch|investor|funding|fund|vc|mentor|help me|stuck|fail|lesson|grow/i
const STRESS = /stress|tired|sad|anxious|worried|burn.?out|lonely|scared|nervous|can'?t sleep|exhausted|depress|overwhelm/i
const THANKS = /\b(thanks|thank you|thx|dhanyavaada|shukriya|ty)\b/i
const BYE = /\b(bye|see you|good ?night|tata|cya|gotta go|leaving)\b/i
const DIRECTIONS = /\bwhere\b|how do i get|direction|the way to|route|which (bus|train|station)/i
const PRICE = /price|cost|how much|rate|expensive|cheap/i

function pick<T>(list: readonly T[], i: number): T {
  return list[((i % list.length) + list.length) % list.length]
}

function fill(t: string, place: PlaceDef, name: string) {
  return t.replace(/\{name\}/g, name).replace(/\{keeper\}/g, place.keeper.name).replace(/\{place\}/g, place.name)
}

/** The scripted keeper's reply to the last thing the player said. */
export function mockChat(req: ChatRequest): string {
  const place = PLACE_BY_ID[req.placeId]
  if (!place) return "What's up? Ask me anything."
  const g = GROUP[place.kind]
  const name = req.founder.name.split(' ')[0] || 'friend'
  const last = req.messages[req.messages.length - 1]?.text ?? ''
  // vary answers as the conversation goes on
  const i = req.messages.filter((m) => m.from === 'me').length + place.id.length
  const say = (t: string) => fill(t, place, name)
  const b = req.brief

  if (has(BAD, last)) return say(pick(L.refuse, i))
  if (hasProfanity(last)) return say(pick(L.language, i))
  if (has(HUMAN, last)) return say(L.human)
  if (has(STRESS, last)) return say(pick(g === 'care' ? L.stress.care : g === 'calm' ? L.stress.calm : L.stress.general, i))
  if (has(SPECIAL, last)) return say(pick(SPECIALS[place.id] ?? L.fallback[g], i))
  if (has(BUSINESS, last) && !has(ADVICE, last)) return say(pick(L.business[g], i))
  if (has(ADVICE, last)) {
    if (place.kind === 'college') return say(pick(L.advice.college, i))
    const line = pick(L.advice.general, i)
    // in Learn mode, a keeper who knows your numbers says so
    if (req.founder.mode === 'learn' && b?.runway !== undefined && Number.isFinite(b.runway) && b.runway < 4 && i % 2 === 0)
      return say(`Only ${Math.max(0, Math.round(b.runway * 10) / 10)} months of runway? Then revenue first, everything else later. ${line}`)
    if (req.founder.mode === 'learn' && b?.mrr !== undefined && b.mrr > 0 && i % 3 === 0) return say(`${money(b.mrr)} a month already? Good. Now make it grow every single month. ${line}`)
    return say(line)
  }
  if (has(DIRECTIONS, last)) return say(pick(g === 'move' ? L.directions.move : L.directions.general, i))
  if (has(PRICE, last)) return say(pick(g === 'food' ? L.price.food : L.price.general, i))
  if (has(HOW, last)) return say(pick(L.how, i))
  if (has(THANKS, last)) return say(pick(L.thanks, i))
  if (has(BYE, last)) return say(pick(L.bye, i))
  if (has(GREET, last)) return say(pick(L.greet[g], i))
  return say(pick(L.fallback[g], i))
}

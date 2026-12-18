import type { DecisionCard } from './types'

/**
 * Chapter 2: the funded life. One card per venue. The company is safe for now;
 * these are about what the money and the pressure do to you.
 * `life` moves the founder's own meters (social / functional / emotional).
 */
export const CARDS_CH2: DecisionCard[] = [
  {
    id: 'parents-visit',
    chapter: 2,
    venue: 'coffee',
    title: 'Amma and Appa Are in Bengaluru',
    kicker: 'Their first visit since the funding news',
    scenario:
      'Your parents have taken the overnight bus to see what their child has built. Amma has packed enough podis for a month. Appa wants to see the office and meet the investor. Your calendar this week is a wall of hiring calls. What do you do with them?',
    options: [
      {
        id: 'week-off',
        label: 'Take the week off and show them your Bengaluru',
        preview: 'The product slows down for a week. You will remember this week for the rest of your life.',
        outcome:
          'Lalbagh in the morning, the office in the evening, masala dosa at the darshini near your old PG. On the last night Appa says, quietly, that he is proud of you. You had never heard him say it.',
        effect: { add: { product: -3, morale: 2 } },
        life: { emotional: 16, social: 10, functional: 4 },
        tags: ['founder-life', 'family'],
      },
      {
        id: 'office-evening',
        label: 'Bring them to the office one evening, then back to work',
        preview: 'A middle path. They see the team; you keep most of the week.',
        outcome:
          'The team stays late to meet them. Amma feeds everyone. Appa asks the intern about churn, and it is a genuinely good question. Then you are back on calls until midnight.',
        effect: { add: { product: 2, morale: 4 } },
        life: { emotional: 7, social: 6, functional: -3 },
        tags: ['founder-life', 'family'],
      },
      {
        id: 'hotel',
        label: 'Book them a nice hotel and a car, and keep shipping',
        preview: 'Generous on paper, absent in person.',
        outcome:
          'The hotel is lovely. You see them for one dinner and spend half of it on your phone. On the bus home Amma messages: "Eat properly." That is all she says.',
        effect: { add: { product: 5, cash: -3 } },
        life: { emotional: -9, social: -7 },
        tags: ['founder-life', 'absent'],
      },
    ],
  },
  {
    id: 'bottleneck',
    chapter: 2,
    venue: 'cowork',
    title: 'Twelve People Now Wait for You',
    kicker: 'Every decision still goes through your phone',
    scenario:
      'The round let you hire, and now twelve people are blocked on you. You approve designs at 2 a.m. and review invoices at the gym. Your co-founder says you have become the bottleneck. They are right. What changes?',
    options: [
      {
        id: 'coo',
        label: 'Hire a strong head of operations and let go',
        preview: 'About ₹4.5 L a month more burn. You stop being the bottleneck.',
        outcome:
          'It takes six weeks and three wrong candidates to find her. By week two she has killed four recurring meetings and you sleep through a whole night for the first time this year.',
        effect: { add: { burn: 45, product: 4, morale: 6 } },
        life: { functional: 14, emotional: 6 },
        tags: ['delegation', 'founder-life'],
      },
      {
        id: 'grind',
        label: 'Keep doing everything yourself. Nobody cares like you do.',
        preview: 'The product moves fast. Your body keeps the score.',
        outcome:
          'Things ship. You also get a migraine that lasts three days, snap at a new hire in a meeting, and forget your best friend\'s wedding.',
        effect: { add: { product: 7, morale: -6 } },
        life: { functional: -15, emotional: -9, social: -6 },
        tags: ['founder-burnout', 'founder-life'],
      },
      {
        id: 'rules',
        label: 'Set office hours, write things down, keep Wednesdays meeting-free',
        preview: 'Cheap and boring. It works if you stick to it.',
        outcome:
          'The first two weeks feel slower. By the fourth, the team decides things without you and the decisions are mostly fine. You start running at the lake again.',
        effect: { add: { product: 3, morale: 3 } },
        life: { functional: 8, emotional: 4 },
        tags: ['delegation', 'founder-life'],
      },
    ],
  },
  {
    id: 'first-board',
    chapter: 2,
    venue: 'vc',
    title: 'Your First Board Meeting',
    kicker: 'Vikram Shetty, a slide deck and a missed target',
    scenario:
      'First board meeting since the round. You missed the revenue target by a third. Vikram has read the deck twice and is waiting. You can show the honest numbers, frame the miss as a strategy, or skip the defence and ask him for help.',
    options: [
      {
        id: 'honest',
        label: 'Show the miss plainly, with what you learned',
        preview: 'Uncomfortable for twenty minutes. It builds trust for years.',
        outcome:
          'He listens and asks three sharp questions. At the end he says: "Thank you for not dressing it up. Most founders do." You walk out lighter than you walked in.',
        effect: { add: { brand: 2, morale: 2 } },
        life: { emotional: 6, social: 5 },
        tags: ['honest-metrics', 'board'],
      },
      {
        id: 'spin',
        label: 'Call it a deliberate pivot toward bigger accounts',
        preview: 'It sounds good today. He will check the numbers next quarter.',
        outcome:
          'He nods and writes something down. You spend the next week hoping he does not ask a follow-up. He does, by email, on Sunday.',
        effect: { add: { brand: -2 } },
        life: { emotional: -8, social: -4 },
        tags: ['spin', 'board'],
      },
      {
        id: 'ask-help',
        label: 'Skip the defence and ask him for three customer introductions',
        preview: 'Use the board as a resource, not an audience.',
        outcome:
          'He sends two introductions that afternoon and a third the next week. One of them becomes your biggest customer.',
        effect: { add: { mrr: 1.5, users: 40, brand: 1 } },
        life: { social: 8, emotional: 3 },
        tags: ['board', 'customer-first'],
      },
    ],
  },
]

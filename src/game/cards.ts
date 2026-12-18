import { CARDS_CH2 } from './cards2'
import type { DecisionCard, VenueId } from './types'

/**
 * Twelve decision cards. Every option is a real trade-off; none is free.
 * `tags` feed the Professor's Debrief. Money units: 1 = ₹10,000; valuation units: 1 = ₹1 crore.
 * Scenarios are narrated aloud by the mentor, Prof. Meera Iyer, in second person.
 */
export const CARDS: DecisionCard[] = [
  // ───────────────────────────── KAAPI KATTE (filter-coffee café) ─────────────────────────────
  {
    id: 'angel-window',
    venue: 'coffee',
    title: 'The Angel at the Corner Table',
    kicker: 'An offer, over two filter kaapis',
    scenario:
      'Listen. A former founder turned angel has watched your demo twice. She is offering ₹80 L at ₹3.2 Cr pre-money. That is 20% of your company and a board seat. Or you say no thanks, keep bootstrapping, and try to close your first paying customer this month. Your call.',
    options: [
      {
        id: 'take',
        label: 'Take the ₹80 L and give her the board seat',
        preview: 'Big cash, a board and a hiring plan, but this priced round sets the bar your next round must beat.',
        outcome:
          'The money lands on Friday. At the first board meeting she says it plainly: deploy the capital. Within a month you have six people, an office in HSR Layout, and ₹7.5 L more going out every month.',
        effect: { add: { cash: 800, equity: -20, burn: 75, product: 10, brand: 6, morale: -4 }, set: { lastPricedPost: 4.0 } },
        tags: ['priced-angel', 'dilution', 'board-early'],
      },
      {
        id: 'safe',
        label: 'Counter: ₹25 L on an iSAFE, ₹6 Cr cap, no board',
        preview: 'Less cash, about 4% dilution when it converts, no board seat and no price set yet.',
        outcome:
          'She sleeps on it and commits ₹25 L. No board seat, no price set. You start paying yourselves a small stipend and hire one engineer, which adds about ₹2.2 L a month to your burn.',
        effect: { add: { cash: 250, equity: -4, burn: 22, product: 5, morale: 4 } },
        tags: ['safe', 'cap-discipline'],
      },
      {
        id: 'bootstrap',
        label: 'Politely decline and go close a paying customer',
        preview: 'You keep 100%, and revenue becomes your only lifeline.',
        outcome:
          'You spend the month in other people\'s offices across Koramangala and HSR. Two say interesting. One signs a ₹15K-a-month pilot. It is the best ₹15K you will ever make.',
        effect: { add: { mrr: 1.5, users: 25, brand: 2, morale: -6 } },
        tags: ['bootstrap', 'customer-first'],
      },
    ],
  },
  {
    id: 'equity-friend',
    venue: 'coffee',
    title: 'Equity for Free Work',
    kicker: 'Priya, a sketchbook and a proposal',
    scenario:
      'Priya is a brilliant designer, between jobs right now. She offers to work full-time for equity only, and 5% is on the table. Your cap table is clean today. This would be the first real slice you give away. So think carefully, na? How you give it matters as much as how much.',
    options: [
      {
        id: 'handshake',
        label: 'Shake on 5%, effective today',
        preview: 'Instant talent with no paperwork and no vesting.',
        outcome:
          'She is at your desk the next morning. Within two weeks the product looks like a real company built it. Nobody writes anything down.',
        effect: { add: { equity: -5, product: 14, morale: 6, brand: 3 } },
        tags: ['no-vesting'],
      },
      {
        id: 'vesting',
        label: '5% over 4 years with a 1-year cliff',
        preview: 'Same talent and a protected cap table, after one slightly awkward talk.',
        outcome:
          'The conversation is awkward for ten minutes and fine forever after. She signs the vesting agreement. The design debt starts melting.',
        effect: { add: { equity: -5, product: 12, morale: 4 } },
        tags: ['vesting'],
      },
      {
        id: 'contract',
        label: 'Pay her ₹50K a month as a freelancer instead',
        preview: 'A clean cap table, but a higher monthly burn.',
        outcome:
          'She takes the contract and does excellent, well-scoped work. She also keeps taking interview calls, which is fair.',
        effect: { add: { burn: 5, product: 10 } },
        tags: ['contractor'],
      },
      {
        id: 'solo',
        label: 'Stay solo. The cap table stays yours.',
        preview: 'You keep 100% of the equity and all of the work.',
        outcome:
          'You keep the equity. You also keep pushing pixels at 1 a.m. with a cup of cold chai beside you. The roadmap slips a week.',
        effect: { add: { product: 3, morale: -8 } },
        tags: ['solo'],
      },
    ],
  },
  {
    id: 'hn-moment',
    venue: 'coffee',
    title: 'The Viral Launch',
    kicker: 'Trending for nine hours straight',
    scenario:
      'Your launch reel went viral and the startup news sites picked it up. 3,100 people signed up in 48 hours. By day four, daily actives are back down to 140. You get one shot at what to do with this spike. Choose well.',
    options: [
      {
        id: 'ads',
        label: 'Pour ₹2 L into ads to ride the momentum',
        preview: 'Huge signup numbers, unknown retention.',
        outcome:
          'Signups keep climbing and the dashboard looks incredible. Weekly retention for the paid users is 6%. You tell yourself it will improve.',
        effect: { add: { cash: -20, users: 2600, brand: 8, mrr: 0.4 } },
        tags: ['vanity', 'premature-scaling'],
      },
      {
        id: 'interviews',
        label: 'Call every signup yourself. Interview 20.',
        preview: 'Small numbers, but real signal.',
        outcome:
          'Nineteen people say nice app. One says she would pay if it did one specific thing. Eleven more ask for the same thing the next week. You build it.',
        effect: { add: { users: 320, product: 12, brand: 2, morale: -3, mrr: 0.6 } },
        tags: ['customer-dev', 'dont-scale'],
      },
      {
        id: 'paywall',
        label: 'Launch a ₹299-a-month plan while they are hot',
        preview: 'Revenue now, but some people will leave angry.',
        outcome:
          'The comments turn sour for a day, asking why it is not free. Seventy people pay anyway on UPI autopay. Those seventy tell you more than the other 3,000 did.',
        effect: { add: { users: 400, mrr: 2.1, brand: -5 } },
        tags: ['pricing'],
      },
    ],
  },
  {
    id: 'cafe-chain',
    venue: 'coffee',
    title: 'The Owner Wants a Custom Build',
    kicker: 'The café owner has twelve outlets',
    scenario:
      'The owner of this very café runs twelve outlets across Bengaluru. He wants your product in all of them at ₹4,000 per outlet a month. That is ₹48K of monthly revenue overnight. The catch? He needs three custom features that are nowhere on your roadmap. What do you tell him?',
    options: [
      {
        id: 'sign',
        label: 'Sign it. Build his custom features.',
        preview: 'A big jump in monthly revenue, but two months of roadmap gone.',
        outcome:
          'The deal is agreed on a paper napkin, then properly. Your next two months belong to one customer, and you hire a ₹40K-a-month freelancer to keep up. The revenue is real; the product drifts.',
        effect: { add: { mrr: 4.8, product: -10, burn: 4, morale: -4 } },
        months: 2,
        tags: ['services-trap', 'revenue'],
      },
      {
        id: 'pilot',
        label: 'Counter: a 3-outlet pilot on the standard product',
        preview: 'Less money, but you stay focused.',
        outcome:
          'He grumbles, then agrees. Three outlets at ₹1,500 each, zero custom code. Two of the three managers start using features you did not know mattered.',
        effect: { add: { mrr: 0.45, product: 5, users: 40 } },
        tags: ['focus'],
      },
      {
        id: 'price-up',
        label: 'Yes, at ₹9,000 an outlet, built for every customer',
        preview: 'Price the customisation honestly, and he may balk.',
        outcome:
          'He pauses, then takes five outlets at ₹9,000 to start. You build the features properly so every customer gets them, with a ₹30K-a-month contractor helping. Expensive revenue, but it compounds.',
        effect: { add: { mrr: 4.5, product: -2, burn: 3, morale: -2 } },
        months: 2,
        tags: ['pricing', 'revenue'],
      },
      {
        id: 'decline',
        label: 'Decline. You are not a software agency.',
        preview: 'Pure focus, and no revenue.',
        outcome:
          'The owner shrugs and sends over a free filter coffee anyway. You ship two roadmap features that month.',
        effect: { add: { product: 7, morale: 2 } },
        tags: ['focus-no-revenue'],
      },
    ],
  },
  {
    id: 'pricing',
    venue: 'coffee',
    title: 'What Is It Worth?',
    kicker: 'A pricing argument at the long table',
    scenario:
      'You charge ₹99 a month. Conversion is fine, but revenue barely covers your server bills. A mentor says you are underpriced five times over. Your co-founder says Indian users expect free, so go freemium and get ten times the users. Both of them sound very sure. What will you do?',
    options: [
      {
        id: 'raise',
        label: 'Triple the price to ₹299. No discount for old users.',
        preview: 'Fewer customers, but much more revenue from each one.',
        outcome:
          'About a third of your customers leave. Revenue still nearly doubles. The ones who stayed start sending much better feature requests.',
        effect: { mult: { mrr: 1.9 }, add: { mrr: 0.8, users: -60, brand: -2 } },
        tags: ['pricing'],
      },
      {
        id: 'freemium',
        label: 'Go freemium to chase scale',
        preview: 'Users explode, revenue shrinks and the support load grows.',
        outcome:
          'Signups triple. Your support inbox quadruples. Paid conversion drops to 1.8%, and you hire a part-time support person for ₹30K a month.',
        effect: { mult: { mrr: 0.6 }, add: { users: 1800, brand: 6, burn: 3 } },
        tags: ['vanity', 'freemium'],
      },
      {
        id: 'annual',
        label: 'Keep ₹99, push yearly plans with two months free',
        preview: 'Cash upfront, but revenue per user stays the same.',
        outcome:
          'A chunk of customers pay ₹990 for the year. The bank balance gets a welcome ₹1.8 L bump. The unit economics do not change at all.',
        effect: { add: { cash: 18, mrr: 0.3 } },
        tags: ['cash-not-revenue'],
      },
    ],
  },

  // ───────────────────────────── JUGAAD LABS (co-working) ─────────────────────────────
  {
    id: 'onboarding-churn',
    venue: 'cowork',
    title: 'Your Biggest Customer Just Left',
    kicker: 'An exit interview you did not schedule',
    scenario:
      'Your biggest account, a coaching centre in Jayanagar, just cancelled. They said, politely, that setup was confusing. Half their staff got stuck at the OTP and sign-up steps and never came back. You promised everyone else a big new feature by month end. You cannot do both well. So?',
    options: [
      {
        id: 'fix',
        label: 'Fix onboarding now. Delay the promised feature.',
        preview: 'Retention goes up, but you break a promise to users.',
        outcome:
          'Activation for new signups jumps from 31% to 54%. A few loud users are annoyed the feature slipped. Your churn curve starts to flatten.',
        effect: { add: { product: 10, brand: -3, users: 60, mrr: 0.5 } },
        tags: ['retention-first'],
      },
      {
        id: 'feature',
        label: 'Keep building the promised feature',
        preview: 'Promise kept, but the leak stays open.',
        outcome:
          'The feature ships on time and the launch post does well. Two more accounts quietly fail to set up and cancel. Nobody connects the dots yet.',
        effect: { mult: { mrr: 0.75 }, add: { brand: 5, product: 4, users: -40 } },
        tags: ['leaky-bucket'],
      },
      {
        id: 'both',
        label: 'Do both. Everyone works weekends.',
        preview: 'Ship everything and burn out the team.',
        outcome:
          'You ship both, barely. Someone cries on the terrace on Sunday night. The work is good; the team is not okay.',
        effect: { add: { product: 12, brand: 2, morale: -18, mrr: 0.3 } },
        tags: ['burnout'],
      },
    ],
  },
  {
    id: 'senior-hire',
    venue: 'cowork',
    title: 'The Principal Engineer from Whitefield',
    kicker: 'She is available. She is not cheap.',
    scenario:
      'A principal engineer at a big product company in Whitefield wants out. She is the real deal. She will take a pay cut, but still wants ₹1.8 L a month plus 1.5% equity. She would roughly double how fast you ship. She would also make salary the biggest number in your life.',
    options: [
      {
        id: 'hire',
        label: 'Hire her. Talent compounds.',
        preview: 'Product leaps, and burn jumps ₹1.8 L a month.',
        outcome:
          'She rewrites your architecture properly in three weeks. In her first one-on-one she asks who the customers are. You give her a long answer.',
        effect: { add: { burn: 18, product: 20, morale: 6, equity: -1.5 } },
        tags: ['premature-scaling', 'hire'],
      },
      {
        id: 'juniors',
        label: 'Hire two freshers at ₹9 LPA and 0.5% each',
        preview: 'More hands and more management, for ₹1.5 L a month.',
        outcome:
          'Two fresh graduates join. They are fast and wrong in roughly equal measure. You spend a third of your week reviewing their code.',
        effect: { add: { burn: 15, product: 9, morale: -2, equity: -1 } },
        tags: ['premature-scaling', 'hire'],
      },
      {
        id: 'advisor',
        label: 'Make her an advisor: 0.25%, two hours a week',
        preview: 'Cheap leverage, with limited commitment.',
        outcome:
          'She says yes, mostly out of curiosity. Two hours a week of senior review saves you from at least one disaster.',
        effect: { add: { product: 6, equity: -0.25 } },
        tags: ['capital-efficient'],
      },
    ],
  },
  {
    id: 'pivot-signal',
    venue: 'cowork',
    title: 'The Data Says Pivot',
    kicker: 'A dashboard you were not expecting',
    scenario:
      'Your consumer users are lukewarm. But a handful of small businesses, a few CA firms and coaching centres, use one side feature every single day. Four times the engagement of everyone else. Three of them asked how to pay. Your pitch, your brand and your roadmap are all consumer. Now what?',
    options: [
      {
        id: 'pivot',
        label: 'Pivot to small businesses. Rewrite the pitch.',
        preview: 'Lose most of your users to chase the real signal.',
        outcome:
          'You tell your consumer users the product is changing. Most of them leave. The businesses that stay start paying in the first week and bring their colleagues along.',
        effect: { mult: { users: 0.45 }, add: { mrr: 2.6, product: -6, brand: -6, morale: -4 } },
        months: 2,
        tags: ['pivot', 'pmf-signal'],
      },
      {
        id: 'bolt-on',
        label: 'Bolt on a business plan. Serve both.',
        preview: 'Keeps everyone, but splits your focus and adds costs.',
        outcome:
          'The business plan ships, with a part-time support person at ₹30K a month. Consumer users ignore it; business users wish it were better. You now run two products with one team.',
        effect: { add: { mrr: 1.0, burn: 3, morale: -6, product: 2 } },
        tags: ['split-focus'],
      },
      {
        id: 'ignore',
        label: 'Stay the course. It is a niche.',
        preview: 'Keep the vision and ignore the outlier.',
        outcome:
          'You call it interesting in your investor update and move on. The three businesses that wanted to pay eventually stop asking.',
        effect: { add: { morale: 3, brand: 2 } },
        tags: ['ignored-signal'],
      },
    ],
  },
  {
    id: 'cofounder-burnout',
    venue: 'cowork',
    title: 'Your Co-founder Is Running on Fumes',
    kicker: 'A quiet talk on the terrace',
    scenario:
      'Your co-founder has done ninety-hour weeks for three months straight. Today they asked for two full weeks off to go home to their parents, right before the launch you have been building toward. They did not say "or else." But you heard it, na?',
    options: [
      {
        id: 'push',
        label: 'Ask them to push through the launch first',
        preview: 'Launch on time, but the relationship is at risk.',
        outcome:
          'They agree. The launch ships on schedule. Afterwards they stop arguing in meetings, which you later realise was not a good sign.',
        effect: { add: { product: 8, brand: 4, morale: -22 } },
        tags: ['burnout'],
      },
      {
        id: 'break',
        label: 'Give them the two weeks. Slip the launch.',
        preview: 'The launch slips, and the team stays whole.',
        outcome:
          'They come back sharp, grateful and carrying a box of home-made snacks. The launch is two weeks late and nobody outside the company notices.',
        effect: { add: { product: -2, morale: 16 } },
        tags: ['sustainable-pace'],
      },
      {
        id: 'reset',
        label: 'Reset: no-meeting Fridays, launch scope cut in half',
        preview: 'A smaller launch and a healthier team.',
        outcome:
          'You cut the launch down to the one feature customers actually asked for. It ships on time. Everyone finally sleeps.',
        effect: { add: { product: 3, morale: 10, brand: -2 } },
        tags: ['sustainable-pace', 'focus'],
      },
    ],
  },
  {
    id: 'competitor-raise',
    venue: 'cowork',
    title: 'A Competitor Just Raised ₹100 Cr',
    kicker: 'The headline everyone forwards you',
    scenario:
      'A well-connected competitor announced a ₹100 Cr Series A this morning. Four people have already sent you the link, just FYI. Your team is rattled. Their product is worse. Their hoarding is up at Silk Board junction, where half of Bengaluru will stare at it in traffic.',
    options: [
      {
        id: 'match',
        label: 'Match them: ₹3 L on a launch blitz',
        preview: 'Loud, fast and expensive, with an agency on retainer.',
        outcome:
          'You hire an agency at ₹40K a month and run ads right next to theirs. Signups spike, then most of them churn within a month. You learn you cannot outspend someone with ₹100 Cr.',
        effect: { add: { cash: -30, users: 1400, brand: 8, burn: 4 } },
        tags: ['premature-scaling', 'vanity'],
      },
      {
        id: 'niche',
        label: 'Niche down: own the segment they ignore',
        preview: 'A smaller market, but a sharper wedge.',
        outcome:
          'You rewrite your homepage for one kind of customer: small shop owners in Tier-2 towns, in Kannada and Hindi. Traffic drops; conversion doubles. Two of their unhappy customers switch to you.',
        effect: { add: { product: 6, mrr: 1.2, users: -30, brand: 3 } },
        tags: ['wedge', 'focus'],
      },
      {
        id: 'ignore',
        label: 'Close the tab. Go talk to customers.',
        preview: 'Stay calm and stay the course.',
        outcome:
          'You call five customers. Four have never heard of the competitor. The fifth says their onboarding is a nightmare. Morale wobbles, then steadies.',
        effect: { add: { product: 4, morale: -4, mrr: 0.4 } },
        tags: ['customer-first'],
      },
    ],
  },

  // ───────────────────────────── KAVERI RIDGE CAPITAL (seed fund, off MG Road) ─────────────────────────────
  {
    id: 'vc-intro',
    venue: 'vc',
    title: 'Getting in the Room',
    kicker: 'Lobby, 9:52 a.m.',
    scenario:
      'Vikram Shetty is the partner you want, and his calendar is full. His associate can give you fifteen minutes today. Or a founder from his portfolio could introduce you to Vikram directly, but that means waiting a month. Which door do you walk through?',
    options: [
      {
        id: 'associate',
        label: 'Take the associate meeting today',
        preview: 'Pitch now, though associates rarely say yes on their own.',
        outcome: 'The associate is sharp and well prepared. Halfway through, Vikram walks in, sits down and takes over.',
        effect: {},
        months: 0,
        pitchMod: -1,
        tags: ['cold-pitch'],
      },
      {
        id: 'warm',
        label: 'Wait a month for the warm intro',
        preview: 'It costs a month, but you walk in with credibility.',
        outcome:
          'A month later the portfolio founder sends a two-line email: take this meeting, they are relentless. Vikram clears an hour.',
        effect: { add: { brand: 3 } },
        months: 1,
        pitchMod: 2,
        tags: ['warm-intro'],
      },
      {
        id: 'update',
        label: 'Send him a 3-line update with real numbers, then pitch',
        preview: 'No hype. Let the numbers open the door.',
        outcome:
          'He replies in eleven minutes: come up. Investors notice founders who send short, honest updates without being asked.',
        effect: {},
        months: 0,
        pitchMod: 1,
        tags: ['investor-update'],
      },
    ],
  },
  {
    id: 'vc-deck',
    venue: 'vc',
    title: 'The Hockey-Stick Slide',
    kicker: 'In the lift, floor 4 of 9',
    scenario:
      'Slide nine of your deck shows ₹1 Cr in annual revenue within eighteen months. A perfect hockey stick, right after your 1.4 billion people market slide. Your actual chart is a lumpy line. You have five floors to decide which one Vikram sees.',
    options: [
      {
        id: 'stick',
        label: 'Keep the hockey stick. Investors buy the future.',
        preview: 'Ambitious, and easy to poke holes in.',
        outcome: 'You leave it in. You feel taller for about four floors.',
        effect: {},
        months: 0,
        pitchMod: -1,
        tags: ['hype-deck'],
      },
      {
        id: 'cohort',
        label: 'Swap in your real cohort retention chart',
        preview: 'Honest, lumpy and defensible.',
        outcome: 'You drag the real chart onto slide nine. It is not pretty, but every point on it is true.',
        effect: {},
        months: 0,
        pitchMod: 2,
        tags: ['honest-metrics'],
      },
      {
        id: 'story',
        label: 'Cut the slide. Lead with why you, why now.',
        preview: 'Founder-market fit over forecasts.',
        outcome: 'You delete the slide. You will tell the story and let him ask for the numbers.',
        effect: { add: { brand: 1 } },
        months: 0,
        pitchMod: 0,
        tags: ['story-first'],
      },
    ],
  },
]

export const VENUE_CARDS = (v: VenueId, chapter: 1 | 2 = 1) =>
  (chapter === 2 ? CARDS_CH2 : CARDS).filter((c) => c.venue === v)
export const cardById = (id: string) => CARDS.find((c) => c.id === id) ?? CARDS_CH2.find((c) => c.id === id)!
/** The next unseen card at a venue for this chapter. */
export const nextCard = (v: VenueId, seen: string[], chapter: 1 | 2 = 1) =>
  VENUE_CARDS(v, chapter).find((c) => !seen.includes(c.id))

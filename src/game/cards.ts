import type { DecisionCard, VenueId } from './types'

/**
 * Twelve decision cards. Every option is a real trade-off; none is free.
 * `tags` feed the Professor's Debrief. Money is in $K, valuation in $M.
 */
export const CARDS: DecisionCard[] = [
  // ───────────────────────────── RUNWAY ROASTERS (coffee shop) ─────────────────────────────
  {
    id: 'angel-window',
    venue: 'coffee',
    title: 'The Angel at the Window Seat',
    kicker: 'An offer, over an oat-milk cortado',
    scenario:
      'A former founder turned angel has watched your demo twice. She offers $800K at a $3.2M pre-money valuation — 20% of the company and a board seat. Or you keep bootstrapping and try to close your first paying customer this month.',
    options: [
      {
        id: 'take',
        label: 'Take the $800K and the board seat',
        preview: 'Big cash, a board, and a hiring plan. A priced round sets the bar your seed must beat.',
        outcome:
          'The wire lands Friday. At the first board meeting she says the quiet part out loud: "deploy the capital." Within a month you have six people, an office, and a burn rate that would have terrified you in month one.',
        effect: { add: { cash: 800, equity: -20, burn: 75, product: 10, brand: 6, morale: -4 }, set: { lastPricedPost: 4.0 } },
        tags: ['priced-angel', 'dilution', 'board-early'],
      },
      {
        id: 'safe',
        label: 'Counter: $250K on a SAFE, $6M cap, no board seat',
        preview: 'Less cash, no board, no price set. You will still spend it.',
        outcome:
          'She thinks about it overnight and commits $250K. No board seat, no price set. You start paying yourselves something like a salary and hire one engineer.',
        effect: { add: { cash: 250, equity: -4, burn: 22, product: 5, morale: 4 } },
        tags: ['safe', 'cap-discipline'],
      },
      {
        id: 'bootstrap',
        label: 'Decline politely — go close a paying customer',
        preview: 'Keep 100%. Revenue becomes your only lifeline.',
        outcome:
          'You spend the month in other people\'s offices. Two say "interesting." One signs a $1,500/month pilot. It is the best $1,500 you will ever make.',
        effect: { add: { mrr: 1.5, users: 25, brand: 2, morale: -6 } },
        tags: ['bootstrap', 'customer-first'],
      },
    ],
  },
  {
    id: 'equity-friend',
    venue: 'coffee',
    title: 'Equity for Free Labor',
    kicker: 'Your best friend, a laptop, and a proposal',
    scenario:
      'Your friend from your old team is a brilliant designer between jobs. They offer to work full-time for equity only. 5% is on the table. The cap table is clean today — this is the first real slice you would give away.',
    options: [
      {
        id: 'handshake',
        label: 'Shake on 5%, effective today',
        preview: 'Instant talent. No paperwork, no vesting.',
        outcome:
          'They are in the office the next morning. The product looks like a real company built it within two weeks. Nobody writes anything down.',
        effect: { add: { equity: -5, product: 14, morale: 6, brand: 3 } },
        tags: ['no-vesting'],
      },
      {
        id: 'vesting',
        label: '5% on a 4-year vest with a 1-year cliff',
        preview: 'Same talent, protected cap table. A slightly awkward talk.',
        outcome:
          'The conversation is awkward for ten minutes and fine forever after. They sign. The design debt starts melting.',
        effect: { add: { equity: -5, product: 12, morale: 4 } },
        tags: ['vesting'],
      },
      {
        id: 'contract',
        label: 'Pay them $5K/month as a contractor instead',
        preview: 'Clean cap table, higher burn.',
        outcome:
          'They take the contract and do excellent, scoped work. They also start interviewing elsewhere, which is fair.',
        effect: { add: { burn: 5, product: 10 } },
        tags: ['contractor'],
      },
      {
        id: 'solo',
        label: 'Stay solo. The cap table stays yours.',
        preview: 'You keep 100% and all of the work.',
        outcome: 'You keep the equity. You also keep pushing pixels at 1am. The roadmap slips a week.',
        effect: { add: { product: 3, morale: -8 } },
        tags: ['solo'],
      },
    ],
  },
  {
    id: 'hn-moment',
    venue: 'coffee',
    title: 'The Front-Page Moment',
    kicker: '#1 on a link aggregator for nine hours',
    scenario:
      'Your launch post hit the front page. 3,100 signups in 48 hours. By day four, daily actives are back down to 140. You have one shot at what to do with the spike.',
    options: [
      {
        id: 'ads',
        label: 'Pour $20K into ads to ride the momentum',
        preview: 'Huge signup numbers. Unknown retention.',
        outcome:
          'Signups keep climbing. The dashboard looks incredible. Weekly retention for the paid cohort is 6%. You tell yourself it will improve.',
        effect: { add: { cash: -20, users: 2600, brand: 8, mrr: 0.4 } },
        tags: ['vanity', 'premature-scaling'],
      },
      {
        id: 'interviews',
        label: 'Email every signup personally. Interview 20.',
        preview: 'Small numbers. Real signal.',
        outcome:
          'Nineteen people say "nice." One says "I would pay for this if it did X." Eleven more say the same thing about X the following week. You build X.',
        effect: { add: { users: 320, product: 12, brand: 2, morale: -3, mrr: 0.6 } },
        tags: ['customer-dev', 'dont-scale'],
      },
      {
        id: 'paywall',
        label: 'Turn on a $29/month paywall while they are hot',
        preview: 'Revenue now. Some people will leave angry.',
        outcome:
          'The comment thread turns sour for a day. 74 people pay anyway. Those 74 tell you more than the other 3,000 did.',
        effect: { add: { users: 400, mrr: 2.1, brand: -5 } },
        tags: ['pricing'],
      },
    ],
  },
  {
    id: 'cafe-chain',
    venue: 'coffee',
    title: 'The Owner Wants a Custom Build',
    kicker: 'The café owner has twelve locations',
    scenario:
      'The owner of this café runs twelve locations and wants your product for all of them at $400 per store per month — $4.8K MRR overnight. The catch: they need three custom features that are nowhere on your roadmap.',
    options: [
      {
        id: 'sign',
        label: 'Sign it. Build the custom features.',
        preview: 'Big MRR jump. Two months of roadmap gone.',
        outcome:
          'The contract is signed on a napkin and then properly. Your next two months belong to one customer. The revenue is real; the product drifts.',
        effect: { add: { mrr: 4.8, product: -10, burn: 4, morale: -4 } },
        months: 2,
        tags: ['services-trap', 'revenue'],
      },
      {
        id: 'pilot',
        label: 'Counter: a 3-store pilot on the standard product',
        preview: 'Less money, keeps you focused.',
        outcome:
          'They grumble, then agree. Three stores, $150 each, zero custom code. Two of the three managers start using features you did not know mattered.',
        effect: { add: { mrr: 0.45, product: 5, users: 40 } },
        tags: ['focus'],
      },
      {
        id: 'price-up',
        label: 'Say yes — at $900/store, features become your roadmap',
        preview: 'Price the customization honestly. They may balk.',
        outcome:
          'They pause, then take five stores at $900 to start. You generalize the features so every customer gets them. Expensive revenue, but it compounds.',
        effect: { add: { mrr: 4.5, product: -2, burn: 3, morale: -2 } },
        months: 2,
        tags: ['pricing', 'revenue'],
      },
      {
        id: 'decline',
        label: 'Decline. You are not a dev shop.',
        preview: 'Pure focus. No revenue.',
        outcome: 'The owner shrugs and buys your coffee anyway. You ship two roadmap features that month.',
        effect: { add: { product: 7, morale: 2 } },
        tags: ['focus-no-revenue'],
      },
    ],
  },
  {
    id: 'pricing',
    venue: 'coffee',
    title: 'What Is It Worth?',
    kicker: 'A pricing argument at the communal table',
    scenario:
      'You are charging $9/month and conversion is fine, but revenue barely covers your software bills. A mentor says you are underpriced by 5x. Your cofounder thinks going freemium will 10x the user count.',
    options: [
      {
        id: 'raise',
        label: 'Raise to $49/month. Grandfather nobody.',
        preview: 'Fewer customers, much more revenue per customer.',
        outcome:
          'Twenty percent of customers leave. Revenue still more than doubles. The ones who stayed start filing better feature requests.',
        effect: { mult: { mrr: 1.9 }, add: { mrr: 0.8, users: -60, brand: -2 } },
        tags: ['pricing'],
      },
      {
        id: 'freemium',
        label: 'Go freemium to chase scale',
        preview: 'Users explode. Revenue shrinks. Support load grows.',
        outcome:
          'Signups triple. Your support inbox quadruples. Paid conversion drops to 1.8%. You hire a part-time support contractor.',
        effect: { mult: { mrr: 0.6 }, add: { users: 1800, brand: 6, burn: 3 } },
        tags: ['vanity', 'freemium'],
      },
      {
        id: 'annual',
        label: 'Keep $9, push annual prepay at 2 months free',
        preview: 'Cash upfront. Revenue per user unchanged.',
        outcome: 'A third of customers prepay for the year. The bank balance gets a welcome bump. The unit economics do not change.',
        effect: { add: { cash: 18, mrr: 0.3 } },
        tags: ['cash-not-revenue'],
      },
    ],
  },

  // ───────────────────────────── THE GARAGE (co-working) ─────────────────────────────
  {
    id: 'onboarding-churn',
    venue: 'cowork',
    title: 'Your Biggest User Just Churned',
    kicker: 'An exit interview you did not schedule',
    scenario:
      'Your biggest account cancels and says, politely, that onboarding was confusing and their team never got set up. You promised the rest of your users a big new feature by the end of the month. You cannot do both well.',
    options: [
      {
        id: 'fix',
        label: 'Ship the onboarding fix now. Delay the feature.',
        preview: 'Retention up. A broken promise to users.',
        outcome:
          'Activation for new signups jumps from 31% to 54%. A few vocal users are annoyed the feature slipped. Your churn curve starts to flatten.',
        effect: { add: { product: 10, brand: -3, users: 60, mrr: 0.5 } },
        tags: ['retention-first'],
      },
      {
        id: 'feature',
        label: 'Keep building the promised feature',
        preview: 'Promise kept. The leak stays open.',
        outcome:
          'The feature ships on time and the launch tweet does well. Two more accounts quietly fail to onboard and churn. Nobody connects the dots yet.',
        effect: { mult: { mrr: 0.75 }, add: { brand: 5, product: 4, users: -40 } },
        tags: ['leaky-bucket'],
      },
      {
        id: 'both',
        label: 'Do both. Everyone works weekends.',
        preview: 'Ship everything. Burn the team.',
        outcome:
          'You ship both. Barely. Somebody cries in the phone booth on Sunday. The work is good; the team is not okay.',
        effect: { add: { product: 12, brand: 2, morale: -18, mrr: 0.3 } },
        tags: ['burnout'],
      },
    ],
  },
  {
    id: 'senior-hire',
    venue: 'cowork',
    title: 'The Staff Engineer from Big Tech',
    kicker: 'She is available. She is not cheap.',
    scenario:
      'A staff engineer from a big-tech search team wants out. She is the real deal — and wants $210K a year plus 1.5%. Hiring her would roughly double how fast you ship. It would also make payroll the biggest number in your life.',
    options: [
      {
        id: 'hire',
        label: 'Hire her. Talent compounds.',
        preview: 'Product leaps. Burn jumps $18K/month.',
        outcome:
          'Your architecture gets rewritten properly in three weeks. She asks, in her first 1:1, who the customers are. You give her a long answer.',
        effect: { add: { burn: 18, product: 20, morale: 6, equity: -1.5 } },
        tags: ['premature-scaling', 'hire'],
      },
      {
        id: 'juniors',
        label: 'Hire two eager juniors for the same money',
        preview: 'More hands, more management.',
        outcome:
          'Two new grads join. They are fast and wrong in roughly equal measure. You spend a third of your week reviewing code.',
        effect: { add: { burn: 15, product: 9, morale: -2, equity: -1 } },
        tags: ['premature-scaling', 'hire'],
      },
      {
        id: 'advisor',
        label: 'Offer her an advisor role: 0.25%, two hours a week',
        preview: 'Cheap leverage. Limited commitment.',
        outcome:
          'She says yes, mostly out of curiosity. Two hours a week of staff-level review saves you from at least one disaster.',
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
      'Your consumer users are lukewarm. But a handful of small teams are using a side feature every single day — 4x the engagement of everyone else — and three of them asked if they could pay. Your pitch, your brand and your roadmap are all consumer.',
    options: [
      {
        id: 'pivot',
        label: 'Pivot to teams. Rewrite the pitch.',
        preview: 'Lose most users. Chase the real signal.',
        outcome:
          'You email 2,000 consumer users that the product is changing. Most leave. The teams that stay start paying in the first week and invite their colleagues.',
        effect: { mult: { users: 0.45 }, add: { mrr: 2.6, product: -6, brand: -6, morale: -4 } },
        months: 2,
        tags: ['pivot', 'pmf-signal'],
      },
      {
        id: 'bolt-on',
        label: 'Bolt on a teams plan. Serve both.',
        preview: 'Keeps everyone. Splits your focus.',
        outcome:
          'The teams plan ships. Consumer users ignore it; team users wish it were better. You now maintain two products with one team.',
        effect: { add: { mrr: 1.0, burn: 3, morale: -6, product: 2 } },
        tags: ['split-focus'],
      },
      {
        id: 'ignore',
        label: 'Stay the course. It is a niche.',
        preview: 'Keep the vision. Ignore the outlier.',
        outcome:
          'You note it as "interesting" in the investor update and move on. The three teams that wanted to pay eventually stop asking.',
        effect: { add: { morale: 3, brand: 2 } },
        tags: ['ignored-signal'],
      },
    ],
  },
  {
    id: 'cofounder-burnout',
    venue: 'cowork',
    title: 'Your Cofounder Is Running on Fumes',
    kicker: 'A conversation in the phone booth',
    scenario:
      'Your cofounder has been doing 90-hour weeks for three months. Today they asked for two full weeks off — right before the launch you have been building toward. They did not say "or else," but you heard it.',
    options: [
      {
        id: 'push',
        label: 'Ask them to push through launch first',
        preview: 'Launch on time. Relationship at risk.',
        outcome:
          'They agree. The launch ships on schedule. Afterward, they stop arguing in meetings — which you later realize was not a good sign.',
        effect: { add: { product: 8, brand: 4, morale: -22 } },
        tags: ['burnout'],
      },
      {
        id: 'break',
        label: 'Give them the two weeks. Slip the launch.',
        preview: 'Launch slips. Team stays whole.',
        outcome:
          'They come back sharp and grateful. The launch is two weeks late and nobody outside the company notices.',
        effect: { add: { product: -2, morale: 16 } },
        tags: ['sustainable-pace'],
      },
      {
        id: 'reset',
        label: 'Reset everyone: no-meeting Fridays, launch scope cut in half',
        preview: 'Smaller launch, healthier team.',
        outcome:
          'You cut the launch to the one feature customers actually asked for. It ships on time. Everyone sleeps.',
        effect: { add: { product: 3, morale: 10, brand: -2 } },
        tags: ['sustainable-pace', 'focus'],
      },
    ],
  },
  {
    id: 'competitor-raise',
    venue: 'cowork',
    title: 'A Competitor Just Raised $20M',
    kicker: 'The headline everyone forwards you',
    scenario:
      'A well-connected competitor announced a $20M Series A this morning. Four people have already sent you the link "just FYI." Your team is rattled. Their product is worse. Their billboard is across the street.',
    options: [
      {
        id: 'match',
        label: 'Match their marketing: $30K on a launch blitz',
        preview: 'Loud, fast and expensive.',
        outcome:
          'You run ads next to their ads. Signups spike. Most of them churn within a month. You learn that you cannot outspend someone with $20M.',
        effect: { add: { cash: -30, users: 1400, brand: 8, burn: 4 } },
        tags: ['premature-scaling', 'vanity'],
      },
      {
        id: 'niche',
        label: 'Niche down: own the segment they ignore',
        preview: 'Smaller market, sharper wedge.',
        outcome:
          'You rewrite your homepage for exactly one kind of customer. Traffic drops; conversion doubles. Two of their unhappy customers switch to you.',
        effect: { add: { product: 6, mrr: 1.2, users: -30, brand: 3 } },
        tags: ['wedge', 'focus'],
      },
      {
        id: 'ignore',
        label: 'Close the tab. Go talk to customers.',
        preview: 'Stay calm. Stay the course.',
        outcome:
          'You call five customers. Four of them had never heard of the competitor. The fifth says their onboarding is a nightmare. Morale wobbles, then steadies.',
        effect: { add: { product: 4, morale: -4, mrr: 0.4 } },
        tags: ['customer-first'],
      },
    ],
  },

  // ───────────────────────────── SANDHILL & PARTNERS (VC office lobby) ─────────────────────────────
  {
    id: 'vc-intro',
    venue: 'vc',
    title: 'Getting in the Room',
    kicker: 'Lobby, 9:52 a.m.',
    scenario:
      'The partner you want is booked solid. Her associate offers you fifteen minutes today. Or a founder from her portfolio could warm-intro you directly to the partner — but that means waiting a month.',
    options: [
      {
        id: 'associate',
        label: 'Take the associate meeting today',
        preview: 'Pitch now. Associates rarely say yes on their own.',
        outcome: 'The associate is sharp and well-prepared. Halfway through, the partner walks in, sits down, and takes over.',
        effect: {},
        months: 0,
        pitchMod: -1,
        tags: ['cold-pitch'],
      },
      {
        id: 'warm',
        label: 'Wait for the warm intro',
        preview: 'Costs a month. You walk in with credibility.',
        outcome:
          'A month later the portfolio founder sends a two-line email: "Take this meeting. They are relentless." The partner clears an hour.',
        effect: { add: { brand: 3 } },
        months: 1,
        pitchMod: 2,
        tags: ['warm-intro'],
      },
      {
        id: 'update',
        label: 'Send her a 3-line update with your real numbers, then pitch',
        preview: 'No hype. Let the numbers open the door.',
        outcome:
          'She replies in eleven minutes: "Come up." Investors notice founders who send concise updates without being asked.',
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
    kicker: 'Elevator, floor 4 of 9',
    scenario:
      'Slide 9 of your deck projects $1M ARR in 18 months — a perfect hockey stick. Your actual chart is a lumpy line. You have five floors to decide which one she sees.',
    options: [
      {
        id: 'stick',
        label: 'Keep the hockey stick. Investors buy the future.',
        preview: 'Ambitious. Easy to poke holes in.',
        outcome: 'You leave it in. You feel taller for about four floors.',
        effect: {},
        months: 0,
        pitchMod: -1,
        tags: ['hype-deck'],
      },
      {
        id: 'cohort',
        label: 'Swap in your real cohort retention chart',
        preview: 'Honest, lumpy, defensible.',
        outcome: 'You drag the real chart onto slide 9. It is not pretty, but every point on it is true.',
        effect: {},
        months: 0,
        pitchMod: 2,
        tags: ['honest-metrics'],
      },
      {
        id: 'story',
        label: 'Cut the slide. Lead with why you, why now.',
        preview: 'Founder-market fit over forecasts.',
        outcome: 'You delete the slide entirely. You will tell the story and let her ask for numbers.',
        effect: { add: { brand: 1 } },
        months: 0,
        pitchMod: 0,
        tags: ['story-first'],
      },
    ],
  },
]

export const VENUE_CARDS = (v: VenueId) => CARDS.filter((c) => c.venue === v)
export const cardById = (id: string) => CARDS.find((c) => c.id === id)!

# Founder Valley

A 3D founder-life sim. It's structured like an open-world street game, but there's no crime: the only way to die is running out of runway.

**Now a whole city.** About 690 m × 565 m of Bengaluru in 20 districts (Koramangala, Indiranagar, MG Road with its elevated metro, Ulsoor Lake, Cubbon Park, Lalbagh, KR Market, Peenya, Whitefield and more), 22 roads with signalled junctions, city traffic that drives on the left and stops at red lights, pedestrians, and 37 places you can walk into: chai stalls, a darshini, a bakery, a mall, a bank, a metro station, a tech park, a library, a hospital, a police station, a cricket stadium, a college and more. Rent a scooter, bike, auto, car, truck or bus (or ride your own) and drive anywhere. Every place has a keeper who asks "What's up?": another player running the counter, live, or an AI keeper when nobody is.

**Two ways to play.** **Story** mode is free exploration: eight light quests walk you through the city (chai first, then wheels, the tech park, the metro, your mentor, a truck delivery, the lake, meeting people), and nothing else is asked of you. **Learn** mode is the founder course below, where every decision is a hands-on activity instead of a list of choices.

Set in **Bengaluru**. You create a founder (an Engineering Student in the hostel, or an Ex-Big Tech Engineer who just quit) and walk a stylized Koramangala street at dusk, past auto-rickshaws and a chai cart. Your mentor, **Prof. Meera Iyer**, pops up story-mode style and reads every dilemma aloud. You make the call, then survive a partner meeting with **Vikram Shetty of Kaveri Ridge Capital**, who quotes your actual numbers back at you. At the end, Prof. Meera reviews every decision you made against real startup frameworks. Money is in rupees (lakh and crore).

**Life mode.** The company is only half the story. Every evening you go home and choose how to spend it (cook, call your parents, go for a run, a cigarette on the balcony, scroll, keep working), then sleep. Three life meters, **Social, Functional and Emotional**, move with those choices and with your company decisions. Good choices lift your lifestyle tier: clothes, phone, ride and home, from a shared PG room in Koramangala and a city bus pass, through a scooter, a bike and an SUV, up to a German luxury sedan and a villa you watch being built off Sarjapur Road. Bad ones pull it back down, and running a meter to zero is a burnout ending. You can play in **third person or first person**.

**Your own startup.** With live AI switched on, type what you are building on the title screen, and every dilemma, the investor meeting and the debrief are rewritten around your business. The numbers behind each choice stay exactly as tuned.

A run takes about 15–20 minutes with narration (roughly 9–11 in-game days), plus a few minutes more for the funded chapter.

Plays on a laptop (keyboard), a tablet or a phone (touch).

> Evaluation prototype built in one session. It exists to prove the feel, not to be the final architecture.

## Run it

```bash
npm install && npm run dev
```

Open the URL Vite prints (default http://localhost:5173). Works on laptops/desktops (keyboard) and on phones and tablets (touch joystick). No API keys needed.

## Live AI with Gemini (optional)

Without a key the game runs on scripted AI and is complete. With a key it writes market news, the investor meeting and Prof. Meera's debrief live, and it unlocks **Your own startup** (below).

**The key never goes to the browser.** The game calls its own endpoint, `/api/ai`, and only that server code holds the key. On Vercel the endpoint is `api/ai.ts`, an Edge Function. Locally the Vite dev server runs the same code.

**Two kinds of key work, in the same `GEMINI_API_KEY` setting:**

- **OpenRouter** (starts with `sk-or-`): Gemini through OpenRouter, billed to your OpenRouter credit. This is what the live site uses.
- **Google AI Studio** (starts with `AIza`): Gemini directly from Google.

**The model picks itself.** Gemini models get retired; 2.5 Flash already has. Unless you set `AI_MODEL` (for example `google/gemini-3.8-flash`), the server asks the service which Gemini models it offers and uses the newest stable Flash. This check is free and cached for 10 minutes. When the game loads, the server also checks that the key works and has credit, so the title screen only says **Gemini** when calls will actually succeed.

**Setup check:** open `/api/ai?check=1` on your site. It shows whether the key works, which model is in use, its price, and the Gemini models on offer. It never shows the key.

### On Vercel (recommended, works from a tablet browser)

1. Sign in at vercel.com with GitHub. Choose **Add New → Project** and import `founder-valley`. The build settings come from `vercel.json`.
2. Before you click Deploy, open **Environment Variables** and add `GEMINI_API_KEY` with your key. Optional: `AI_MODEL` and the limits below.
3. Deploy and open the link. The title screen shows **● Gemini · gemini-…** and a **Your own startup** field. If it says Scripted AI, open `/api/ai?check=1` to see why. If you add or change a variable after deploying, redeploy (Deployments → ⋯ → Redeploy), because variables apply to new deployments only.

Never name the variable `VITE_GEMINI_KEY`: anything starting with `VITE_` is copied into the game's files. The build stops with an error if that old name is set.

### Locally

```bash
cp .env.example .env.local   # then put your key after GEMINI_API_KEY=
npm run dev
```

### What protects your credit

- **Same-site only.** The endpoint only answers requests from the page the game is served from (or `AI_ALLOWED_ORIGINS`).
- **No free chatbot.** The browser never sends prompt text, only game data. The server builds every prompt itself, for five fixed purposes, with a cap on answer length. That makes the endpoint useless for anything except playing the game.
- **Rate limits.** Per visitor: `AI_IP_PER_MINUTE` (default 30) and `AI_IP_PER_DAY` (default 600, high enough for a classroom behind one school network). For everyone together: `AI_DAILY_CAP` (default 6,000 calls a day). Visitors are counted by a hashed IP address. Without a shared store, each Vercel server keeps its own count, so treat these as best-effort. Add a free Upstash Redis database (Vercel's Upstash integration, or `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`) to make them exact.
- **The hard stop is on the provider's side.** On OpenRouter, give the key a credit limit (Settings → API Keys → edit the key); when it is used up, the game says Scripted AI and keeps working. With a Google key, restrict it to the Generative Language API, lower its requests-per-day quota, and set a budget alert under Billing. Nothing in this code can spend past those limits.

### Cost and speed (measured on the live site, December 2026)

With `google/gemini-3.8-flash` on OpenRouter ($0.825 per million input tokens, $4.125 per million output):

| | Calls | Approx. cost |
| --- | --- | --- |
| Standard playthrough (news, investor meeting, debrief) | 8–10 | ₹3 ($0.035) |
| First playthrough with Your own startup (adds five card rewrites) | 13–15 | ₹7 ($0.08) |
| Replay of the same idea on the same device | 8–10 | ₹3 (rewrites are reused) |

These are estimates from prompt and answer sizes, not billing data. So $1,000 covers roughly 12,000 own-startup playthroughs. At the default daily cap of 6,000 calls the most it can spend is roughly $35 a day.

Measured response times: market news about 3s, Vikram's questions about 9s, his verdict about 5s, the debrief about 6s, and each batch of rewritten cards 5–15s. The five batches run in parallel from the moment you enter Bengaluru, so they are usually ready before you reach the first door.

Every call has a timeout, server-side JSON validation and a **fallback to the scripted provider** for that surface, so a bad key, a quota hit, an outage or malformed JSON never breaks a run.

## Live play between players (optional)

Live chat and the counter need a small shared store so players on different servers see each other. Without one, everything still works and every place is run by its AI keeper.

**On Vercel:** open the project → **Storage** → **Create** → **Upstash for Redis** (free tier) → connect it to the project. That adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` (the `UPSTASH_REDIS_REST_*` names work too). Redeploy. `GET /api/live` should now answer `"live": true`. The same store also makes the AI rate limits exact across servers.

**Locally:** `npm run dev` keeps live play in memory, so two browser windows on the same machine can already chat.

**Optional knobs** (all in `.env.example`): `LIVE_ENABLED=0` switches it off, `LIVE_MAX_ROOM` (12 players per place), `LIVE_MSG_PER_MINUTE` (10 per player), `LIVE_ALLOWED_ORIGINS`, `LIVE_SECRET`. AI keeper replies have their own limits: `AI_CHAT_PER_MINUTE` (15) and `AI_CHAT_PER_DAY` (300 per IP).

**Cost (estimated, not measured on a bill):** about 2.5K store commands per hour for a player walking around and about 6.5K for one chatting in a place, which is roughly ₹0.4–1.1 an hour per active player at Upstash's pay-as-you-go price. The free tier covers testing with friends. AI keeper replies cost the same as the other AI calls above.

## How to play

Pick **Story** or **Learn** on the title screen.

| Key | Action |
| --- | --- |
| `W A S D` / arrows | Walk, or drive (W gas, S brake and reverse, A D steer) |
| `Shift` | Hurry |
| `E` (or `F`) | Enter the place in front of you, get into a vehicle, or get out |
| `Space` (driving) | Handbrake |
| `H` (driving) | Horn |
| `M` | City map (pan, zoom, filter, set a waypoint, book an auto) |
| `V` | Switch first-person / third-person view (cockpit / chase camera while driving) |
| `Esc` | Close the map or leave a place |

The round minimap in the corner turns with the camera, shows your route in gold, and opens the full map when tapped. A waypoint puts a beam of light over the place and a route on the minimap; "Book an auto" fades you straight there.

**On a phone or tablet:** drag anywhere to walk; the round amber button enters a place or a vehicle. While driving, the left pad steers and the right buttons are gas, brake and horn; the same amber button reads "Get out".

### Story mode

Free roam with a light thread: the card at the top left shows the current quest, how many of the 37 places and 20 areas you have found, and a "Show me" button that sets the waypoint. Prof. Meera greets each finished quest. The time button cycles morning, day, evening and night.

### Driving

Rental stands sit along 80 Feet Road, MG Road, near the college, by the lake and in the Peenya truck yard (GoKey scooters, bikes, autos and cars; trucks and a bus). Walk up and press E; the rental is flavour only, billed to your imaginary wallet. Your own ride (once Life mode gets you a scooter or better) is parked outside home. Bumping a building scrapes you to a stop with no damage; traffic brakes and honks rather than crashing, and pedestrians stay clear. No vehicle is ever stolen and nobody gets hurt.

### Places, keepers and live chat

Walk into a place (E) and a panel opens with the keeper, a **Chat** tab and the place's own activity (order at the chai stall or the darshini, take the metro or the bus, rent or fuel a vehicle, a bank visit, a library quiz, nets at the stadium, a breathing break at the garden, and so on).

- **Another player at the counter:** anyone can tap **Run this counter** and serve the visitors who walk in, live. Orders show up in their chat.
- **Nobody at the counter:** the AI keeper answers, always marked **AI**. With no live AI configured, the keeper answers from a scripted set.
- Other players appear in the city as name-tagged figures, walking or riding.

Live chat is public to players at that place. Messages are filtered on the server (swearing masked, links, phone numbers and emails removed) and rate-limited; players can mute each other. The filter is a speed bump, not full moderation, and there are no accounts.

### Interactive decisions (Learn mode)

Every dilemma is something you do: tune a price on a live demand chart, split coins or hours between jars, swipe candidates or slides, dig through your own numbers before choosing, negotiate over four rounds with a patience meter, rank options by dragging, answer a co-founder in a phone chat, hold your nerve while a risk meter fills, peek behind doors, or triage a week of work. Each takes 10–30 seconds and lands on exactly one of the card's options, so the simulation and the debrief are unchanged. "Show plain choices" brings back the numbered list. The evening at home is a dial you drag and a slide to commit, and the partner meeting shows how warm the room is getting, with a per-question clock that never costs you points.

### Learn mode keys


| Key | Action |
| --- | --- |
| `W A S D` / arrows | Walk |
| `Shift` | Hurry |
| Walk into a glowing door | Enter a venue |
| `1`–`4` | Choose a card option / VC answer |
| `Enter` | Continue |
| `Space` / click | Skip dialogue typing in the VC meeting |
| `V` | Switch first-person / third-person view |
| Mouse drag | Look around (first person) |
| `A` / `D` in first person | Turn |
| `1`–`4` at home | Choose how to spend the evening |
| `Enter` at home | Sleep (next day) |
| `R` | Play again (on the debrief) |

**On a phone or tablet:** put a finger anywhere on the street and drag; a joystick appears under it (push to the edge to hurry). Pushing up near a door eases you into it. Or tap a place in the bottom bar to walk there automatically. Tap options to choose; tap Meera's or Vikram's words to finish the text at once.

- **Kaapi Katte** (filter-coffee café): money, people, pricing and launch decisions
- **Jugaad Labs** (co-working): product, team and focus decisions
- **Kaveri Ridge Capital** (seed fund): a lobby decision, then a 3-question partner meeting with Vikram Shetty

All places, funds and people in the game are fictional. Real public places (Koramangala, MG Road, Silk Board) appear only as setting.

### Life mode

**The day.** Morning on the street → one venue and one decision during the day → evening (venues close, go home) → choose an evening activity → sleep. Each night your meters drift down a little, so ignoring them is not free.

**The meters (0–100).**

| Meter | What it means | What moves it |
| --- | --- | --- |
| Social | Friends, family, network, reputation | Calls home, roommates, events; brand-building decisions; skipping people |
| Functional | Body and capacity: sleep, food, health | Cooking, exercise, sleep; extra months of crunch, smoking, late-night work |
| Emotional | Mood, confidence, hope | Wins and MRR growth; low runway, VC rejection, doom-scrolling |

They feed back into the company: Functional below 30 costs morale on every decision, and your average shapes how the partner meeting goes.

**Lifestyle tiers.** Five tiers (Struggling → Hustling → Getting there → Funded → Made it). Your tier follows a target built from MRR, funding and how well you are living; it moves one step a night (two if you are far off), and a morning screen shows what changed. Smoking is tracked as a habit, and the panel warns you once it starts costing Functional each night.

**Chapter 2.** Close the round and the ending offers "Live Chapter 2: the funded life": four more nights with three new dilemmas (your parents visit, you become the bottleneck, your first board meeting) while the villa is built. It ends in a one-year-later epilogue whose verdict depends on your meters. You can skip straight to the debrief instead.

**Burnout.** If Functional or Emotional reaches zero after a night, the run ends in a burnout ending, and Prof. Meera's debrief calls it out.

**Views and graphics.** `V` or the 1P/3P button switches view; both are remembered. **GFX HIGH/LOW** turns off bloom and shadows and lowers resolution for slower phones. With a scooter or better, the go-to bar rides you to far places instead of walking.

### Your own startup (needs live AI)

On the title screen, type what you are building in one line ("A canteen pre-order app for my college"), or tap an example. Prof. Meera greets you with it, and every dilemma is rewritten around your startup: its customers, its product, its first sale, its competitor. Vikram's questions and her debrief are about your business too.

Only the words change. Each option keeps exactly the effects, timing and concept tags of the scripted card it came from, so the balance and the debrief's lessons stay as tuned. The server rejects any rewrite that changes a rupee amount or a percentage the player decides on, and that card falls back to the standard version. Rewrites start the moment you enter Bengaluru, five requests in parallel, in the order you meet the cards. If you open a door before its card is ready, a short "Prof. Meera is fitting this one to your startup…" screen appears, with a button to play the standard version instead. If Gemini declines the idea (not a business, or hateful or illegal), you are told and play the standard story.

### Mentor and voice

Prof. Meera Iyer narrates each dilemma, each outcome, the market news and the debrief; Vikram reads his own questions in a deeper voice. Narration uses the browser's built-in speech (no key, no network) and picks an Indian English voice when the device has one. The **VOICE** button in the top-right mutes it; the choice is remembered. Tap her words to finish the text at once; options appear as soon as the text is done.

### Getting around (Learn mode)

The bar at the bottom has one-tap travel to each venue (the founder walks there for you, or, if you are across the city or driving, you fade straight to the street outside), shows how many dilemmas each place has left, and glows on Kaveri Ridge when your numbers are pitchable.

**Lose:** cash hits zero, or morale hits zero. **Win:** close a seed round at a pre-money above your starting valuation (and above any earlier priced round).

## What's in the box

| Area | Where |
| --- | --- |
| Resources, burn, derived runway and valuation | `src/game/sim.ts` |
| 12 decision cards (5 coffee, 5 co-working, 2 VC lobby) | `src/game/cards.ts` |
| Origins | `src/game/origins.ts` |
| Game state / loop (Zustand) | `src/game/store.ts` |
| AI adapter: scripted provider, live provider (calls `/api/ai`), fallback | `src/ai/adapter.ts` |
| Live prompts and validators (shared by server and dev server) | `src/ai/prompts.ts` |
| AI endpoint: key, limits, request checks | `src/ai/server/handler.ts`, `api/ai.ts` (Vercel) |
| Your-own-startup batching and cache | `src/game/idea.ts` |
| VC house rules (scoring, funding thresholds, hard rules) | `src/ai/vcRules.ts` |
| Scripted content: market events, VC, Professor | `src/ai/mock/*.ts` |
| 3D world: street, buildings, player, NPCs, camera | `src/world/*` |
| Life mode: meters, tiers, nightly rules | `src/game/life.ts`, `src/game/lifeRules.ts` |
| Evening activities | `src/game/evening.ts` |
| Chapter 2 cards | `src/game/cards2.ts` |
| Founder model, vehicles, homes, traffic, home interior | `src/world/founder/`, `src/world/vehicles/`, `src/world/home/`, `src/world/HomePlot.tsx` |
| Lighting, sky, post-processing, graphics setting | `src/world/Atmosphere.tsx`, `src/world/env/`, `src/world/graphics.tsx` |
| UI overlays (Tailwind) | `src/ui/*` |

### The model

- **Runway is derived**, not a counter: `cash / (burn − MRR)`. When MRR covers burn you're *default alive* and runway shows ∞.
- **Valuation is market-implied** from fundamentals (MRR dominates, then product, brand, reach, and market events). If you take a priced angel round, that price becomes a floor your seed has to beat. That's the down-round trap, and Prof. Meera will call it out.
- Each decision advances 0–2 months. Revenue compounds or churns with product quality; cash burns.
- A market event hits every two decisions.

### AI surfaces (strict JSON contracts)

1. **Market event:** `{ headline, body, resourceDelta }`
2. **VC interrogation:** `{ questions, reaction, outcome, valuationDelta }`, plus two optional extension fields, `opener` and `options` (answer choices tagged `data | vision | deflect`). It runs in two phases: questions first (generated from your current state), then the verdict.
3. **Mentor's debrief (Prof. Meera Iyer):** `{ grade, strengths, mistakes: [{ decision, concept, explanation }], closingLine }`

The model writes the words; **the money follows house rules** (`vcRules.ts`). Gemini's verdict is clamped, and a "fund" that would be a down round or below your starting valuation is downgraded to "come back later". This keeps the game fair and teachable whichever provider is running.

## What's mocked vs live

| Surface | Default (no key) | With `GEMINI_API_KEY` on the server |
| --- | --- | --- |
| Market events | Scripted pool of 12, state-conditioned, seeded per run | Gemini, validated and clamped |
| VC questions + answer choices | Scripted question bank of 12 topics, ranked by your weakest numbers | Gemini |
| VC per-answer reactions | Local heuristic (both modes) | Local heuristic |
| VC verdict text | Scripted, assembled from your answers and numbers | Gemini, outcome bounded by house rules |
| Mentor's debrief | Rule engine over your decision log (10+ concepts) | Gemini, falls back to rules |
| Free-text VC answers | Heuristic scoring (numbers, substance, honesty, hype penalty) | Same heuristic for the live reaction; Gemini reads the text for the verdict |
| Your own startup | Not offered | Gemini rewrites the words of every card; effects stay scripted |
| Place keepers ("What's up?") | Scripted replies per place | Gemini in the keeper's persona, built on the server |
| Players at the counter | Live with the shared store (see "Live play"), otherwise AI keepers only | Same |

## Cut (on purpose)

Accounts, saving, character customization beyond origin + name, inventory, music, i18n. Multiplayer is chat and presence only: no shared world state or trading.

## Known rough edges

- **Best on a tablet or laptop.** Phones work in both orientations: drag anywhere on the street for a floating joystick (push to the edge to hurry), or tap a place in the bottom bar. Portrait suits the VC meeting best; in short landscape screens his questions get little room. Touch was tested with emulated iPad and Pixel devices plus one real phone (the owner's).
- **Voice depends on the device.** The game asks the browser to speak; which voice you get (and whether an Indian English one exists) is up to the phone or tablet. Some browsers only allow speech after the first tap, which the title screen provides.
- **Money is shown in rupees, modelled in units.** Cash, burn and MRR use 1 unit = ₹10,000 and valuation uses 1 unit = ₹1 crore, so the balance tuned earlier carries over unchanged.
- **Not photoreal.** The world now uses physically based materials, procedural textures, shadows, fog, bloom and tone mapping, and models with real proportions instead of blocks. It is still a browser game with no downloaded 3D assets: it will not look like a big-studio console game. Getting closer needs scanned or artist-made models and textures, which is a content budget, not a code change.
- **The night street is dusky rather than dark**, so it stays readable.
- **Traffic waits rather than overtakes.** A car stuck behind a parked vehicle or a player standing in the lane waits and honks; it does not drive around. Cars can also squeeze into gaps between buildings.
- **The home street is the heaviest view.** It draws about 470 batches on HIGH and 240–300 on LOW (the rest of the city 50–130), mostly the original street's detailed props and the traffic. Phones and tablets start on LOW, and resolution drops automatically, then graphics switch to LOW, if the frame rate keeps sinking. Merging the original street's meshes and instancing traffic would be the next performance step.
- **Pedestrians are simple figures.** They walk the sidewalks, wait for the signal and step aside for vehicles, but they can clip through bus shelters and lamp posts, and they don't dodge you on foot.
- **Cameras can sit close to walls in tight spots.** The view pulls in when a building is in the way.
- **Bundle is ~1.8 MB (~545 KB gzipped)** (three.js, drei, post-processing), not code-split.
- **Sound is minimal:** narration, plus horn, engine hum and bumps while driving. No music.
- **Balance has been simulated, not playtested.** A headless sim of 12,000 runs with life mode on: random play gets funded ~22% (Student) / ~34% (Ex-Big Tech), thoughtful play ~80% / ~72%, "take the money, hype the pitch, smoke and scroll" ~10% / ~15%. Burnout hits about 1% of random Students and 11–18% of the naive players; thoughtful players never burn out in the sim. Of funded runs, thoughtful play reaches a finished villa about 95% (Student) / 57% (Ex-Big Tech) of the time.
- **Where the time goes.** Each decision is about 48 words of setup, 51 words of options and 24 words of outcome: roughly 40–55 seconds with narration. Walking is a few seconds with the go-to bar. The partner meeting is 2–3 minutes and the debrief 2–3 minutes.
- **Live AI was tested on the deployed site with real Gemini** (through OpenRouter): 75 card rewrites across three ideas, all keeping their numbers, plus a full playthrough where every live feature answered. Failure paths (refused ideas, number changes, malformed answers, outages, rate limits, the daily cap, a bad key, no credit, a retired model) were tested against stand-in servers. The direct Google key path was tested only against a stand-in.
- **Rewritten titles are sometimes unchanged.** Gemini occasionally keeps a card's original title (for example "The Angel at the Corner Table") while rewriting the story under it.
- Card content is fixed: 12 cards, each seen at most once per run. Replays reuse the same cards, with different market events, VC question order and outcomes.
- Dev builds expose `window.__game` / `window.__player` for automated playtesting (stripped from production builds).

## Next steps for the owner (all doable from a tablet)

1. **Code is on GitHub** at `deoraparam714-creator/founder-valley`.
2. **Share it.** The claude.ai artifact link works today, in scripted mode. For your own public URL with live AI, deploy to Vercel with `GEMINI_API_KEY` (see "Live AI with Gemini"). Netlify or any static host works too, but in scripted mode only. The free tiers are enough.
3. **Playtest with 5 Indian students and 5 founders.** Watch where they hesitate, which dilemmas they skip, and whether they understand the debrief. Note the voice they hear on their device.
4. **Protect the credit.** In Google Cloud Console, restrict the key to the Generative Language API, set a requests-per-day quota and a budget alert. Then play one run with your own startup and send Claude anything that reads oddly, so the prompts can be tuned.
5. **Keep iterating with Claude Code** (claude.ai/code works in a tablet browser): more dilemmas, more Indian scenarios, a Hindi or Kannada option.

# Founder Valley

A 3D founder-life sim. It's structured like an open-world street game, but there's no crime: the only way to die is running out of runway.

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

Without a key the game runs on scripted AI and is complete. With a Gemini key it writes market news, the investor meeting and Prof. Meera's debrief live, and it unlocks **Your own startup** (below).

**The key never goes to the browser.** The game calls its own endpoint, `/api/ai`, and only that server code holds the key. On Vercel the endpoint is `api/ai.ts`, an Edge Function. Locally the Vite dev server runs the same code.

### On Vercel (recommended, works from a tablet browser)

1. Sign in at vercel.com with GitHub. Choose **Add New → Project** and import `founder-valley`. The build settings come from `vercel.json`.
2. Before you click Deploy, open **Environment Variables** and add `GEMINI_API_KEY` with your key. Optional: `GEMINI_MODEL` (default `gemini-2.5-flash`) and the limits below.
3. Deploy and open the link. The title screen shows **● Gemini · gemini-2.5-flash** and a **Your own startup** field. If it says Scripted AI, the key is missing. If you add or change a variable after deploying, redeploy (Deployments → ⋯ → Redeploy), because variables apply to new deployments only.

Never name the variable `VITE_GEMINI_KEY`: anything starting with `VITE_` is copied into the game's files. The build now stops with an error if that old name is set.

### Locally

```bash
cp .env.example .env.local   # then put your key after GEMINI_API_KEY=
npm run dev
```

### What protects your credit

- **Same-site only.** The endpoint only answers requests from the page the game is served from (or `AI_ALLOWED_ORIGINS`).
- **No free chatbot.** The browser never sends prompt text, only game data. The server builds every prompt itself, for five fixed purposes, with a cap on answer length. That makes the endpoint useless for anything except playing the game.
- **Rate limits.** Per visitor: `AI_IP_PER_MINUTE` (default 30) and `AI_IP_PER_DAY` (default 600, high enough for a classroom behind one school network). For everyone together: `AI_DAILY_CAP` (default 6,000 calls a day). Visitors are counted by a hashed IP address. Without a shared store, each Vercel server keeps its own count, so treat these as best-effort. Add a free Upstash Redis database (Vercel's Upstash integration, or `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`) to make them exact.
- **The hard stop is on Google's side.** In Google Cloud Console, restrict the API key to the Generative Language API, lower its requests-per-day quota, and set a budget alert under Billing. Nothing in this code can spend past a Google quota.

### Cost

These are estimates from Gemini 2.5 Flash list prices; check the current price list. A standard playthrough makes about 8–10 calls, roughly ₹1.5–2 ($0.02). A first playthrough with **Your own startup** adds five card rewrites, about ₹4 ($0.05) in all. Replays of the same idea on the same device reuse the rewrites for free. At the default daily cap the most it can spend is roughly $20–25 a day.

Every call has a timeout, server-side JSON validation and a **fallback to the scripted provider** for that surface, so a bad key, a quota hit, an outage or malformed JSON never breaks a run.

## How to play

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

### Getting around

The bar at the bottom has one-tap travel to each venue (the founder walks there for you), shows how many dilemmas each place has left, and glows on Kaveri Ridge when your numbers are pitchable.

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

## Cut (on purpose)

Multiplayer, accounts, backend, saving, character customization beyond origin + name, multiple streets, free driving (vehicles are ridden on autopilot), inventory, audio, i18n.

## Known rough edges

- **Best on a tablet or laptop.** Phones work in both orientations: drag anywhere on the street for a floating joystick (push to the edge to hurry), or tap a place in the bottom bar. Portrait suits the VC meeting best; in short landscape screens his questions get little room. Touch was tested with emulated iPad and Pixel devices plus one real phone (the owner's).
- **Voice depends on the device.** The game asks the browser to speak; which voice you get (and whether an Indian English one exists) is up to the phone or tablet. Some browsers only allow speech after the first tap, which the title screen provides.
- **Money is shown in rupees, modelled in units.** Cash, burn and MRR use 1 unit = ₹10,000 and valuation uses 1 unit = ₹1 crore, so the balance tuned earlier carries over unchanged.
- **Not photoreal.** The world now uses physically based materials, procedural textures, shadows, fog, bloom and tone mapping, and models with real proportions instead of blocks. It is still a browser game with no downloaded 3D assets: it will not look like a big-studio console game. Getting closer needs scanned or artist-made models and textures, which is a content budget, not a code change.
- **The night street is dusky rather than dark**, so it stays readable.
- **Traffic can still pass close to the camera** for a moment near the road.
- **The touch joystick hint stays visible while riding.**
- **Third-person camera has a fixed angle.** It eases and looks ahead, but you can't orbit. First person gives you free look.
- **Bundle is ~1.8 MB (~545 KB gzipped)** (three.js, drei, post-processing), not code-split.
- **No music or sound effects**, only narration.
- **Balance has been simulated, not playtested.** A headless sim of 12,000 runs with life mode on: random play gets funded ~22% (Student) / ~34% (Ex-Big Tech), thoughtful play ~80% / ~72%, "take the money, hype the pitch, smoke and scroll" ~10% / ~15%. Burnout hits about 1% of random Students and 11–18% of the naive players; thoughtful players never burn out in the sim. Of funded runs, thoughtful play reaches a finished villa about 95% (Student) / 57% (Ex-Big Tech) of the time.
- **Where the time goes.** Each decision is about 48 words of setup, 51 words of options and 24 words of outcome: roughly 40–55 seconds with narration. Walking is a few seconds with the go-to bar. The partner meeting is 2–3 minutes and the debrief 2–3 minutes.
- **Not yet run against real Gemini.** No key was available while building. The whole live path (browser → `/api/ai` → request checks → limits → prompt → validation → game) was tested against a stand-in server that answers in Gemini's exact response format, including refusals, rewrites that change a number, malformed answers, outages, rate limits and the daily cap. The prompts themselves still need tuning against real Gemini output. Expect some rewritten cards to be rejected by the number check at first, which only means those cards play in their standard version.
- **Not yet deployed to Vercel.** The endpoint was bundled the way Edge Functions are and run with standard web requests, but not on Vercel itself.
- Card content is fixed: 12 cards, each seen at most once per run. Replays reuse the same cards, with different market events, VC question order and outcomes.
- Dev builds expose `window.__game` / `window.__player` for automated playtesting (stripped from production builds).

## Next steps for the owner (all doable from a tablet)

1. **Code is on GitHub** at `deoraparam714-creator/founder-valley`.
2. **Share it.** The claude.ai artifact link works today, in scripted mode. For your own public URL with live AI, deploy to Vercel with `GEMINI_API_KEY` (see "Live AI with Gemini"). Netlify or any static host works too, but in scripted mode only. The free tiers are enough.
3. **Playtest with 5 Indian students and 5 founders.** Watch where they hesitate, which dilemmas they skip, and whether they understand the debrief. Note the voice they hear on their device.
4. **Protect the credit.** In Google Cloud Console, restrict the key to the Generative Language API, set a requests-per-day quota and a budget alert. Then play one run with your own startup and send Claude anything that reads oddly, so the prompts can be tuned.
5. **Keep iterating with Claude Code** (claude.ai/code works in a tablet browser): more dilemmas, more Indian scenarios, a Hindi or Kannada option.

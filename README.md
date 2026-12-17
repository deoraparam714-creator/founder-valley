# Founder Valley

A 3D founder-life sim. It's structured like an open-world street game, but there's no crime: the only way to die is running out of runway.

Set in **Bengaluru**. You create a founder (an Engineering Student in the hostel, or an Ex-Big Tech Engineer who just quit) and walk a stylized Koramangala street at dusk, past auto-rickshaws and a chai cart. Your mentor, **Prof. Meera Iyer**, pops up story-mode style and reads every dilemma aloud. You make the call, then survive a partner meeting with **Vikram Shetty of Kaveri Ridge Capital**, who quotes your actual numbers back at you. At the end, Prof. Meera reviews every decision you made against real startup frameworks. Money is in rupees (lakh and crore). A run takes about 10–14 minutes with narration.

Plays on a laptop (keyboard), a tablet or a phone (touch).

> Evaluation prototype built in one session. It exists to prove the feel, not to be the final architecture.

## Run it

```bash
npm install && npm run dev
```

Open the URL Vite prints (default http://localhost:5173). Works on laptops/desktops (keyboard) and on phones and tablets (touch joystick). No API keys needed.

## Enable Gemini (optional)

```bash
cp .env.example .env.local
# edit .env.local:
VITE_GEMINI_KEY=your-key-here
# optional, defaults to gemini-2.5-flash
VITE_GEMINI_MODEL=gemini-2.5-flash
```

Restart `npm run dev`. The HUD badge switches from **SCRIPTED AI** to **GEMINI · <model>**.

> ⚠️ For the prototype, Gemini is called **directly from the browser**, so the key ships in the client bundle. Before anything public, move `GeminiProvider.call()` in `src/ai/adapter.ts` behind a server endpoint.

Every Gemini call has an **8s timeout**, **strict JSON validation**, and a **fallback to the scripted provider** for that surface, so a bad key, an outage or malformed JSON never breaks a run. This was tested with an invalid key: every surface fell back and the run completed.

## How to play

| Key | Action |
| --- | --- |
| `W A S D` / arrows | Walk |
| `Shift` | Hurry |
| Walk into a glowing door | Enter a venue |
| `1`–`4` | Choose a card option / VC answer |
| `Enter` | Continue |
| `Space` / click | Skip dialogue typing in the VC meeting |
| `R` | Play again (on the debrief) |

**On a phone or tablet:** put a finger anywhere on the street and drag; a joystick appears under it (push to the edge to hurry). Pushing up near a door eases you into it. Or tap a place in the bottom bar to walk there automatically. Tap options to choose; tap Meera's or Vikram's words to finish the text at once.

- **Kaapi Katte** (filter-coffee café): money, people, pricing and launch decisions
- **Jugaad Labs** (co-working): product, team and focus decisions
- **Kaveri Ridge Capital** (seed fund): a lobby decision, then a 3-question partner meeting with Vikram Shetty

All places, funds and people in the game are fictional. Real public places (Koramangala, MG Road, Silk Board) appear only as setting.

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
| AI adapter: interface, Mock + Gemini providers, fallback | `src/ai/adapter.ts` |
| VC house rules (scoring, funding thresholds, hard rules) | `src/ai/vcRules.ts` |
| Scripted content: market events, VC, Professor | `src/ai/mock/*.ts` |
| 3D world: street, buildings, player, NPCs, camera | `src/world/*` |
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

| Surface | Default (no key) | With `VITE_GEMINI_KEY` |
| --- | --- | --- |
| Market events | Scripted pool of 12, state-conditioned, seeded per run | Gemini, validated and clamped |
| VC questions + answer choices | Scripted question bank of 12 topics, ranked by your weakest numbers | Gemini |
| VC per-answer reactions | Local heuristic (both modes) | Local heuristic |
| VC verdict text | Scripted, assembled from your answers and numbers | Gemini, outcome bounded by house rules |
| Mentor's debrief | Rule engine over your decision log (10+ concepts) | Gemini, falls back to rules |
| Free-text VC answers | Heuristic scoring (numbers, substance, honesty, hype penalty) | Same heuristic for the live reaction; Gemini reads the text for the verdict |

## Cut (on purpose)

Multiplayer, accounts, backend, saving, character customization beyond origin + name, multiple streets, crowds, vehicles, inventory, audio, i18n.

## Known rough edges

- **Best on a tablet or laptop.** Phones work in both orientations: drag anywhere on the street for a floating joystick (push to the edge to hurry), or tap a place in the bottom bar. Portrait suits the VC meeting best; in short landscape screens his questions get little room. Touch was tested with emulated iPad and Pixel devices plus one real phone (the owner's).
- **Voice depends on the device.** The game asks the browser to speak; which voice you get (and whether an Indian English one exists) is up to the phone or tablet. Some browsers only allow speech after the first tap, which the title screen provides.
- **Money is shown in rupees, modelled in units.** Cash, burn and MRR use 1 unit = ₹10,000 and valuation uses 1 unit = ₹1 crore, so the balance tuned earlier carries over unchanged.
- **Third-person camera has a fixed angle.** It eases and looks ahead, but you can't orbit. That was a deliberate choice for readability and stability.
- **Bundle is ~1.4 MB** (three.js + drei), not code-split.
- **No music or sound effects**, only narration.
- **Balance has been simulated, not playtested.** A headless sim of 12,000 runs: random play wins ~22% (Student) / ~37% (Ex-Big Tech), thoughtful play ~77% / ~70%, "take the money and hype the pitch" ~8% / ~17%. Average run is ~9 decisions.
- **Where the time goes.** Each decision is about 48 words of setup, 51 words of options and 24 words of outcome: roughly 40–55 seconds with narration. Walking is a few seconds with the go-to bar. The partner meeting is 2–3 minutes and the debrief 2–3 minutes.
- **Gemini's live path was tested only for its failure mode** (invalid key → fallback). No real key was available in the build environment, so the prompts are written to the contracts but not tuned against live output.
- Card content is fixed: 12 cards, each seen at most once per run. Replays reuse the same cards, with different market events, VC question order and outcomes.
- Dev builds expose `window.__game` / `window.__player` for automated playtesting (stripped from production builds).

## Next steps for the owner (all doable from a tablet)

1. **Put the code on GitHub.** Create an empty repo (github.com/new, no README), give the Claude GitHub App access, and ask Claude Code to push. The commit is ready.
2. **Share it.** The claude.ai artifact link works today (share it from the artifact page). For a public URL of your own, import the GitHub repo into Vercel or Netlify from the browser: framework Vite, build `npm run build`, output `dist`. Free tiers are enough.
3. **Playtest with 5 Indian students and 5 founders.** Watch where they hesitate, which dilemmas they skip, and whether they understand the debrief. Note the voice they hear on their device.
4. **Decide on live AI later.** Gemini needs a server-side proxy before a public launch (the key must not live in the browser). The scripted version is enough for playtests.
5. **Keep iterating with Claude Code** (claude.ai/code works in a tablet browser): more dilemmas, more Indian scenarios, a Hindi or Kannada option.

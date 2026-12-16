# Founder Valley

A 3D founder-life sim. It's structured like an open-world street game, but there's no crime: the only way to die is running out of runway.

You create a founder (College Student or Techy) and walk a stylized Silicon Valley street at dusk. You enter three venues, face real startup dilemmas, and survive a partner meeting with a VC who quotes your actual numbers back at you. At the end, a professor reviews every decision you made against real startup frameworks. A run takes 5–8 minutes.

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

**On a phone or tablet:** put a finger anywhere on the street and drag; a joystick appears under it (push to the edge to hurry). Pushing up near a door eases you into it. Tap options to choose, tap Margot's words to skip her typing.

- **Runway Roasters** (coffee shop): money, people, pricing and launch decisions
- **The Garage** (co-working): product, team and focus decisions
- **Sandhill & Partners** (VC): a lobby decision, then a 3-question partner meeting with Margot Vance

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
- **Valuation is market-implied** from fundamentals (MRR dominates, then product, brand, reach, and market events). If you take a priced angel round, that price becomes a floor your seed has to beat. That's the down-round trap, and the Professor will call it out.
- Each decision advances 0–2 months. Revenue compounds or churns with product quality; cash burns.
- A market event hits every two decisions.

### AI surfaces (strict JSON contracts)

1. **Market event:** `{ headline, body, resourceDelta }`
2. **VC interrogation:** `{ questions, reaction, outcome, valuationDelta }`, plus two optional extension fields, `opener` and `options` (answer choices tagged `data | vision | deflect`). It runs in two phases: questions first (generated from your current state), then the verdict.
3. **Professor's debrief:** `{ grade, strengths, mistakes: [{ decision, concept, explanation }], closingLine }`

The model writes the words; **the money follows house rules** (`vcRules.ts`). Gemini's verdict is clamped, and a "fund" that would be a down round or below your starting valuation is downgraded to "come back later". This keeps the game fair and teachable whichever provider is running.

## What's mocked vs live

| Surface | Default (no key) | With `VITE_GEMINI_KEY` |
| --- | --- | --- |
| Market events | Scripted pool of 12, state-conditioned, seeded per run | Gemini, validated and clamped |
| VC questions + answer choices | Scripted question bank of 12 topics, ranked by your weakest numbers | Gemini |
| VC per-answer reactions | Local heuristic (both modes) | Local heuristic |
| VC verdict text | Scripted, assembled from your answers and numbers | Gemini, outcome bounded by house rules |
| Professor's debrief | Rule engine over your decision log (10+ concepts) | Gemini, falls back to rules |
| Free-text VC answers | Heuristic scoring (numbers, substance, honesty, hype penalty) | Same heuristic for the live reaction; Gemini reads the text for the verdict |

## Cut (on purpose)

Multiplayer, accounts, backend, saving, character customization beyond origin + name, multiple streets, crowds, vehicles, inventory, audio, i18n.

## Known rough edges

- **Best on a laptop or tablet.** Phones work in both orientations: drag anywhere on the street for a floating joystick (push to the edge to hurry), tap to choose. Portrait suits the VC meeting best; in short landscape screens her questions get little room. Touch was tested with emulated phones, not a physical device.
- **Third-person camera has a fixed angle.** It eases and looks ahead, but you can't orbit. That was a deliberate choice for readability and stability.
- **Bundle is ~1.4 MB** (three.js + drei), not code-split.
- **No audio**, so there's no mute toggle.
- **Balance has been simulated, not playtested.** A headless sim of 12,000 runs: random play wins ~17–27%, thoughtful play ~50–73%, "take the money and hype the pitch" ~5–12%. Average run is ~9 decisions.
- **Gemini's live path was tested only for its failure mode** (invalid key → fallback). No real key was available in the build environment, so the prompts are written to the contracts but not tuned against live output.
- Card content is fixed: 12 cards, each seen at most once per run. Replays reuse the same cards, with different market events, VC question order and outcomes.
- Dev builds expose `window.__game` / `window.__player` for automated playtesting (stripped from production builds).

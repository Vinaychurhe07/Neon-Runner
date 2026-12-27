# Neon Runner

A skill-based 2D HTML5 Canvas endless runner with layered parallax districts, fixed-step physics, procedural Web Audio synthesis, progression unlocks, and a replay-validated Express leaderboard.

> **Audit note:** This workspace began as a fresh React + Vite + TypeScript + Express template with no prior `style.css` or `game.js`. Neon Runner is built as a standalone modular HTML5 Canvas engine under `src/game/` with zero heavy third-party game frameworks.

## Controls

| Action | Default Keys | Mobile / Touch |
| :--- | :--- | :--- |
| Jump / Double Jump | `Space`, `W`, `Up Arrow` | `JUMP` button or swipe up |
| Slide / Fast-fall | `S`, `Down Arrow` | `SLIDE` button or swipe down |
| Dash (invulnerable burst) | `Shift`, `X` | `DASH` button |
| Shield (absorbs 1 hit) | `E` | `SHIELD` button |
| Pause / Resume | `P`, `Escape` | Top-right Pause icon |
| Mute / Unmute | `M` | Top-right Audio icon |
| Restart after crash | `R`, `Enter`, `Space` | `Play Again` button |

All key bindings, audio volumes, reduced motion, and camera shake preferences can be customized in **Settings & Controls**.

## Architecture

- `src/game/types.ts` — Shared types, district palettes, physics constants, and defaults.
- `src/game/rng.ts` — Deterministic `mulberry32` PRNG shared by client & server.
- `src/game/patterns.ts` — Physics-validated obstacle pattern generator (spikes, overhead gates, gaps, hover drones, platforms, laser corridors) with guaranteed reaction & recovery gaps.
- `src/game/simulation.ts` — Pure fixed-timestep simulation (`1/60s`, coyote time, jump buffering, variable jump height, squash-and-stretch, hitstop). Zero DOM dependencies so it runs identically in browsers, tests, and the server.
- `src/game/replay.ts` — Server-side replay verifier that re-runs the deterministic simulation from a server-issued seed + recorded input events.
- `src/game/renderer.ts` — Procedural 2D Canvas renderer with seamless district blending (`Harbor Rooftops`, `Foundry District`, `Cloudline Skyway`), expressive animated runner **KAI**, flowing scarf physics, traffic streaks, and pooled zero-GC particles.
- `src/game/audio.ts` — Web Audio synthesizer unlocked on user gesture with separate SFX & Music volume buses.
- `src/game/progression.ts` — Career missions, UTC-seeded daily goals, 8 achievements, and 5 coin/achievement cosmetic palettes (no pay-to-win).
- `src/game/storage.ts` — Safe `localStorage` persistence wrapper with in-memory fallback when browser storage is blocked.
- `src/game/adapters.ts` — Isolated platform adapter contract (`standalone`, ready for separate future CrazyGames/Poki builds without external calls in standalone mode).
- `server.ts` — Express server providing HMAC-signed single-use run sessions, rate limits, nonce deduplication, nickname validation, replay-verified leaderboard storage (`data/leaderboard.json`), and Daily / Weekly / All-Time rankings.
- `src/components/` — World-matched React Game Shell (`TitleOverlay`, `PlayingHud`, `PauseModal`, `GameOverModal`, `SettingsModal`, `GarageModal`, `LeaderboardModal`).

## Running Locally on Windows (VS Code)

1. Install **Node.js 22 LTS** from https://nodejs.org and **VS Code**.
2. Open the project folder in VS Code, then open the integrated terminal (`Ctrl + \``).
3. Install dependencies:
   ```powershell
   npm install
   ```
4. Run unit tests:
   ```powershell
   npx tsx --test src/game/rules.test.ts
   ```
5. Start the development server (game + replay-validated leaderboard API):
   ```powershell
   npm run dev
   ```
6. Open `http://localhost:3000` in Chrome, Edge, or Firefox.

### Optional Environment Variables

Copy `.env.example` to `.env` if you deploy publicly:
- `SESSION_SECRET`: Long random string for HMAC session signing (falls back to an ephemeral in-memory secret if omitted).
- `PORT`: Server port (defaults to `3000`).

## Online Rankings, Privacy & Offline Mode

- Only scores you explicitly submit from the Game Over screen are sent to `/api/leaderboard/submit`, along with your chosen public nickname (2–18 chars) and input event stream.
- No passwords, emails, or real names are collected.
- The server never trusts client-reported scores; it re-simulates the run deterministically using the server-issued seed and rejects mismatches, duplicate session tokens, or expired sessions.
- If the backend is unreachable (for example on a static-only host), the game automatically runs offline and clearly labels **Local Best** separately from **Online Rankings**.

## Publishing Checklist (CrazyGames / Poki)

Before submitting to any portal:
1. Read the current official CrazyGames and Poki developer documentation independently for SDK lifecycle, storage, and external-request policies.
2. Create separate portal adapter implementations extending `PlatformAdapter` in `src/game/adapters.ts` — do **not** assume external leaderboard requests are allowed inside portal iframes.
3. Capture clean 16:9 screenshots (Title, Rooftops run, Foundry District, Skyway, Mobile view) and a 20–30 second gameplay clip.
4. Confirm zero console errors across Chrome, Edge, Safari, and mobile touch browsers.
5. Approval, featuring, and ad revenue depend entirely on portal review and player retention.

## Licenses

All game code, vector graphics, and synthesized Web Audio sound effects in this project are original. Google Fonts (`Barlow Condensed`, `DM Sans`, `JetBrains Mono`) are licensed under the SIL Open Font License.

## Portfolio & LinkedIn Post Draft

> I built **Neon Runner**, a skill-based 2D endless runner in TypeScript, HTML5 Canvas, and Express as a learning project in game engineering and anti-cheat validation.
>
> Key things I implemented and learned:
> - Fixed-timestep physics (`1/60s`) with coyote time, jump buffering, double jump, slide fast-fall, dash, and shield cooldowns.
> - A deterministic seeded obstacle generator validated against jump arcs and max-speed reaction time.
> - Original procedural Web Audio synth music and effects with separate volume controls and reduced-motion accessibility.
> - An Express leaderboard backend that re-simulates each run's input events server-side instead of trusting client scores.
>
> *(Attach a 20s clip showing a jump/slide combo, district transition, and crash/retry flow. Link the live demo and GitHub repo.)*

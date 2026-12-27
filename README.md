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
- `src/game/adapters.ts` — Isolated platform adapter layer (`StandaloneAdapter`, `CrazyGamesAdapter` v3, and `PokiAdapter` v2).
- `vite.portal.ts`, `vite.config.web.ts`, `vite.config.crazygames.ts`, `vite.config.poki.ts` — Separate production Vite configs for the Web Demo, CrazyGames, and Poki builds.
- `server.ts` — Standalone Express server providing HMAC-signed single-use run sessions, rate limits, nonce deduplication, nickname validation, replay-verified leaderboard storage (`data/leaderboard.json`), and Daily / Weekly / All-Time rankings.
- `src/components/` — World-matched React Game Shell (`TitleOverlay`, `PlayingHud`, `PauseModal`, `GameOverModal`, `SettingsModal`, `GarageModal`, `LeaderboardModal`).

## Running Locally on Windows (VS Code)

1. Install **Node.js 22 LTS** from https://nodejs.org and **VS Code**.
2. Open the project folder in VS Code, then open the integrated terminal (`Ctrl + \``).
3. Install dependencies:
   ```powershell
   npm install
   ```
4. Run unit tests (physics, fairness, replay validator, daily missions, and platform adapters):
   ```powershell
   npx tsx --test src/game/rules.test.ts
   ```
5. Type-check the project:
   ```powershell
   npm run lint
   ```
6. Start the development server (game + replay-validated Express leaderboard API):
   ```powershell
   npm run dev
   ```
7. Open `http://localhost:3000` in Chrome, Edge, or Firefox.

### Optional Environment Variables (Standalone Server Only)

Copy `.env.example` to `.env` if you deploy the standalone Express server publicly:
- `SESSION_SECRET`: Long random string for HMAC session signing (falls back to an ephemeral in-memory secret if omitted).
- `PORT`: Server port (defaults to `3000`).

> Never place `SESSION_SECRET` or any API keys in `VITE_*` variables or client builds.

## Building All Three Production Targets on Windows

Each command outputs a standalone static bundle with `index.html` at the root and relative asset paths (`base: './'`):

```powershell
# 1. Standalone Web Demo (no portal SDK; enables Express leaderboard when backend is available)
npm run build:web

# 2. CrazyGames HTML5 SDK v3 build (strips Google Fonts; disables external leaderboard calls)
npm run build:crazygames

# 3. Poki HTML5 SDK v2 build (strips Google Fonts; disables external leaderboard calls)
npm run build:poki
```

Output folders:
- `dist/web/` — Web Demo (`index.html`, `favicon.ico`, `assets/`)
- `dist/crazygames/` — CrazyGames upload bundle (`index.html`, `favicon.ico`, `assets/`)
- `dist/poki/` — Poki upload bundle (`index.html`, `favicon.ico`, `assets/`)

To build the default Cloud Run / full-stack bundle (`dist/`), keep using:
```powershell
npm run build
npm start
```

### Packaging for Upload (Windows PowerShell)

Create `.zip` archives with `index.html` at the **root** of the archive (not nested inside an extra folder):

```powershell
Compress-Archive -Path dist/crazygames/* -DestinationPath neon-runner-crazygames.zip -Force
Compress-Archive -Path dist/poki/* -DestinationPath neon-runner-poki.zip -Force
```

## Platform SDK Behavior Summary

| Feature | Web Demo (`dist/web`) | CrazyGames (`dist/crazygames`) | Poki (`dist/poki`) |
| :--- | :--- | :--- | :--- |
| SDK Script Included | None | `crazygames-sdk-v3.js` only | `poki-sdk.js` only |
| Google Fonts Requests | Kept (Web Demo) | Removed (system font fallbacks) | Removed (system font fallbacks) |
| External Leaderboard Requests | Enabled (`/api/leaderboard/*`) | Disabled (including session prefetch) | Disabled (including session prefetch) |
| Local Saves & Daily Missions | Enabled (`localStorage` + fallback) | Enabled (`localStorage` + fallback) | Enabled (`localStorage` + fallback) |
| Ads / Audio Suspend | Disabled | `requestAd('midgame' / 'rewarded')` | `commercialBreak` / `rewardedBreak` |
| Duplicate Reward Protection | N/A | Single-claim key lock per run | Single-claim key lock per run |

- **CrazyGames SDK v3**: Initializes safely inside `CrazyGamesAdapter.init()`, calls `gameplayStart` / `gameplayStop` idempotently on play, pause, resume, game over, and title return, triggers `happytime` sparingly on meaningful new personal bests, and stays playable without ads for Basic Launch or if an adblocker blocks the SDK.
- **Poki SDK v2**: Calls `PokiSDK.init()`, fires `gameLoadingFinished()` once initialized, calls `gameplayStart` / `gameplayStop`, prepares `commercialBreak()` every 3rd retry, offers an optional single-claim rewarded ad (`+25` coins) on Game Over only when SDK ads are active, pauses audio and simulation during ads, and fails softly if the SDK errors.

## Online Rankings, Privacy & Offline Mode (Standalone Web Demo)

- Only scores you explicitly submit from the Game Over screen are sent to `/api/leaderboard/submit`, along with your chosen public nickname (2–18 chars) and input event stream.
- No passwords, emails, or real names are collected.
- The server never trusts client-reported scores; it re-simulates the run deterministically using the server-issued seed and rejects mismatches, duplicate session tokens, or expired sessions.
- If the backend is unreachable (for example on a static-only host), the game automatically runs offline and clearly labels **Local Best** separately from **Online Rankings**.

## Publishing Status & Portal Checklist

> **Important:** Building these packages prepares the technical integration only — it does **not** guarantee or imply acceptance by CrazyGames or Poki.

Before submitting:
1. Test the exact built zip locally and inside each portal's official preview / QA tool.
2. Confirm zero console errors across Chrome, Edge, Safari, and mobile touch browsers.
3. Capture clean 16:9 screenshots and a short gameplay clip showing movement, district transitions, and pause/retry.
4. Double-check the current official CrazyGames and Poki developer policies for storage, audio, ads, and UI before clicking submit.

## Credits & Licenses

**Game developer · Vinay Churhe**

All game code, vector graphics, and synthesized Web Audio sound effects in this project are original. In the standalone Web Demo, Google Fonts (`Barlow Condensed`, `DM Sans`, `JetBrains Mono`) are licensed under the SIL Open Font License; portal builds (`crazygames` and `poki`) remove external Google Fonts requests and use local system font fallbacks.

## Portfolio & LinkedIn Post Draft

> I built **Neon Runner**, a skill-based 2D endless runner in TypeScript, HTML5 Canvas, and Express as a learning project in game engineering and anti-cheat validation.
>
> Key things I implemented and learned:
> - Fixed-timestep physics (`1/60s`) with coyote time, jump buffering, double jump, slide fast-fall, dash, and shield cooldowns.
> - A deterministic seeded obstacle generator validated against jump arcs and max-speed reaction time.
> - Original procedural Web Audio synth music and effects with separate volume controls and reduced-motion accessibility.
> - Separate production build pipelines for Web Demo, CrazyGames (SDK v3), and Poki (SDK v2) behind a clean adapter architecture.
> - An Express leaderboard backend that re-simulates each run's input events server-side instead of trusting client scores.
>
> *(Attach a 20s clip showing a jump/slide combo, district transition, and crash/retry flow. Link the live demo and GitHub repo.)*

import test from 'node:test';
import assert from 'node:assert/strict';
import { CrazyGamesAdapter, PokiAdapter, StandaloneAdapter } from './adapters';
import { computeMinSafeGap, computeSingleJumpReach, generateNextPattern, getDistrictForMeters } from './patterns';
import {
  applyRunToProgress,
  DAILY_SWEEP_BONUS_COINS,
  DAILY_SWEEP_FLAG,
  generateDailyMissions,
  getDailyGoals,
  getDailyResetCountdown,
  purchaseOrEquipSkin,
} from './progression';
import { verifyReplay } from './replay';
import { createSeededRng } from './rng';
import { createSimulation, getPlayerHurtbox, stepSimulation, type SimEvent } from './simulation';
import { createInitialProgress } from './storage';
import { PHYSICS, type PlayerAction, type ReplayInputEvent, type RunSummary } from './types';

test('opening runway survives first 2.5 seconds with zero input', () => {
  const sim = createSimulation(42);
  const events: SimEvent[] = [];
  for (let i = 0; i < 150; i++) {
    stepSimulation(sim, PHYSICS.FIXED_DT, [], events);
  }
  assert.equal(sim.alive, true);
  assert.ok(sim.distanceMeters > 45);
});

test('jump, double jump, and slide hurtbox physics work accurately', () => {
  const sim = createSimulation(101);
  const events: SimEvent[] = [];

  // Standing hurtbox height
  const standBox = getPlayerHurtbox(sim);
  assert.ok(standBox.h >= 60);

  // Slide reduces hurtbox beneath overhead gate clearance (gate bottom = -48)
  stepSimulation(sim, PHYSICS.FIXED_DT, ['slide'], events);
  const slideBox = getPlayerHurtbox(sim);
  assert.ok(slideBox.h < 42, `Expected slide hurtbox < 42px, got ${slideBox.h}`);

  // Clear slide then jump + double jump
  sim.slideTimer = 0;
  stepSimulation(sim, PHYSICS.FIXED_DT, ['jump'], events);
  assert.equal(sim.grounded, false);
  assert.equal(sim.jumpsLeft, 1);
  assert.ok(sim.vy < -700);

  // Step a few ticks in air and double jump
  for (let i = 0; i < 12; i++) stepSimulation(sim, PHYSICS.FIXED_DT, [], events);
  stepSimulation(sim, PHYSICS.FIXED_DT, ['jump'], events);
  assert.equal(sim.jumpsLeft, 0);
  assert.ok(events.some((e) => e.type === 'doubleJump'));
});

test('dash activates cooldown and shield blocks a hazard collision', () => {
  const sim = createSimulation(202);
  const events: SimEvent[] = [];

  stepSimulation(sim, PHYSICS.FIXED_DT, ['dash'], events);
  assert.ok(sim.dashTimer > 0);
  assert.ok(sim.dashCooldown > 2.5);
  assert.ok(sim.recoveryInvuln >= sim.dashTimer);

  // Wait out dash recovery & activate shield right in front of a spike
  sim.dashTimer = 0;
  sim.recoveryInvuln = 0;
  stepSimulation(sim, PHYSICS.FIXED_DT, ['shield'], events);
  assert.ok(sim.shieldTimer > 5);

  sim.obstacles.push({
    id: 9999,
    kind: 'spike',
    x: sim.worldX + PHYSICS.PLAYER_X + 6,
    y: -48,
    w: 44,
    h: 48,
    baseY: -48,
    phase: 0,
    amp: 0,
    passed: false,
    nearMissed: false,
    warned: false,
  });

  stepSimulation(sim, PHYSICS.FIXED_DT, [], events);
  assert.equal(sim.alive, true, 'Shield must absorb the first collision');
  assert.equal(sim.shieldHitsBlocked, 1);
  assert.equal(sim.shieldTimer, 0);
  assert.ok(events.some((e) => e.type === 'shieldBreak'));
});

test('pattern spacing obeys minimum reaction gap and reachable jump widths at max speed', () => {
  const rng = createSeededRng(777);
  let obId = 1;
  let coinId = 1;
  let cursorX = 1400;
  const maxSpeed = PHYSICS.MAX_SPEED;
  const minSafe = computeMinSafeGap(maxSpeed);
  const maxReach = computeSingleJumpReach(maxSpeed);

  for (let i = 0; i < 60; i++) {
    const res = generateNextPattern(
      cursorX,
      1100,
      maxSpeed,
      rng,
      () => obId++,
      () => coinId++
    );
    for (const ob of res.obstacles) {
      if (ob.kind === 'gap') {
        assert.ok(ob.w < maxReach * 0.7, `Gap width ${ob.w} exceeds safe reach at max speed`);
      }
    }
    assert.ok(res.nextCursorX > cursorX + 200);
    if (res.obstacles.length > 0) {
      const lastOb = res.obstacles[res.obstacles.length - 1];
      assert.ok(
        res.nextCursorX - (lastOb.x + lastOb.w) >= minSafe * 0.9,
        'Pattern cursor did not preserve reaction recovery gap'
      );
    }
    cursorX = res.nextCursorX;
  }

  assert.equal(getDistrictForMeters(0).id, 'rooftop');
  assert.equal(getDistrictForMeters(500).id, 'industrial');
  assert.equal(getDistrictForMeters(1000).id, 'skyway');
});

test('deterministic replay validator accepts valid runs and rejects forged scores', () => {
  const seed = 98765;
  const sim = createSimulation(seed);
  const events: ReplayInputEvent[] = [];
  const scratch: SimEvent[] = [];

  for (let t = 1; t <= 160; t++) {
    const actions: PlayerAction[] = t === 45 || t === 110 ? ['jump'] : [];
    for (const a of actions) events.push({ tick: t, action: a });
    scratch.length = 0;
    stepSimulation(sim, PHYSICS.FIXED_DT, actions, scratch);
    if (!sim.alive) break;
  }

  const okRes = verifyReplay({
    seed,
    tickCount: sim.tick,
    claimedScore: sim.score,
    claimedCoins: sim.coins,
    claimedDistanceMeters: Math.round(sim.distanceMeters),
    events,
  });
  assert.equal(okRes.valid, true);
  assert.equal(okRes.verifiedScore, sim.score);

  const tampered = verifyReplay({
    seed,
    tickCount: sim.tick,
    claimedScore: sim.score + 9999,
    claimedCoins: sim.coins,
    claimedDistanceMeters: Math.round(sim.distanceMeters),
    events,
  });
  assert.equal(tampered.valid, false);
});

test('progression awards dynamic 3-tier daily challenges, sweep bonus, achievements, and unlocks', () => {
  const today = '2026-12-25';
  const start = createInitialProgress(today);
  const daily = getDailyGoals(today);
  assert.equal(daily.length, 3);
  assert.deepEqual(
    daily.map((d) => d.tier),
    ['easy', 'medium', 'hard']
  );
  // All 3 daily challenges must use distinct metrics
  assert.equal(new Set(daily.map((d) => d.metric)).size, 3);
  // Deterministic for same date & changes across dates
  assert.deepEqual(generateDailyMissions(today), daily);
  const otherDayIds = generateDailyMissions('2026-12-26').map((d) => d.id);
  assert.notDeepEqual(
    daily.map((d) => d.id),
    otherDayIds
  );

  // Countdown helper formats remaining time to next UTC midnight
  const cd = getDailyResetCountdown(new Date('2026-12-25T21:15:00Z'));
  assert.equal(cd.hours, 2);
  assert.equal(cd.minutes, 45);
  assert.equal(cd.label, '2h 45m');

  const run: RunSummary = {
    score: 5200,
    distanceMeters: 1200,
    coins: 160,
    maxCombo: 12,
    survivalSec: 65,
    district: 'skyway',
    bestScore: 5200,
    isNewBest: true,
    dronesCleared: 18,
    slidesPerformed: 25,
    shieldsBlocked: 1,
    causeOfEnd: 'Clipped ground spikes',
    tickCount: 3900,
    seed: 123,
    sessionId: null,
    events: [],
    newlyUnlockedAchievements: [],
    completedMissions: [],
  };

  // Run enough times to complete any `runs` daily target as well
  let state = start;
  for (let i = 0; i < 4; i++) {
    state = applyRunToProgress(state, run, today).next;
  }

  assert.ok(state.dailyClaimed.includes(DAILY_SWEEP_FLAG), 'Daily sweep bonus should be granted');
  const afterExtra = applyRunToProgress(state, run, today).next;
  assert.equal(
    afterExtra.dailyClaimed.filter((id) => id === DAILY_SWEEP_FLAG).length,
    1,
    'Sweep bonus must only be granted once per day'
  );
  assert.ok(state.unlockedAchievements.length >= 6);
  assert.ok(state.unlockedSkins.includes('mint'), '4+ achievements should unlock Zero Drift skin');
  assert.ok(state.bankCoins > 160 + DAILY_SWEEP_BONUS_COINS);

  const buy = purchaseOrEquipSkin(state, 'amber');
  assert.equal(buy.ok, true);
  assert.equal(buy.next.equippedSkin, 'amber');
  assert.equal(buy.next.bankCoins, state.bankCoins - 60);
});

test('platform adapters isolate external leaderboard access, handle SDK failures, and prevent duplicate rewards', async () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  try {
    // Standalone web demo
    const standalone = new StandaloneAdapter();
    await standalone.init();
    assert.equal(standalone.supportsExternalLeaderboard(), true);
    assert.equal(standalone.supportsAds(), false);
    assert.equal(
      await standalone.rewardedBreak('r1', { onPause: () => {}, onResume: () => {} }),
      false
    );

    // CrazyGames v3: failing init keeps game playable and hides ads
    (globalThis as { window?: unknown }).window = {
      CrazyGames: {
        SDK: {
          init: async () => {
            throw new Error('Blocked');
          },
        },
      },
    };
    const cgFail = new CrazyGamesAdapter();
    await cgFail.init();
    assert.equal(cgFail.supportsExternalLeaderboard(), false);
    assert.equal(cgFail.supportsAds(), false);

    // CrazyGames v3: working SDK, idempotent lifecycle, midgame pause/resume, single-claim reward
    let cgStarts = 0;
    let cgStops = 0;
    let cgHappy = 0;
    let adOutcome: 'finish' | 'error' = 'finish';
    (globalThis as { window?: unknown }).window = {
      CrazyGames: {
        SDK: {
          init: async () => {},
          game: {
            gameplayStart: () => {
              cgStarts += 1;
            },
            gameplayStop: () => {
              cgStops += 1;
            },
            happytime: () => {
              cgHappy += 1;
            },
          },
          ad: {
            requestAd: (
              _type: 'midgame' | 'rewarded',
              cb: { adStarted?: () => void; adFinished?: () => void; adError?: (e: unknown) => void }
            ) => {
              cb.adStarted?.();
              if (adOutcome === 'finish') cb.adFinished?.();
              else cb.adError?.('adblock');
            },
          },
        },
      },
    };
    const cg = new CrazyGamesAdapter();
    await cg.init();
    assert.equal(cg.supportsExternalLeaderboard(), false);
    assert.equal(cg.supportsAds(), true);
    cg.gameplayStart();
    cg.gameplayStart();
    assert.equal(cgStarts, 1);
    cg.gameplayStop();
    cg.gameplayStop();
    assert.equal(cgStops, 1);
    cg.happyTime();
    assert.equal(cgHappy, 1);

    let cgPaused = 0;
    let cgResumed = 0;
    adOutcome = 'error';
    await cg.commercialBreak({ onPause: () => (cgPaused += 1), onResume: () => (cgResumed += 1) });
    assert.ok(cgPaused >= 1 && cgResumed === 1);

    const errReward = await cg.rewardedBreak('bonus_1', {
      onPause: () => {},
      onResume: () => {},
    });
    assert.equal(errReward, false);
    assert.equal(cg.hasClaimedReward('bonus_1'), false);

    adOutcome = 'finish';
    const firstClaim = await cg.rewardedBreak('bonus_1', {
      onPause: () => {},
      onResume: () => {},
    });
    const dupClaim = await cg.rewardedBreak('bonus_1', {
      onPause: () => {},
      onResume: () => {},
    });
    assert.equal(firstClaim, true);
    assert.equal(dupClaim, false);
    assert.equal(cg.hasClaimedReward('bonus_1'), true);

    // Poki v2: gameLoadingFinished once, idempotent start/stop, commercialBreak & single-claim rewardedBreak
    let pokiLoaded = 0;
    let pokiStarts = 0;
    let pokiStops = 0;
    let pokiRewardResult = true;
    (globalThis as { window?: unknown }).window = {
      PokiSDK: {
        init: async () => {},
        gameLoadingFinished: () => {
          pokiLoaded += 1;
        },
        gameplayStart: () => {
          pokiStarts += 1;
        },
        gameplayStop: () => {
          pokiStops += 1;
        },
        commercialBreak: async (onStart?: () => void) => {
          onStart?.();
          throw new Error('ad failed');
        },
        rewardedBreak: async (onStart?: () => void) => {
          onStart?.();
          return pokiRewardResult;
        },
      },
    };
    const poki = new PokiAdapter();
    await poki.init();
    assert.equal(poki.supportsExternalLeaderboard(), false);
    assert.equal(poki.supportsAds(), true);
    poki.gameLoadingFinished();
    poki.gameLoadingFinished();
    assert.equal(pokiLoaded, 1);
    poki.gameplayStart();
    poki.gameplayStart();
    assert.equal(pokiStarts, 1);
    poki.gameplayStop();
    poki.gameplayStop();
    assert.equal(pokiStops, 1);

    let pokiPaused = 0;
    let pokiResumed = 0;
    await poki.commercialBreak({ onPause: () => (pokiPaused += 1), onResume: () => (pokiResumed += 1) });
    assert.ok(pokiPaused >= 1 && pokiResumed === 1);

    pokiRewardResult = false;
    assert.equal(
      await poki.rewardedBreak('poki_bonus_1', { onPause: () => {}, onResume: () => {} }),
      false
    );
    pokiRewardResult = true;
    assert.equal(
      await poki.rewardedBreak('poki_bonus_1', { onPause: () => {}, onResume: () => {} }),
      true
    );
    assert.equal(
      await poki.rewardedBreak('poki_bonus_1', { onPause: () => {}, onResume: () => {} }),
      false
    );
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
});

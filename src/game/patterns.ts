import { randInt, randRange } from './rng.ts';
import { DISTRICTS, PHYSICS, type Coin, type DistrictSpec, type Obstacle } from './types.ts';

export interface PatternResult {
  obstacles: Obstacle[];
  coins: Coin[];
  nextCursorX: number;
}

export function getDistrictForMeters(meters: number): DistrictSpec {
  let chosen = DISTRICTS[0];
  for (const d of DISTRICTS) {
    if (meters >= d.minMeters) chosen = d;
  }
  return chosen;
}

/**
 * Computes the minimum safe horizontal gap between consecutive hazards
 * at the given speed so players always have reaction time and recovery
 * space after landing from a jump, slide, or dash.
 */
export function computeMinSafeGap(speed: number): number {
  const reactionTimeSec = 0.44;
  const recoveryMarginPx = 150;
  return Math.max(300, speed * reactionTimeSec + recoveryMarginPx);
}

/**
 * Computes maximum reachable horizontal jump distance for a single jump
 * from ground level (approximate ballistic arc ignoring double jump).
 */
export function computeSingleJumpReach(speed: number): number {
  const airTime = (2 * Math.abs(PHYSICS.JUMP_VELOCITY)) / PHYSICS.GRAVITY;
  return speed * airTime;
}

function addCoinArc(
  coins: Coin[],
  nextCoinId: () => number,
  startX: number,
  endX: number,
  peakY: number,
  count: number
) {
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const arc = Math.sin(t * Math.PI);
    coins.push({
      id: nextCoinId(),
      x: startX + (endX - startX) * t,
      y: -34 - arc * Math.abs(peakY + 34),
      collected: false,
      bobPhase: i * 0.55,
      value: 1,
    });
  }
}

function addCoinLine(
  coins: Coin[],
  nextCoinId: () => number,
  startX: number,
  y: number,
  count: number,
  spacing = 48
) {
  for (let i = 0; i < count; i++) {
    coins.push({
      id: nextCoinId(),
      x: startX + i * spacing,
      y,
      collected: false,
      bobPhase: i * 0.45,
      value: 1,
    });
  }
}

export function generateNextPattern(
  cursorX: number,
  meters: number,
  speed: number,
  rng: () => number,
  nextObstacleId: () => number,
  nextCoinId: () => number
): PatternResult {
  const obstacles: Obstacle[] = [];
  const coins: Coin[] = [];
  const safeGap = computeMinSafeGap(speed);
  const maxGapWidth = Math.min(235, computeSingleJumpReach(speed) * 0.56);

  // Build progressive pattern pool based on distance traveled
  const pool: string[] = ['spike_single', 'coin_arc'];
  if (meters >= 35) pool.push('gate_slide');
  if (meters >= 75) pool.push('spike_double', 'gap_short');
  if (meters >= 150) pool.push('platform_route', 'drone_low');
  if (meters >= 260) pool.push('jump_slide_combo', 'drone_high');
  if (meters >= 420) pool.push('laser_corridor', 'gap_coin_jump');
  if (meters >= 680) pool.push('rapid_rhythm', 'drone_wave');

  const choice = pool[randInt(rng, 0, pool.length - 1)];
  let x = cursorX;

  switch (choice) {
    case 'coin_arc': {
      addCoinArc(coins, nextCoinId, x + 20, x + 260, -125, 5);
      return { obstacles, coins, nextCursorX: x + 310 };
    }

    case 'spike_single': {
      const w = 44;
      const h = 48;
      obstacles.push({
        id: nextObstacleId(),
        kind: 'spike',
        x,
        y: -h,
        w,
        h,
        baseY: -h,
        phase: 0,
        amp: 0,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      addCoinArc(coins, nextCoinId, x - 90, x + w + 90, -138, 5);
      return { obstacles, coins, nextCursorX: x + w + safeGap * randRange(rng, 0.95, 1.25) };
    }

    case 'spike_double': {
      const w = 68;
      const h = 50;
      obstacles.push({
        id: nextObstacleId(),
        kind: 'spike',
        x,
        y: -h,
        w,
        h,
        baseY: -h,
        phase: 0,
        amp: 0,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      addCoinArc(coins, nextCoinId, x - 80, x + w + 85, -148, 5);
      return { obstacles, coins, nextCursorX: x + w + safeGap * randRange(rng, 1.0, 1.3) };
    }

    case 'gate_slide': {
      // Bottom of gate is at y = -48 (standing player hits it, sliding player at h=36 clears cleanly!)
      const w = 96;
      const bottomY = -48;
      const h = 135;
      obstacles.push({
        id: nextObstacleId(),
        kind: 'gate',
        x,
        y: bottomY - h,
        w,
        h,
        baseY: bottomY - h,
        phase: 0,
        amp: 0,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      addCoinLine(coins, nextCoinId, x - 20, -24, 4, 46);
      return { obstacles, coins, nextCursorX: x + w + safeGap * randRange(rng, 0.95, 1.2) };
    }

    case 'gap_short': {
      const w = Math.max(120, Math.min(maxGapWidth, randRange(rng, 125, 185)));
      obstacles.push({
        id: nextObstacleId(),
        kind: 'gap',
        x,
        y: 0,
        w,
        h: 190,
        baseY: 0,
        phase: 0,
        amp: 0,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      addCoinArc(coins, nextCoinId, x - 25, x + w + 25, -135, 4);
      return { obstacles, coins, nextCursorX: x + w + safeGap * randRange(rng, 1.0, 1.25) };
    }

    case 'platform_route': {
      const platW = 240;
      const platY = -98;
      obstacles.push({
        id: nextObstacleId(),
        kind: 'platform',
        x,
        y: platY,
        w: platW,
        h: 22,
        baseY: platY,
        phase: 0,
        amp: 0,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      // Safe low spike underneath platform so upper route is rewarding & both routes are fair
      obstacles.push({
        id: nextObstacleId(),
        kind: 'spike',
        x: x + 96,
        y: -46,
        w: 44,
        h: 46,
        baseY: -46,
        phase: 0,
        amp: 0,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      addCoinLine(coins, nextCoinId, x + 26, platY - 34, 5, 46);
      return { obstacles, coins, nextCursorX: x + platW + safeGap * randRange(rng, 1.0, 1.25) };
    }

    case 'drone_low': {
      const w = 54;
      const h = 34;
      const baseY = -62;
      obstacles.push({
        id: nextObstacleId(),
        kind: 'drone',
        x,
        y: baseY,
        w,
        h,
        baseY,
        phase: rng() * Math.PI * 2,
        amp: 14,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      addCoinArc(coins, nextCoinId, x - 75, x + w + 75, -145, 3);
      return { obstacles, coins, nextCursorX: x + w + safeGap * randRange(rng, 1.0, 1.28) };
    }

    case 'drone_high': {
      const w = 56;
      const h = 34;
      const baseY = -102;
      obstacles.push({
        id: nextObstacleId(),
        kind: 'drone',
        x,
        y: baseY,
        w,
        h,
        baseY,
        phase: rng() * Math.PI * 2,
        amp: 18,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      addCoinLine(coins, nextCoinId, x - 18, -24, 3, 46);
      return { obstacles, coins, nextCursorX: x + w + safeGap * randRange(rng, 1.0, 1.25) };
    }

    case 'jump_slide_combo': {
      // First a spike, then plenty of landing space, then an overhead slide gate
      obstacles.push({
        id: nextObstacleId(),
        kind: 'spike',
        x,
        y: -46,
        w: 44,
        h: 46,
        baseY: -46,
        phase: 0,
        amp: 0,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      addCoinArc(coins, nextCoinId, x - 60, x + 100, -130, 3);

      const secondX = x + 44 + Math.max(320, speed * 0.56);
      obstacles.push({
        id: nextObstacleId(),
        kind: 'gate',
        x: secondX,
        y: -183,
        w: 98,
        h: 135,
        baseY: -183,
        phase: 0,
        amp: 0,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      addCoinLine(coins, nextCoinId, secondX - 10, -24, 4, 44);
      return { obstacles, coins, nextCursorX: secondX + 98 + safeGap * randRange(rng, 1.05, 1.3) };
    }

    case 'laser_corridor': {
      // Timed overhead laser bar + low spike combo with generous spacing
      obstacles.push({
        id: nextObstacleId(),
        kind: 'laser',
        x,
        y: -120,
        w: 22,
        h: 72,
        baseY: -120,
        phase: 0,
        amp: 0,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      addCoinLine(coins, nextCoinId, x - 20, -24, 3, 44);

      const midX = x + Math.max(330, speed * 0.58);
      obstacles.push({
        id: nextObstacleId(),
        kind: 'spike',
        x: midX,
        y: -48,
        w: 48,
        h: 48,
        baseY: -48,
        phase: 0,
        amp: 0,
        passed: false,
        nearMissed: false,
        warned: false,
      });

      const endX = midX + 48 + Math.max(330, speed * 0.58);
      obstacles.push({
        id: nextObstacleId(),
        kind: 'laser',
        x: endX,
        y: -120,
        w: 22,
        h: 72,
        baseY: -120,
        phase: 0,
        amp: 0,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      addCoinLine(coins, nextCoinId, endX - 10, -24, 3, 44);
      return { obstacles, coins, nextCursorX: endX + 22 + safeGap * 1.15 };
    }

    case 'gap_coin_jump': {
      const w = Math.max(135, Math.min(maxGapWidth, 195));
      obstacles.push({
        id: nextObstacleId(),
        kind: 'gap',
        x,
        y: 0,
        w,
        h: 190,
        baseY: 0,
        phase: 0,
        amp: 0,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      addCoinArc(coins, nextCoinId, x - 20, x + w + 20, -152, 5);
      const afterX = x + w + Math.max(340, speed * 0.6);
      obstacles.push({
        id: nextObstacleId(),
        kind: 'gate',
        x: afterX,
        y: -183,
        w: 92,
        h: 135,
        baseY: -183,
        phase: 0,
        amp: 0,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      return { obstacles, coins, nextCursorX: afterX + 92 + safeGap * 1.1 };
    }

    case 'drone_wave': {
      obstacles.push({
        id: nextObstacleId(),
        kind: 'drone',
        x,
        y: -60,
        w: 54,
        h: 34,
        baseY: -60,
        phase: 0,
        amp: 12,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      const secondX = x + Math.max(340, speed * 0.6);
      obstacles.push({
        id: nextObstacleId(),
        kind: 'drone',
        x: secondX,
        y: -102,
        w: 54,
        h: 34,
        baseY: -102,
        phase: Math.PI * 0.7,
        amp: 14,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      return { obstacles, coins, nextCursorX: secondX + 54 + safeGap * 1.15 };
    }

    default: {
      // rapid_rhythm: spike -> coin arc -> gap with safe spacing
      obstacles.push({
        id: nextObstacleId(),
        kind: 'spike',
        x,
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
      const nextX = x + 44 + Math.max(320, speed * 0.56);
      const gapW = Math.max(130, Math.min(maxGapWidth, 175));
      obstacles.push({
        id: nextObstacleId(),
        kind: 'gap',
        x: nextX,
        y: 0,
        w: gapW,
        h: 190,
        baseY: 0,
        phase: 0,
        amp: 0,
        passed: false,
        nearMissed: false,
        warned: false,
      });
      addCoinArc(coins, nextCoinId, nextX - 10, nextX + gapW + 10, -140, 4);
      return { obstacles, coins, nextCursorX: nextX + gapW + safeGap * 1.15 };
    }
  }
}

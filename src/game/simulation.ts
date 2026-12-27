import { generateNextPattern, getDistrictForMeters } from './patterns.ts';
import { createSeededRng } from './rng.ts';
import {
  PHYSICS,
  type Coin,
  type DistrictId,
  type Obstacle,
  type PlayerAction,
} from './types.ts';

export interface SimEvent {
  type:
    | 'jump'
    | 'doubleJump'
    | 'land'
    | 'slide'
    | 'dash'
    | 'shieldOn'
    | 'shieldBreak'
    | 'coin'
    | 'nearMiss'
    | 'droneClear'
    | 'districtChange'
    | 'droneWarn'
    | 'crash';
  x?: number;
  y?: number;
  district?: DistrictId;
  combo?: number;
  heavy?: boolean;
  reason?: string;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SimulationState {
  seed: number;
  rng: () => number;
  tick: number;
  survivalSec: number;
  worldX: number; // Distance scrolled in px
  distanceMeters: number;
  speed: number;
  score: number;
  bonusScore: number;
  coins: number;
  combo: number;
  maxCombo: number;
  comboTimerSec: number;
  district: DistrictId;

  // Player state
  playerY: number; // 0 = ground, negative = up, positive = falling into gap
  vy: number;
  grounded: boolean;
  onPlatform: boolean;
  jumpsLeft: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  slideTimer: number;
  dashTimer: number;
  dashCooldown: number;
  recoveryInvuln: number;
  shieldTimer: number;
  shieldCooldown: number;
  shieldHitsBlocked: number;
  hitFlashTimer: number;
  squashX: number;
  squashY: number;
  gaitPhase: number;
  eyeBlinkTimer: number;

  // Counters
  slidesPerformed: number;
  dronesCleared: number;
  alive: boolean;
  causeOfEnd: string;

  // World entities
  obstacles: Obstacle[];
  coinItems: Coin[];
  nextSpawnX: number;
  obstacleIdSeq: number;
  coinIdSeq: number;
}

export function createSimulation(seed: number): SimulationState {
  const rng = createSeededRng(seed);
  const sim: SimulationState = {
    seed,
    rng,
    tick: 0,
    survivalSec: 0,
    worldX: 0,
    distanceMeters: 0,
    speed: PHYSICS.BASE_SPEED,
    score: 0,
    bonusScore: 0,
    coins: 0,
    combo: 1,
    maxCombo: 1,
    comboTimerSec: 0,
    district: 'rooftop',
    playerY: 0,
    vy: 0,
    grounded: true,
    onPlatform: false,
    jumpsLeft: 2,
    coyoteTimer: PHYSICS.COYOTE_TIME,
    jumpBufferTimer: 0,
    slideTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    recoveryInvuln: 0,
    shieldTimer: 0,
    shieldCooldown: 0,
    shieldHitsBlocked: 0,
    hitFlashTimer: 0,
    squashX: 1,
    squashY: 1,
    gaitPhase: 0,
    eyeBlinkTimer: 2.2,
    slidesPerformed: 0,
    dronesCleared: 0,
    alive: true,
    causeOfEnd: '',
    obstacles: [],
    coinItems: [],
    // Safe opening runway (~3.5s) before first hazard so players orient cleanly
    nextSpawnX: PHYSICS.PLAYER_X + 1280,
    obstacleIdSeq: 1,
    coinIdSeq: 1,
  };

  // Place an inviting welcome coin ribbon in the safe opening runway
  for (let i = 0; i < 4; i++) {
    sim.coinItems.push({
      id: sim.coinIdSeq++,
      x: PHYSICS.PLAYER_X + 520 + i * 52,
      y: -36,
      collected: false,
      bobPhase: i * 0.5,
      value: 1,
    });
  }

  ensureAheadSpawned(sim);
  return sim;
}

export function getPlayerHurtbox(sim: SimulationState): Rect {
  const sliding = sim.slideTimer > 0 && sim.grounded;
  const visualW = sliding ? PHYSICS.PLAYER_SLIDE_W : PHYSICS.PLAYER_STAND_W;
  const visualH = sliding ? PHYSICS.PLAYER_SLIDE_H : PHYSICS.PLAYER_STAND_H;
  const left = sim.worldX + PHYSICS.PLAYER_X - visualW * 0.5 + PHYSICS.HURTBOX_INSET_X;
  const bottom = sim.playerY;
  const top = bottom - visualH + PHYSICS.HURTBOX_INSET_Y;
  return {
    x: left,
    y: top,
    w: visualW - PHYSICS.HURTBOX_INSET_X * 2,
    h: visualH - PHYSICS.HURTBOX_INSET_Y,
  };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function ensureAheadSpawned(sim: SimulationState) {
  const horizonX = sim.worldX + PHYSICS.VIRTUAL_WIDTH + 900;
  while (sim.nextSpawnX < horizonX) {
    const res = generateNextPattern(
      sim.nextSpawnX,
      sim.distanceMeters + (sim.nextSpawnX - sim.worldX) / PHYSICS.PIXELS_PER_METER,
      sim.speed,
      sim.rng,
      () => sim.obstacleIdSeq++,
      () => sim.coinIdSeq++
    );
    sim.obstacles.push(...res.obstacles);
    sim.coinItems.push(...res.coins);
    sim.nextSpawnX = res.nextCursorX;
  }
}

export function queuePlayerAction(sim: SimulationState, action: PlayerAction, outEvents: SimEvent[]): boolean {
  if (!sim.alive) return false;

  switch (action) {
    case 'jump': {
      sim.jumpBufferTimer = PHYSICS.JUMP_BUFFER_TIME;
      if (tryConsumeJump(sim, outEvents)) {
        return true;
      }
      return false;
    }

    case 'doubleJump': {
      if (!sim.grounded && sim.coyoteTimer <= 0 && sim.jumpsLeft > 0) {
        return executeDoubleJump(sim, outEvents);
      }
      return false;
    }

    case 'jumpRelease': {
      if (sim.vy < -180 && sim.dashTimer <= 0) {
        sim.vy *= PHYSICS.JUMP_CUT_MULTIPLIER;
        return true;
      }
      return false;
    }

    case 'slide': {
      if (sim.dashTimer > 0) return false;
      if (!sim.grounded) {
        // Fast-fall snap so aerial control feels razor sharp
        sim.vy = Math.max(sim.vy, PHYSICS.FAST_FALL_VELOCITY);
        sim.slideTimer = PHYSICS.SLIDE_DURATION;
        sim.slidesPerformed += 1;
        sim.squashX = 1.18;
        sim.squashY = 0.82;
        outEvents.push({ type: 'slide', x: PHYSICS.PLAYER_X, y: sim.playerY });
        return true;
      }
      if (sim.slideTimer <= 0.14) {
        sim.slideTimer = PHYSICS.SLIDE_DURATION;
        sim.slidesPerformed += 1;
        sim.squashX = 1.24;
        sim.squashY = 0.72;
        outEvents.push({ type: 'slide', x: PHYSICS.PLAYER_X, y: sim.playerY });
        return true;
      }
      return false;
    }

    case 'dash': {
      if (sim.dashCooldown <= 0 && sim.dashTimer <= 0) {
        sim.dashTimer = PHYSICS.DASH_DURATION;
        sim.dashCooldown = PHYSICS.DASH_COOLDOWN;
        sim.recoveryInvuln = Math.max(sim.recoveryInvuln, PHYSICS.DASH_DURATION + PHYSICS.DASH_RECOVERY_INVULN);
        sim.vy = Math.min(0, sim.vy * 0.15);
        sim.slideTimer = 0;
        sim.squashX = 1.32;
        sim.squashY = 0.78;
        outEvents.push({ type: 'dash', x: PHYSICS.PLAYER_X, y: sim.playerY });
        return true;
      }
      return false;
    }

    case 'shield': {
      if (sim.shieldCooldown <= 0 && sim.shieldTimer <= 0) {
        sim.shieldTimer = PHYSICS.SHIELD_DURATION;
        sim.shieldCooldown = PHYSICS.SHIELD_COOLDOWN;
        outEvents.push({ type: 'shieldOn', x: PHYSICS.PLAYER_X, y: sim.playerY });
        return true;
      }
      return false;
    }
  }
}

function tryConsumeJump(sim: SimulationState, outEvents: SimEvent[]): boolean {
  if (sim.grounded || sim.coyoteTimer > 0) {
    sim.grounded = false;
    sim.onPlatform = false;
    sim.coyoteTimer = 0;
    sim.jumpBufferTimer = 0;
    sim.slideTimer = 0;
    sim.vy = PHYSICS.JUMP_VELOCITY;
    sim.jumpsLeft = 1;
    sim.squashX = 0.82;
    sim.squashY = 1.22;
    outEvents.push({ type: 'jump', x: PHYSICS.PLAYER_X, y: sim.playerY });
    return true;
  }
  if (sim.jumpsLeft > 0) {
    return executeDoubleJump(sim, outEvents);
  }
  return false;
}

function executeDoubleJump(sim: SimulationState, outEvents: SimEvent[]): boolean {
  sim.jumpBufferTimer = 0;
  sim.slideTimer = 0;
  sim.vy = PHYSICS.DOUBLE_JUMP_VELOCITY;
  sim.jumpsLeft -= 1;
  sim.squashX = 0.84;
  sim.squashY = 1.18;
  outEvents.push({ type: 'doubleJump', x: PHYSICS.PLAYER_X, y: sim.playerY });
  return true;
}

function isOverGap(sim: SimulationState, playerWorldX: number): boolean {
  for (const ob of sim.obstacles) {
    if (ob.kind !== 'gap') continue;
    // Slight edge forgiveness so catching the lip of a gap feels fair
    if (playerWorldX > ob.x + 12 && playerWorldX < ob.x + ob.w - 12) {
      return true;
    }
  }
  return false;
}

function bumpCombo(sim: SimulationState, amount = 1) {
  sim.combo = Math.min(20, sim.combo + amount);
  sim.maxCombo = Math.max(sim.maxCombo, sim.combo);
  sim.comboTimerSec = 3.2;
}

function triggerImpactOrShield(
  sim: SimulationState,
  reason: string,
  outEvents: SimEvent[],
  allowShield: boolean
) {
  if (!sim.alive) return;
  if (allowShield && sim.shieldTimer > 0) {
    sim.shieldTimer = 0;
    sim.shieldHitsBlocked += 1;
    sim.recoveryInvuln = PHYSICS.SHIELD_BREAK_INVULN;
    sim.hitFlashTimer = 0.14;
    outEvents.push({ type: 'shieldBreak', x: PHYSICS.PLAYER_X, y: sim.playerY, heavy: true });
    return;
  }
  sim.alive = false;
  sim.causeOfEnd = reason;
  sim.hitFlashTimer = 0.25;
  outEvents.push({ type: 'crash', x: PHYSICS.PLAYER_X, y: sim.playerY, heavy: true, reason });
}

export function stepSimulation(
  sim: SimulationState,
  dt: number,
  actions: PlayerAction[],
  outEvents: SimEvent[]
): void {
  if (!sim.alive) return;

  sim.tick += 1;
  sim.survivalSec += dt;

  // Cooldowns & visual damping timers
  if (sim.dashCooldown > 0) sim.dashCooldown = Math.max(0, sim.dashCooldown - dt);
  if (sim.recoveryInvuln > 0) sim.recoveryInvuln = Math.max(0, sim.recoveryInvuln - dt);
  if (sim.shieldTimer > 0) sim.shieldTimer = Math.max(0, sim.shieldTimer - dt);
  if (sim.shieldCooldown > 0) sim.shieldCooldown = Math.max(0, sim.shieldCooldown - dt);
  if (sim.slideTimer > 0) sim.slideTimer = Math.max(0, sim.slideTimer - dt);
  if (sim.jumpBufferTimer > 0) sim.jumpBufferTimer = Math.max(0, sim.jumpBufferTimer - dt);
  if (sim.hitFlashTimer > 0) sim.hitFlashTimer = Math.max(0, sim.hitFlashTimer - dt);

  sim.eyeBlinkTimer -= dt;
  if (sim.eyeBlinkTimer < -0.14) sim.eyeBlinkTimer = 2.4 + sim.rng() * 2.2;

  if (sim.comboTimerSec > 0) {
    sim.comboTimerSec -= dt;
    if (sim.comboTimerSec <= 0) {
      sim.combo = 1;
      sim.comboTimerSec = 0;
    }
  }

  // Smooth squash-and-stretch recovery
  const damp = 1 - Math.exp(-15 * dt);
  sim.squashX += (1 - sim.squashX) * damp;
  sim.squashY += (1 - sim.squashY) * damp;

  // Process player action edges for this tick
  for (const act of actions) {
    queuePlayerAction(sim, act, outEvents);
  }

  // Ramp forward speed gradually with play time
  sim.speed = Math.min(PHYSICS.MAX_SPEED, PHYSICS.BASE_SPEED + sim.survivalSec * PHYSICS.SPEED_RAMP_PER_SEC);
  const effectiveSpeed = sim.dashTimer > 0 ? sim.speed * PHYSICS.DASH_SPEED_MULT : sim.speed;
  if (sim.dashTimer > 0) {
    sim.dashTimer = Math.max(0, sim.dashTimer - dt);
  }

  const dx = effectiveSpeed * dt;
  sim.worldX += dx;
  sim.distanceMeters = sim.worldX / PHYSICS.PIXELS_PER_METER;
  sim.gaitPhase += dx * 0.048;

  // Check district progression
  const distSpec = getDistrictForMeters(sim.distanceMeters);
  if (distSpec.id !== sim.district) {
    sim.district = distSpec.id;
    outEvents.push({ type: 'districtChange', district: distSpec.id });
  }

  // Vertical physics (gravity suspended during dash)
  const prevY = sim.playerY;
  const playerWorldX = sim.worldX + PHYSICS.PLAYER_X;
  const overGapNow = isOverGap(sim, playerWorldX);

  if (sim.dashTimer > 0) {
    sim.vy = 0;
  } else {
    sim.vy += PHYSICS.GRAVITY * dt;
    sim.playerY += sim.vy * dt;
  }

  // Support collision: elevated platforms first
  let landedOnSurface = false;
  sim.onPlatform = false;
  if (sim.vy >= 0 && sim.dashTimer <= 0) {
    for (const ob of sim.obstacles) {
      if (ob.kind !== 'platform') continue;
      const withinX = playerWorldX + 14 > ob.x && playerWorldX - 14 < ob.x + ob.w;
      if (withinX && prevY <= ob.y + 8 && sim.playerY >= ob.y) {
        sim.playerY = ob.y;
        sim.vy = 0;
        landedOnSurface = true;
        sim.onPlatform = true;
        break;
      }
    }
  }

  // Ground surface (except inside gaps)
  if (!landedOnSurface && !overGapNow && sim.playerY >= 0 && prevY <= 18) {
    sim.playerY = 0;
    sim.vy = 0;
    landedOnSurface = true;
  }

  if (landedOnSurface) {
    if (!sim.grounded) {
      sim.squashX = 1.2;
      sim.squashY = 0.8;
      outEvents.push({ type: 'land', x: PHYSICS.PLAYER_X, y: sim.playerY });
    }
    sim.grounded = true;
    sim.coyoteTimer = PHYSICS.COYOTE_TIME;
    sim.jumpsLeft = 2;
    if (sim.jumpBufferTimer > 0) {
      tryConsumeJump(sim, outEvents);
    }
  } else {
    if (sim.grounded) {
      sim.grounded = false;
      sim.coyoteTimer = PHYSICS.COYOTE_TIME;
    } else if (sim.coyoteTimer > 0) {
      sim.coyoteTimer = Math.max(0, sim.coyoteTimer - dt);
    }
  }

  // Falling into rooftop gap
  if (sim.playerY > 155) {
    // Allow dash or shield rescue to bounce out of shallow gaps
    if (sim.shieldTimer > 0 && sim.playerY < 200) {
      sim.shieldTimer = 0;
      sim.shieldHitsBlocked += 1;
      sim.playerY = -8;
      sim.vy = PHYSICS.JUMP_VELOCITY * 1.05;
      sim.recoveryInvuln = PHYSICS.SHIELD_BREAK_INVULN;
      sim.jumpsLeft = 1;
      outEvents.push({ type: 'shieldBreak', x: PHYSICS.PLAYER_X, y: 0, heavy: true });
    } else {
      triggerImpactOrShield(sim, 'Fell into a rooftop gap', outEvents, false);
    }
  }

  // Animate dynamic hazards (hover drones) & check collisions
  const hurtbox = getPlayerHurtbox(sim);
  const invulnerable = sim.dashTimer > 0 || sim.recoveryInvuln > 0;

  for (const ob of sim.obstacles) {
    if (ob.kind === 'drone') {
      ob.y = ob.baseY + Math.sin(sim.survivalSec * 3.6 + ob.phase) * ob.amp;
      const distAhead = ob.x - playerWorldX;
      if (!ob.warned && distAhead < 560 && distAhead > 120) {
        ob.warned = true;
        outEvents.push({ type: 'droneWarn', x: ob.x - sim.worldX, y: ob.y });
      }
    }

    // Track passed obstacles for near-miss bonuses & drone clears
    if (!ob.passed && ob.x + ob.w < playerWorldX - 18) {
      ob.passed = true;
      if (ob.kind === 'drone') {
        sim.dronesCleared += 1;
        bumpCombo(sim, 1);
        sim.bonusScore += 35 * sim.combo;
        outEvents.push({ type: 'droneClear', x: PHYSICS.PLAYER_X, y: sim.playerY, combo: sim.combo });
      } else if (ob.kind !== 'platform' && ob.kind !== 'gap') {
        // Reward bold tight clearances (sliding under gates or skimming spikes)
        const closeVertical =
          ob.kind === 'gate' || ob.kind === 'laser'
            ? hurtbox.y >= ob.y + ob.h - 24
            : hurtbox.y + hurtbox.h >= ob.y - 36;
        if (closeVertical && !ob.nearMissed) {
          ob.nearMissed = true;
          bumpCombo(sim, 1);
          sim.bonusScore += 20 * sim.combo;
          outEvents.push({ type: 'nearMiss', x: PHYSICS.PLAYER_X, y: sim.playerY, combo: sim.combo });
        }
      }
    }

    if (ob.kind === 'platform' || ob.kind === 'gap' || invulnerable) continue;

    // Slight triangular forgiveness on spikes
    const obRect: Rect =
      ob.kind === 'spike'
        ? { x: ob.x + 7, y: ob.y + 8, w: ob.w - 14, h: ob.h - 8 }
        : { x: ob.x + 4, y: ob.y + 4, w: ob.w - 8, h: ob.h - 8 };

    if (rectsOverlap(hurtbox, obRect)) {
      const label =
        ob.kind === 'spike'
          ? 'Clipped ground spikes'
          : ob.kind === 'gate'
          ? 'Hit an overhead barrier'
          : ob.kind === 'laser'
          ? 'Triggered a security laser'
          : 'Collided with a patrol drone';
      triggerImpactOrShield(sim, label, outEvents, true);
      if (!sim.alive) break;
    }
  }

  // Collect coins
  const pickupBox: Rect = {
    x: hurtbox.x - 12,
    y: hurtbox.y - 12,
    w: hurtbox.w + 24,
    h: hurtbox.h + 24,
  };
  for (const c of sim.coinItems) {
    if (c.collected) continue;
    const coinRect: Rect = { x: c.x - 14, y: c.y - 14, w: 28, h: 28 };
    if (rectsOverlap(pickupBox, coinRect)) {
      c.collected = true;
      sim.coins += c.value;
      bumpCombo(sim, 1);
      sim.bonusScore += 12 * sim.combo;
      outEvents.push({ type: 'coin', x: c.x - sim.worldX, y: c.y, combo: sim.combo });
    }
  }

  // Compute integer score from distance + combo/coin bonus
  sim.score = Math.round(sim.distanceMeters * 3 + sim.bonusScore);

  // Prune behind-camera entities & spawn ahead
  const cullX = sim.worldX - 380;
  if (sim.obstacles.length > 0 && sim.obstacles[0].x + sim.obstacles[0].w < cullX) {
    sim.obstacles = sim.obstacles.filter((o) => o.x + o.w >= cullX);
  }
  if (sim.coinItems.length > 0 && sim.coinItems[0].x < cullX) {
    sim.coinItems = sim.coinItems.filter((c) => c.x >= cullX && !c.collected);
  }
  ensureAheadSpawned(sim);
}

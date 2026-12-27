import { createSimulation, stepSimulation, type SimEvent } from './simulation.ts';
import { PHYSICS, type DistrictId, type PlayerAction, type ReplayInputEvent } from './types.ts';

export interface ReplaySubmission {
  seed: number;
  tickCount: number;
  claimedScore: number;
  claimedCoins: number;
  claimedDistanceMeters: number;
  events: ReplayInputEvent[];
}

export interface ReplayVerificationResult {
  valid: boolean;
  reason?: string;
  verifiedScore: number;
  verifiedCoins: number;
  verifiedDistanceMeters: number;
  verifiedSurvivalSec: number;
  verifiedDistrict: DistrictId;
}

const VALID_ACTIONS = new Set<PlayerAction>([
  'jump',
  'doubleJump',
  'slide',
  'dash',
  'shield',
  'jumpRelease',
]);

// Hard server limits to keep verification fast and safe against abuse
export const MAX_REPLAY_TICKS = 60 * 60 * 20; // 20 minutes at 60Hz
export const MAX_REPLAY_EVENTS = 6000;

/**
 * Re-runs the exact deterministic fixed-step simulation on the server
 * from the server-issued seed and client's timestamped input events.
 * The server uses the verified result instead of trusting claimed client scores.
 */
export function verifyReplay(sub: ReplaySubmission): ReplayVerificationResult {
  if (!Number.isInteger(sub.seed) || sub.seed <= 0) {
    return invalid('Invalid run seed.');
  }
  if (!Number.isInteger(sub.tickCount) || sub.tickCount < 30 || sub.tickCount > MAX_REPLAY_TICKS) {
    return invalid('Run duration is outside valid bounds.');
  }
  if (!Array.isArray(sub.events) || sub.events.length > MAX_REPLAY_EVENTS) {
    return invalid('Input event stream is invalid or too large.');
  }

  // Group validated events by tick
  const eventsByTick = new Map<number, PlayerAction[]>();
  let lastTick = -1;
  for (const ev of sub.events) {
    if (
      !ev ||
      typeof ev !== 'object' ||
      !Number.isInteger(ev.tick) ||
      ev.tick < 0 ||
      ev.tick > sub.tickCount ||
      !VALID_ACTIONS.has(ev.action)
    ) {
      return invalid('Malformed input event.');
    }
    if (ev.tick < lastTick) {
      return invalid('Input events must be chronologically ordered.');
    }
    lastTick = ev.tick;
    const list = eventsByTick.get(ev.tick);
    if (list) {
      if (list.length >= 6) return invalid('Too many inputs on a single tick.');
      list.push(ev.action);
    } else {
      eventsByTick.set(ev.tick, [ev.action]);
    }
  }

  const sim = createSimulation(sub.seed);
  const scratchEvents: SimEvent[] = [];

  for (let t = 1; t <= sub.tickCount; t++) {
    scratchEvents.length = 0;
    const actions = eventsByTick.get(t) ?? [];
    stepSimulation(sim, PHYSICS.FIXED_DT, actions, scratchEvents);
    if (!sim.alive) break;
  }

  const scoreDelta = Math.abs(sim.score - sub.claimedScore);
  const coinDelta = Math.abs(sim.coins - sub.claimedCoins);
  const distDelta = Math.abs(Math.round(sim.distanceMeters) - Math.round(sub.claimedDistanceMeters));

  // Small tolerance for rounding on the terminal tick only
  if (scoreDelta > 80 || coinDelta > 2 || distDelta > 5) {
    return invalid('Replay verification mismatch.');
  }

  return {
    valid: true,
    verifiedScore: sim.score,
    verifiedCoins: sim.coins,
    verifiedDistanceMeters: Math.round(sim.distanceMeters),
    verifiedSurvivalSec: Math.round(sim.survivalSec * 10) / 10,
    verifiedDistrict: sim.district,
  };
}

function invalid(reason: string): ReplayVerificationResult {
  return {
    valid: false,
    reason,
    verifiedScore: 0,
    verifiedCoins: 0,
    verifiedDistanceMeters: 0,
    verifiedSurvivalSec: 0,
    verifiedDistrict: 'rooftop',
  };
}

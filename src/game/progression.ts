import { createSeededRng } from './rng';
import { getTodayUtcKey } from './storage';
import type {
  AchievementDef,
  CosmeticPalette,
  MissionDef,
  PlayerProgress,
  RunSummary,
} from './types';

export const COSMETIC_PALETTES: CosmeticPalette[] = [
  {
    id: 'courier',
    name: 'Harbor Courier',
    description: 'Standard issue dusk jacket with teal visor.',
    costCoins: 0,
    jacket: '#f4f1ea',
    jacketShade: '#cbd2e2',
    scarf: '#ff6b4a',
    visor: '#2ee6d6',
    sneaker: '#ff6b4a',
    trail: '#2ee6d6',
  },
  {
    id: 'amber',
    name: 'Foundry Flare',
    description: 'High-vis industrial orange & graphite trim.',
    costCoins: 60,
    jacket: '#ff9d3b',
    jacketShade: '#c8601c',
    scarf: '#ffe07a',
    visor: '#192238',
    sneaker: '#ffe07a',
    trail: '#ffb647',
  },
  {
    id: 'cobalt',
    name: 'Skyway Signal',
    description: 'Aerodynamic midnight shell with cerulean scarf.',
    costCoins: 140,
    jacket: '#2f6fed',
    jacketShade: '#1c4296',
    scarf: '#7ef3ff',
    visor: '#fff5c2',
    sneaker: '#7ef3ff',
    trail: '#70f2ff',
  },
  {
    id: 'crimson',
    name: 'Metro Pulse',
    description: 'Coral-crimson shell tuned for speed runners.',
    costCoins: 240,
    jacket: '#e84a5f',
    jacketShade: '#9e263a',
    scarf: '#ffe6d5',
    visor: '#2ee6d6',
    sneaker: '#f7d154',
    trail: '#ff85b3',
  },
  {
    id: 'mint',
    name: 'Zero Drift',
    description: 'Unlocked by earning 4 achievements.',
    costCoins: 0,
    requirement: 'Earn 4 Achievements',
    jacket: '#29d3a8',
    jacketShade: '#15886c',
    scarf: '#12182b',
    visor: '#ffe66d',
    sneaker: '#f4f1ea',
    trail: '#5df5cc',
  },
];

export const CORE_MISSIONS: MissionDef[] = [
  { id: 'm_dist_250', title: 'Cover 250m in total', target: 250, rewardCoins: 25, metric: 'distance' },
  { id: 'm_coins_30', title: 'Collect 30 coins', target: 30, rewardCoins: 30, metric: 'coins' },
  { id: 'm_slides_10', title: 'Slide under gates 10 times', target: 10, rewardCoins: 30, metric: 'slides' },
  { id: 'm_drones_8', title: 'Clear 8 hover drones', target: 8, rewardCoins: 45, metric: 'drones' },
  { id: 'm_combo_8', title: 'Reach an 8× combo in a run', target: 8, rewardCoins: 50, metric: 'combo' },
  { id: 'm_dist_1500', title: 'Cover 1,500m in total', target: 1500, rewardCoins: 75, metric: 'distance' },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_run', title: 'First Stride', description: 'Complete your first run.', rewardCoins: 15 },
  { id: 'reach_foundry', title: 'Foundry Crossing', description: 'Reach Foundry District (420m).', rewardCoins: 40 },
  { id: 'reach_skyway', title: 'Above the Clouds', description: 'Reach Cloudline Skyway (920m).', rewardCoins: 75 },
  { id: 'combo_10', title: 'Flow State', description: 'Build a 10× combo streak.', rewardCoins: 40 },
  { id: 'coin_hoarder', title: 'Mint Condition', description: 'Collect 150 total coins.', rewardCoins: 50 },
  { id: 'shield_save', title: 'Second Chance', description: 'Block a hazard using your shield.', rewardCoins: 25 },
  { id: 'survivor_60', title: 'One Full Minute', description: 'Survive for 60 seconds in one run.', rewardCoins: 60 },
  { id: 'score_5000', title: 'City Legend', description: 'Score 5,000 points in a single run.', rewardCoins: 90 },
];

export function getPaletteById(id: string): CosmeticPalette {
  return COSMETIC_PALETTES.find((p) => p.id === id) ?? COSMETIC_PALETTES[0];
}

function hashStringSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const DAILY_SWEEP_BONUS_COINS = 50;
export const DAILY_SWEEP_FLAG = '__daily_sweep_bonus__';

interface DailyTemplate {
  metric: MissionDef['metric'];
  tier: 'easy' | 'medium' | 'hard';
  targets: number[];
  baseReward: number;
  stepReward: number;
  singleRun?: boolean;
  label: (target: number) => string;
}

const DAILY_TEMPLATES: DailyTemplate[] = [
  // Easy (Warm-up)
  {
    metric: 'runs',
    tier: 'easy',
    targets: [2, 3, 4],
    baseReward: 25,
    stepReward: 5,
    label: (t) => `Complete ${t} runs today`,
  },
  {
    metric: 'coins',
    tier: 'easy',
    targets: [20, 25, 30, 35],
    baseReward: 25,
    stepReward: 4,
    label: (t) => `Collect ${t} coins today`,
  },
  {
    metric: 'slides',
    tier: 'easy',
    targets: [4, 6, 8],
    baseReward: 25,
    stepReward: 5,
    label: (t) => `Perform ${t} slides today`,
  },
  {
    metric: 'distance',
    tier: 'easy',
    targets: [300, 400, 500],
    baseReward: 25,
    stepReward: 5,
    label: (t) => `Cover ${t}m today`,
  },
  // Medium (Momentum)
  {
    metric: 'drones',
    tier: 'medium',
    targets: [4, 6, 8],
    baseReward: 45,
    stepReward: 8,
    label: (t) => `Clear ${t} hover drones today`,
  },
  {
    metric: 'combo',
    tier: 'medium',
    targets: [5, 6, 7],
    baseReward: 45,
    stepReward: 8,
    singleRun: true,
    label: (t) => `Reach a ${t}× combo in one run`,
  },
  {
    metric: 'coins',
    tier: 'medium',
    targets: [45, 55, 65],
    baseReward: 45,
    stepReward: 7,
    label: (t) => `Collect ${t} coins today`,
  },
  {
    metric: 'distance',
    tier: 'medium',
    targets: [700, 850, 1000],
    baseReward: 45,
    stepReward: 8,
    label: (t) => `Cover ${t.toLocaleString()}m today`,
  },
  // Hard (Challenge)
  {
    metric: 'distance',
    tier: 'hard',
    targets: [450, 550, 650],
    baseReward: 75,
    stepReward: 12,
    singleRun: true,
    label: (t) => `Reach ${t}m in a single run`,
  },
  {
    metric: 'combo',
    tier: 'hard',
    targets: [8, 9, 10],
    baseReward: 75,
    stepReward: 12,
    singleRun: true,
    label: (t) => `Hit a ${t}× combo in one run`,
  },
  {
    metric: 'drones',
    tier: 'hard',
    targets: [10, 12, 15],
    baseReward: 75,
    stepReward: 10,
    label: (t) => `Clear ${t} hover drones today`,
  },
  {
    metric: 'slides',
    tier: 'hard',
    targets: [14, 18, 22],
    baseReward: 70,
    stepReward: 10,
    label: (t) => `Perform ${t} slides today`,
  },
];

/**
 * Deterministically generates 3 daily challenges (easy, medium, hard)
 * seeded by UTC date key, guaranteeing distinct metrics across all 3 slots.
 */
export function generateDailyMissions(dateKey = getTodayUtcKey()): MissionDef[] {
  const rng = createSeededRng(hashStringSeed(`daily_v2_${dateKey}`));
  const usedMetrics = new Set<MissionDef['metric']>();
  const tiers: Array<'easy' | 'medium' | 'hard'> = ['easy', 'medium', 'hard'];
  const result: MissionDef[] = [];

  for (const tier of tiers) {
    const candidates = DAILY_TEMPLATES.filter(
      (t) => t.tier === tier && !usedMetrics.has(t.metric)
    );
    const pool = candidates.length > 0 ? candidates : DAILY_TEMPLATES.filter((t) => t.tier === tier);
    const tpl = pool[Math.floor(rng() * pool.length)];
    const targetIdx = Math.floor(rng() * tpl.targets.length);
    const target = tpl.targets[targetIdx];
    const rewardCoins = tpl.baseReward + targetIdx * tpl.stepReward;

    usedMetrics.add(tpl.metric);
    result.push({
      id: `d_${dateKey}_${tier}_${tpl.metric}_${target}`,
      title: tpl.label(target),
      target,
      rewardCoins,
      metric: tpl.metric,
      isDaily: true,
      tier,
      singleRun: tpl.singleRun,
    });
  }

  return result;
}

export function getDailyGoals(dateKey = getTodayUtcKey()): MissionDef[] {
  return generateDailyMissions(dateKey);
}

export function getDailyResetCountdown(now = new Date()): {
  hours: number;
  minutes: number;
  label: string;
} {
  const nextUtcMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const diffMs = Math.max(0, nextUtcMidnight - now.getTime());
  const totalMinutes = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return {
    hours,
    minutes,
    label: `${hours}h ${String(minutes).padStart(2, '0')}m`,
  };
}

function applyMetric(
  current: number,
  metric: MissionDef['metric'],
  run: RunSummary,
  singleRun = false
): number {
  const runVal =
    metric === 'distance'
      ? Math.round(run.distanceMeters)
      : metric === 'coins'
      ? run.coins
      : metric === 'slides'
      ? run.slidesPerformed
      : metric === 'drones'
      ? run.dronesCleared
      : metric === 'runs'
      ? 1
      : run.maxCombo;

  if (metric === 'combo' || singleRun) {
    return Math.max(current, runVal);
  }
  return current + runVal;
}

export function applyRunToProgress(
  prev: PlayerProgress,
  run: RunSummary,
  today = getTodayUtcKey()
): { next: PlayerProgress; unlockedAchievements: string[]; completedMissions: string[] } {
  const next: PlayerProgress = {
    ...prev,
    unlockedSkins: [...prev.unlockedSkins],
    unlockedAchievements: [...prev.unlockedAchievements],
    claimedMissions: [...prev.claimedMissions],
    dailyProgress: prev.dailyDate === today ? { ...prev.dailyProgress } : {},
    dailyClaimed: prev.dailyDate === today ? [...prev.dailyClaimed] : [],
    dailyDate: today,
    missionProgress: { ...prev.missionProgress },
  };

  next.bestScore = Math.max(next.bestScore, run.score);
  next.bestDistance = Math.max(next.bestDistance, Math.round(run.distanceMeters));
  next.bestSurvivalSec = Math.max(next.bestSurvivalSec, Math.round(run.survivalSec * 10) / 10);
  next.totalCoins += run.coins;
  next.bankCoins += run.coins;
  next.totalRuns += 1;
  next.totalDistance += Math.round(run.distanceMeters);
  next.totalSlides += run.slidesPerformed;
  next.totalDronesCleared += run.dronesCleared;
  next.totalShieldsBlocked += run.shieldsBlocked;

  const completedMissions: string[] = [];
  for (const m of CORE_MISSIONS) {
    if (next.claimedMissions.includes(m.id)) continue;
    const updated = applyMetric(next.missionProgress[m.id] ?? 0, m.metric, run, m.singleRun);
    next.missionProgress[m.id] = updated;
    if (updated >= m.target) {
      next.claimedMissions.push(m.id);
      next.bankCoins += m.rewardCoins;
      completedMissions.push(m.title);
    }
  }

  const dailyMissions = generateDailyMissions(today);
  for (const d of dailyMissions) {
    if (next.dailyClaimed.includes(d.id)) continue;
    const updated = applyMetric(next.dailyProgress[d.id] ?? 0, d.metric, run, d.singleRun);
    next.dailyProgress[d.id] = updated;
    if (updated >= d.target) {
      next.dailyClaimed.push(d.id);
      next.bankCoins += d.rewardCoins;
      completedMissions.push(`${d.title} (Daily)`);
    }
  }

  const allDailyDone = dailyMissions.every((d) => next.dailyClaimed.includes(d.id));
  if (allDailyDone && !next.dailyClaimed.includes(DAILY_SWEEP_FLAG)) {
    next.dailyClaimed.push(DAILY_SWEEP_FLAG);
    next.bankCoins += DAILY_SWEEP_BONUS_COINS;
    completedMissions.push(`Daily Sweep Bonus (+${DAILY_SWEEP_BONUS_COINS} coins)`);
  }

  const unlockedAchievements: string[] = [];
  const check = (id: string, condition: boolean) => {
    if (condition && !next.unlockedAchievements.includes(id)) {
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) {
        next.unlockedAchievements.push(id);
        next.bankCoins += def.rewardCoins;
        unlockedAchievements.push(def.title);
      }
    }
  };

  check('first_run', next.totalRuns >= 1);
  check('reach_foundry', run.distanceMeters >= 420);
  check('reach_skyway', run.distanceMeters >= 920);
  check('combo_10', run.maxCombo >= 10);
  check('coin_hoarder', next.totalCoins >= 150);
  check('shield_save', run.shieldsBlocked >= 1 || next.totalShieldsBlocked >= 1);
  check('survivor_60', run.survivalSec >= 60);
  check('score_5000', run.score >= 5000);

  if (next.unlockedAchievements.length >= 4 && !next.unlockedSkins.includes('mint')) {
    next.unlockedSkins.push('mint');
  }

  return { next, unlockedAchievements, completedMissions };
}

export function purchaseOrEquipSkin(
  prev: PlayerProgress,
  skinId: string
): { next: PlayerProgress; ok: boolean; message: string } {
  const palette = COSMETIC_PALETTES.find((p) => p.id === skinId);
  if (!palette) return { next: prev, ok: false, message: 'Palette not found.' };

  if (prev.unlockedSkins.includes(skinId)) {
    return {
      next: { ...prev, equippedSkin: skinId },
      ok: true,
      message: `${palette.name} equipped.`,
    };
  }

  if (palette.requirement) {
    return { next: prev, ok: false, message: palette.requirement };
  }

  if (prev.bankCoins < palette.costCoins) {
    return {
      next: prev,
      ok: false,
      message: `Need ${palette.costCoins - prev.bankCoins} more coins.`,
    };
  }

  return {
    next: {
      ...prev,
      bankCoins: prev.bankCoins - palette.costCoins,
      unlockedSkins: [...prev.unlockedSkins, skinId],
      equippedSkin: skinId,
    },
    ok: true,
    message: `${palette.name} unlocked and equipped.`,
  };
}

import {
  DEFAULT_KEY_BINDINGS,
  DEFAULT_SETTINGS,
  type GameSettings,
  type PlayerProgress,
} from './types';

const SETTINGS_KEY = 'neon_runner_settings_v2';
const PROGRESS_KEY = 'neon_runner_progress_v2';

const memoryStore = new Map<string, string>();
let storageAvailableCache: boolean | null = null;

export function isBrowserStorageAvailable(): boolean {
  if (storageAvailableCache !== null) return storageAvailableCache;
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      storageAvailableCache = false;
      return false;
    }
    const probeKey = '__nr_probe__';
    window.localStorage.setItem(probeKey, '1');
    window.localStorage.removeItem(probeKey);
    storageAvailableCache = true;
    return true;
  } catch {
    storageAvailableCache = false;
    return false;
  }
}

export function safeGetItem(key: string): string | null {
  try {
    if (isBrowserStorageAvailable()) {
      return window.localStorage.getItem(key);
    }
  } catch {
    storageAvailableCache = false;
  }
  return memoryStore.get(key) ?? null;
}

export function safeSetItem(key: string, value: string): boolean {
  memoryStore.set(key, value);
  try {
    if (isBrowserStorageAvailable()) {
      window.localStorage.setItem(key, value);
      return true;
    }
  } catch {
    storageAvailableCache = false;
  }
  return false;
}

export function getTodayUtcKey(now = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createInitialProgress(today = getTodayUtcKey()): PlayerProgress {
  return {
    bestScore: 0,
    bestDistance: 0,
    bestSurvivalSec: 0,
    totalCoins: 0,
    bankCoins: 0,
    totalRuns: 0,
    totalDistance: 0,
    totalSlides: 0,
    totalDronesCleared: 0,
    totalShieldsBlocked: 0,
    unlockedSkins: ['courier'],
    equippedSkin: 'courier',
    unlockedAchievements: [],
    claimedMissions: [],
    dailyDate: today,
    dailyProgress: {},
    dailyClaimed: [],
    missionProgress: {},
  };
}

function clamp01(n: unknown, fallback: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

export function loadSettings(): GameSettings {
  const raw = safeGetItem(SETTINGS_KEY);
  if (!raw) return structuredClone(DEFAULT_SETTINGS);
  try {
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const bindings = parsed.keyBindings ?? DEFAULT_KEY_BINDINGS;
    return {
      sfxVolume: clamp01(parsed.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
      musicVolume: clamp01(parsed.musicVolume, DEFAULT_SETTINGS.musicVolume),
      muted: Boolean(parsed.muted),
      reducedMotion: Boolean(parsed.reducedMotion),
      screenShake: parsed.screenShake !== false,
      nickname: typeof parsed.nickname === 'string' ? parsed.nickname.slice(0, 18) : '',
      keyBindings: {
        jump: Array.isArray(bindings.jump) && bindings.jump.length > 0 ? bindings.jump : DEFAULT_KEY_BINDINGS.jump,
        slide: Array.isArray(bindings.slide) && bindings.slide.length > 0 ? bindings.slide : DEFAULT_KEY_BINDINGS.slide,
        dash: Array.isArray(bindings.dash) && bindings.dash.length > 0 ? bindings.dash : DEFAULT_KEY_BINDINGS.dash,
        shield: Array.isArray(bindings.shield) && bindings.shield.length > 0 ? bindings.shield : DEFAULT_KEY_BINDINGS.shield,
        pause: Array.isArray(bindings.pause) && bindings.pause.length > 0 ? bindings.pause : DEFAULT_KEY_BINDINGS.pause,
        restart: Array.isArray(bindings.restart) && bindings.restart.length > 0 ? bindings.restart : DEFAULT_KEY_BINDINGS.restart,
      },
    };
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(settings: GameSettings): boolean {
  return safeSetItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadProgress(today = getTodayUtcKey()): PlayerProgress {
  const raw = safeGetItem(PROGRESS_KEY);
  if (!raw) return createInitialProgress(today);
  try {
    const p = JSON.parse(raw) as Partial<PlayerProgress>;
    const base = createInitialProgress(today);
    const merged: PlayerProgress = {
      ...base,
      ...p,
      bestScore: Math.max(0, Number(p.bestScore) || 0),
      bestDistance: Math.max(0, Number(p.bestDistance) || 0),
      bestSurvivalSec: Math.max(0, Number(p.bestSurvivalSec) || 0),
      totalCoins: Math.max(0, Number(p.totalCoins) || 0),
      bankCoins: Math.max(0, Number(p.bankCoins) || 0),
      totalRuns: Math.max(0, Number(p.totalRuns) || 0),
      totalDistance: Math.max(0, Number(p.totalDistance) || 0),
      totalSlides: Math.max(0, Number(p.totalSlides) || 0),
      totalDronesCleared: Math.max(0, Number(p.totalDronesCleared) || 0),
      totalShieldsBlocked: Math.max(0, Number(p.totalShieldsBlocked) || 0),
      unlockedSkins: Array.isArray(p.unlockedSkins) && p.unlockedSkins.includes('courier')
        ? p.unlockedSkins
        : ['courier'],
      equippedSkin: typeof p.equippedSkin === 'string' ? p.equippedSkin : 'courier',
      unlockedAchievements: Array.isArray(p.unlockedAchievements) ? p.unlockedAchievements : [],
      claimedMissions: Array.isArray(p.claimedMissions) ? p.claimedMissions : [],
      dailyDate: typeof p.dailyDate === 'string' ? p.dailyDate : today,
      dailyProgress: p.dailyProgress && typeof p.dailyProgress === 'object' ? p.dailyProgress : {},
      dailyClaimed: Array.isArray(p.dailyClaimed) ? p.dailyClaimed : [],
      missionProgress: p.missionProgress && typeof p.missionProgress === 'object' ? p.missionProgress : {},
    };
    if (merged.dailyDate !== today) {
      merged.dailyDate = today;
      merged.dailyProgress = {};
      merged.dailyClaimed = [];
    }
    return merged;
  } catch {
    return createInitialProgress(today);
  }
}

export function saveProgress(progress: PlayerProgress): boolean {
  return safeSetItem(PROGRESS_KEY, JSON.stringify(progress));
}

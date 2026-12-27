export type GameMode = 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAMEOVER';

export type DistrictId = 'rooftop' | 'industrial' | 'skyway';

export interface DistrictSpec {
  id: DistrictId;
  name: string;
  minMeters: number;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  horizonGlow: string;
  accent: string;
  accentAlt: string;
  buildingFar: string;
  buildingMid: string;
  buildingNear: string;
  roadTop: string;
  roadBody: string;
  roadStripe: string;
  windowWarm: string;
  windowCool: string;
}

export const DISTRICTS: DistrictSpec[] = [
  {
    id: 'rooftop',
    name: 'Harbor Rooftops',
    minMeters: 0,
    skyTop: '#0d1328',
    skyMid: '#182447',
    skyBottom: '#33294d',
    horizonGlow: '#ff9666',
    accent: '#2ee6d6',
    accentAlt: '#ffb35c',
    buildingFar: '#141c36',
    buildingMid: '#1c2645',
    buildingNear: '#232f52',
    roadTop: '#2c365a',
    roadBody: '#151b30',
    roadStripe: '#ffd06b',
    windowWarm: '#ffc875',
    windowCool: '#5de8e0',
  },
  {
    id: 'industrial',
    name: 'Foundry District',
    minMeters: 420,
    skyTop: '#16111c',
    skyMid: '#2d1c2b',
    skyBottom: '#593330',
    horizonGlow: '#ff8248',
    accent: '#ffb647',
    accentAlt: '#ff5d6c',
    buildingFar: '#1f1621',
    buildingMid: '#2a1d28',
    buildingNear: '#352530',
    roadTop: '#47363e',
    roadBody: '#1f171d',
    roadStripe: '#ffb647',
    windowWarm: '#ff9b54',
    windowCool: '#ffe18a',
  },
  {
    id: 'skyway',
    name: 'Cloudline Skyway',
    minMeters: 920,
    skyTop: '#0c1933',
    skyMid: '#14335a',
    skyBottom: '#2d4b73',
    horizonGlow: '#7fe9ff',
    accent: '#70f2ff',
    accentAlt: '#ff85b3',
    buildingFar: '#102442',
    buildingMid: '#173156',
    buildingNear: '#203f6b',
    roadTop: '#315482',
    roadBody: '#132542',
    roadStripe: '#7ef3ff',
    windowWarm: '#ffdfa0',
    windowCool: '#8ef8ff',
  },
];

export const PHYSICS = {
  FIXED_DT: 1 / 60,
  MAX_FRAME_DT: 0.05,
  MAX_CATCHUP_STEPS: 4,
  GROUND_Y: 0, // World Y = 0 is road surface, negative Y is UP
  PLAYER_X: 190, // Canonical horizontal position in virtual viewport (1280x720)
  VIRTUAL_WIDTH: 1280,
  VIRTUAL_HEIGHT: 720,
  GROUND_SCREEN_Y: 560, // Baseline Y in virtual 720p coordinates
  BASE_SPEED: 430, // px/sec
  MAX_SPEED: 860, // px/sec
  SPEED_RAMP_PER_SEC: 4.9,
  PIXELS_PER_METER: 22,
  GRAVITY: 2350, // px/sec^2
  JUMP_VELOCITY: -815, // px/sec (apex ~141px)
  DOUBLE_JUMP_VELOCITY: -755,
  FAST_FALL_VELOCITY: 1120,
  JUMP_CUT_MULTIPLIER: 0.48,
  COYOTE_TIME: 0.11,
  JUMP_BUFFER_TIME: 0.13,
  SLIDE_DURATION: 0.56,
  PLAYER_STAND_W: 40,
  PLAYER_STAND_H: 74,
  PLAYER_SLIDE_W: 62,
  PLAYER_SLIDE_H: 36,
  // Forgiving inner hurtbox inset relative to visual body
  HURTBOX_INSET_X: 8,
  HURTBOX_INSET_Y: 6,
  DASH_DURATION: 0.24,
  DASH_COOLDOWN: 3.2,
  DASH_SPEED_MULT: 1.85,
  DASH_RECOVERY_INVULN: 0.14,
  SHIELD_DURATION: 7.5,
  SHIELD_COOLDOWN: 11.0,
  SHIELD_BREAK_INVULN: 0.65,
  HITSTOP_HEAVY: 0.055,
  HITSTOP_SHIELD: 0.045,
} as const;

export type ObstacleKind = 'spike' | 'gate' | 'gap' | 'drone' | 'platform' | 'laser';

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  x: number; // world X relative to run start
  y: number; // world Y offset from ground (negative = above ground)
  w: number;
  h: number;
  // For drones/lasers
  baseY: number;
  phase: number;
  amp: number;
  passed: boolean;
  nearMissed: boolean;
  warned: boolean;
}

export interface Coin {
  id: number;
  x: number;
  y: number; // negative = above ground
  collected: boolean;
  bobPhase: number;
  value: number;
}

export type PlayerAction = 'jump' | 'doubleJump' | 'slide' | 'dash' | 'shield' | 'jumpRelease';

export interface ReplayInputEvent {
  tick: number;
  action: PlayerAction;
}

export interface RunSummary {
  score: number;
  distanceMeters: number;
  coins: number;
  maxCombo: number;
  survivalSec: number;
  district: DistrictId;
  bestScore: number;
  isNewBest: boolean;
  dronesCleared: number;
  slidesPerformed: number;
  shieldsBlocked: number;
  causeOfEnd: string;
  tickCount: number;
  seed: number;
  sessionId: string | null;
  events: ReplayInputEvent[];
  newlyUnlockedAchievements: string[];
  completedMissions: string[];
}

export interface KeyBindings {
  jump: string[];
  slide: string[];
  dash: string[];
  shield: string[];
  pause: string[];
  restart: string[];
}

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  jump: ['Space', 'KeyW', 'ArrowUp'],
  slide: ['KeyS', 'ArrowDown'],
  dash: ['ShiftLeft', 'ShiftRight', 'KeyX'],
  shield: ['KeyE'],
  pause: ['KeyP', 'Escape'],
  restart: ['KeyR'],
};

export interface GameSettings {
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  muted: boolean;
  reducedMotion: boolean;
  screenShake: boolean;
  keyBindings: KeyBindings;
  nickname: string;
}

export const DEFAULT_SETTINGS: GameSettings = {
  sfxVolume: 0.72,
  musicVolume: 0.34,
  muted: false,
  reducedMotion: false,
  screenShake: true,
  keyBindings: DEFAULT_KEY_BINDINGS,
  nickname: '',
};

export interface CosmeticPalette {
  id: string;
  name: string;
  description: string;
  costCoins: number;
  jacket: string;
  jacketShade: string;
  scarf: string;
  visor: string;
  sneaker: string;
  trail: string;
  requirement?: string;
}

export interface MissionDef {
  id: string;
  title: string;
  target: number;
  rewardCoins: number;
  metric: 'distance' | 'coins' | 'combo' | 'slides' | 'drones' | 'runs';
  isDaily?: boolean;
  tier?: 'easy' | 'medium' | 'hard';
  singleRun?: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
}

export interface PlayerProgress {
  bestScore: number;
  bestDistance: number;
  bestSurvivalSec: number;
  totalCoins: number;
  bankCoins: number;
  totalRuns: number;
  totalDistance: number;
  totalSlides: number;
  totalDronesCleared: number;
  totalShieldsBlocked: number;
  unlockedSkins: string[];
  equippedSkin: string;
  unlockedAchievements: string[];
  claimedMissions: string[];
  dailyDate: string;
  dailyProgress: Record<string, number>;
  dailyClaimed: string[];
  missionProgress: Record<string, number>;
}

export interface HudSnapshot {
  mode: GameMode;
  score: number;
  distanceMeters: number;
  coins: number;
  combo: number;
  comboTimer: number; // 0..1
  speedKmh: number;
  survivalSec: number;
  district: DistrictSpec;
  dashReadyRatio: number; // 0..1 (1 = ready)
  dashCooldownLeft: number;
  shieldReadyRatio: number; // 0..1 (1 = ready)
  shieldCooldownLeft: number;
  shieldActiveLeft: number;
  jumpsLeft: number;
  bestScore: number;
  muted: boolean;
  noticeText: string;
}

export interface LeaderboardEntry {
  id: string;
  nickname: string;
  score: number;
  distanceMeters: number;
  coins: number;
  survivalSec: number;
  district: DistrictId;
  createdAt: string;
  verified: boolean;
}

export type LeaderboardPeriod = 'daily' | 'weekly' | 'alltime';

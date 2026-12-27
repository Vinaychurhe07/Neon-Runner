/**
 * Platform Adapter Architecture
 * Isolates Standalone Web Demo, CrazyGames HTML5 SDK v3, and Poki HTML5 SDK v2
 * behind one consistent interface.
 *
 * - Standalone build: enables Express replay-validated leaderboard; zero portal SDK calls.
 * - CrazyGames build: uses window.CrazyGames.SDK (v3); disables external leaderboard requests.
 * - Poki build: uses window.PokiSDK (v2); disables external leaderboard requests.
 *
 * All SDK calls fail softly so Basic Launch and adblock sessions remain fully playable.
 */

export type BuildTarget = 'web' | 'crazygames' | 'poki';

export interface AdBreakHooks {
  onPause: () => void;
  onResume: () => void;
}

export interface PlatformAdapter {
  readonly name: 'standalone' | 'crazygames' | 'poki';
  init(): Promise<void>;
  gameLoadingFinished(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  happyTime(): void;
  supportsExternalLeaderboard(): boolean;
  supportsAds(): boolean;
  hasClaimedReward(rewardKey: string): boolean;
  commercialBreak(hooks: AdBreakHooks): Promise<void>;
  rewardedBreak(rewardKey: string, hooks: AdBreakHooks): Promise<boolean>;
}

interface CrazyGamesAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
}

interface CrazyGamesGlobal {
  SDK?: {
    init?: () => Promise<void>;
    environment?: string;
    game?: {
      gameplayStart?: () => void;
      gameplayStop?: () => void;
      happytime?: () => void | Promise<void>;
    };
    ad?: {
      requestAd?: (adType: 'midgame' | 'rewarded', callbacks: CrazyGamesAdCallbacks) => void;
    };
  };
}

interface PokiSdkGlobal {
  init?: () => Promise<void>;
  gameLoadingFinished?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  commercialBreak?: (onStart?: () => void) => Promise<void>;
  rewardedBreak?: (onStart?: () => void) => Promise<boolean>;
}

function getWindow(): (Window & { CrazyGames?: CrazyGamesGlobal; PokiSDK?: PokiSdkGlobal }) | null {
  if (typeof window === 'undefined') return null;
  return window as Window & { CrazyGames?: CrazyGamesGlobal; PokiSDK?: PokiSdkGlobal };
}

export class StandaloneAdapter implements PlatformAdapter {
  readonly name = 'standalone' as const;

  async init(): Promise<void> {
    // Standalone web build: no external SDK bootstrap required.
  }

  gameLoadingFinished(): void {
    // No-op on standalone web build.
  }

  gameplayStart(): void {
    // No-op on standalone web build.
  }

  gameplayStop(): void {
    // No-op on standalone web build.
  }

  happyTime(): void {
    // No-op on standalone web build.
  }

  supportsExternalLeaderboard(): boolean {
    return true;
  }

  supportsAds(): boolean {
    return false;
  }

  hasClaimedReward(_rewardKey: string): boolean {
    return false;
  }

  async commercialBreak(_hooks: AdBreakHooks): Promise<void> {
    // No ads in standalone web demo.
  }

  async rewardedBreak(_rewardKey: string, _hooks: AdBreakHooks): Promise<boolean> {
    return false;
  }
}

/**
 * CrazyGames HTML5 SDK v3 Adapter
 * Docs: https://docs.crazygames.com/
 */
export class CrazyGamesAdapter implements PlatformAdapter {
  readonly name = 'crazygames' as const;
  private initialized = false;
  private gameplayActive = false;
  private adInProgress = false;
  private claimedRewards = new Set<string>();
  private loadingReported = false;

  async init(): Promise<void> {
    const win = getWindow();
    const sdk = win?.CrazyGames?.SDK;
    if (!sdk?.init) return;
    try {
      await sdk.init();
      this.initialized = true;
    } catch {
      // Basic Launch & local testing remain fully playable even if SDK init fails.
      this.initialized = false;
    }
  }

  gameLoadingFinished(): void {
    if (this.loadingReported) return;
    this.loadingReported = true;
    // CrazyGames SDK v3 tracks loading via gameplayStart; kept as interface hook.
  }

  gameplayStart(): void {
    if (!this.initialized || this.gameplayActive) return;
    this.gameplayActive = true;
    try {
      getWindow()?.CrazyGames?.SDK?.game?.gameplayStart?.();
    } catch {
      // Safe no-op on SDK failure.
    }
  }

  gameplayStop(): void {
    if (!this.initialized || !this.gameplayActive) return;
    this.gameplayActive = false;
    try {
      getWindow()?.CrazyGames?.SDK?.game?.gameplayStop?.();
    } catch {
      // Safe no-op on SDK failure.
    }
  }

  happyTime(): void {
    if (!this.initialized) return;
    try {
      const res = getWindow()?.CrazyGames?.SDK?.game?.happytime?.();
      if (res && typeof (res as Promise<void>).catch === 'function') {
        (res as Promise<void>).catch(() => {});
      }
    } catch {
      // Safe no-op on SDK failure.
    }
  }

  supportsExternalLeaderboard(): boolean {
    return false;
  }

  supportsAds(): boolean {
    return this.initialized && typeof getWindow()?.CrazyGames?.SDK?.ad?.requestAd === 'function';
  }

  hasClaimedReward(rewardKey: string): boolean {
    return this.claimedRewards.has(rewardKey);
  }

  async commercialBreak(hooks: AdBreakHooks): Promise<void> {
    if (!this.supportsAds() || this.adInProgress) return;
    const requestAd = getWindow()?.CrazyGames?.SDK?.ad?.requestAd;
    if (!requestAd) return;

    this.adInProgress = true;
    this.gameplayStop();
    hooks.onPause();

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      try {
        requestAd('midgame', {
          adStarted: () => hooks.onPause(),
          adFinished: finish,
          adError: finish,
        });
      } catch {
        finish();
      }
    });

    this.adInProgress = false;
    hooks.onResume();
  }

  async rewardedBreak(rewardKey: string, hooks: AdBreakHooks): Promise<boolean> {
    if (!rewardKey || this.claimedRewards.has(rewardKey) || this.adInProgress) {
      return false;
    }
    if (!this.supportsAds()) return false;
    const requestAd = getWindow()?.CrazyGames?.SDK?.ad?.requestAd;
    if (!requestAd) return false;

    this.adInProgress = true;
    this.gameplayStop();
    hooks.onPause();

    const earned = await new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };
      try {
        requestAd('rewarded', {
          adStarted: () => hooks.onPause(),
          adFinished: () => finish(true),
          adError: () => finish(false),
        });
      } catch {
        finish(false);
      }
    });

    this.adInProgress = false;
    if (earned) {
      this.claimedRewards.add(rewardKey);
    }
    hooks.onResume();
    return earned;
  }
}

/**
 * Poki HTML5 SDK v2 Adapter
 * Docs: https://sdk.poki.com/
 */
export class PokiAdapter implements PlatformAdapter {
  readonly name = 'poki' as const;
  private initialized = false;
  private gameplayActive = false;
  private adInProgress = false;
  private claimedRewards = new Set<string>();
  private loadingReported = false;

  async init(): Promise<void> {
    const sdk = getWindow()?.PokiSDK;
    if (!sdk?.init) return;
    try {
      await sdk.init();
      this.initialized = true;
    } catch {
      // Poki guideline: always load and keep the game playable even if SDK init fails.
      this.initialized = false;
    }
  }

  gameLoadingFinished(): void {
    if (this.loadingReported) return;
    this.loadingReported = true;
    try {
      getWindow()?.PokiSDK?.gameLoadingFinished?.();
    } catch {
      // Safe no-op on SDK failure.
    }
  }

  gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    try {
      getWindow()?.PokiSDK?.gameplayStart?.();
    } catch {
      // Safe no-op on SDK failure.
    }
  }

  gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    try {
      getWindow()?.PokiSDK?.gameplayStop?.();
    } catch {
      // Safe no-op on SDK failure.
    }
  }

  happyTime(): void {
    // Poki SDK v2 does not define happyTime.
  }

  supportsExternalLeaderboard(): boolean {
    return false;
  }

  supportsAds(): boolean {
    const sdk = getWindow()?.PokiSDK;
    return this.initialized && (typeof sdk?.commercialBreak === 'function' || typeof sdk?.rewardedBreak === 'function');
  }

  hasClaimedReward(rewardKey: string): boolean {
    return this.claimedRewards.has(rewardKey);
  }

  async commercialBreak(hooks: AdBreakHooks): Promise<void> {
    const sdk = getWindow()?.PokiSDK;
    if (!this.initialized || !sdk?.commercialBreak || this.adInProgress) return;

    this.adInProgress = true;
    this.gameplayStop();
    hooks.onPause();

    try {
      await sdk.commercialBreak(() => hooks.onPause());
    } catch {
      // Keep game responsive if adbreak fails or is blocked.
    } finally {
      this.adInProgress = false;
      hooks.onResume();
    }
  }

  async rewardedBreak(rewardKey: string, hooks: AdBreakHooks): Promise<boolean> {
    if (!rewardKey || this.claimedRewards.has(rewardKey) || this.adInProgress) {
      return false;
    }
    const sdk = getWindow()?.PokiSDK;
    if (!this.initialized || !sdk?.rewardedBreak) return false;

    this.adInProgress = true;
    this.gameplayStop();
    hooks.onPause();

    let earned = false;
    try {
      earned = Boolean(await sdk.rewardedBreak(() => hooks.onPause()));
    } catch {
      earned = false;
    } finally {
      this.adInProgress = false;
      if (earned) {
        this.claimedRewards.add(rewardKey);
      }
      hooks.onResume();
    }
    return earned;
  }
}

export function getBuildTarget(): BuildTarget {
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_TARGET as string | undefined)
      : undefined;
  if (raw === 'crazygames') return 'crazygames';
  if (raw === 'poki') return 'poki';
  return 'web';
}

export function createPlatformAdapter(target: BuildTarget = getBuildTarget()): PlatformAdapter {
  if (target === 'crazygames') return new CrazyGamesAdapter();
  if (target === 'poki') return new PokiAdapter();
  return new StandaloneAdapter();
}

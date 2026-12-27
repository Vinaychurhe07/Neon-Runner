/**
 * Platform Adapter Interface
 * Keeps standalone web builds isolated from future CrazyGames / Poki SDK builds.
 * No external SDK requests are made in standalone mode.
 */
export interface PlatformAdapter {
  readonly name: 'standalone' | 'crazygames' | 'poki';
  init(): Promise<void>;
  gameplayStart(): void;
  gameplayStop(): void;
  happyTime(): void;
  supportsExternalLeaderboard(): boolean;
}

export class StandaloneAdapter implements PlatformAdapter {
  readonly name = 'standalone' as const;

  async init(): Promise<void> {
    // Standalone web build: no external SDK bootstrap required.
  }

  gameplayStart(): void {
    // Hook point for portal analytics/lifecycle when compiled for a portal.
  }

  gameplayStop(): void {
    // Hook point for pause/game-over portal lifecycle events.
  }

  happyTime(): void {
    // Hook point for milestone celebrations.
  }

  supportsExternalLeaderboard(): boolean {
    return true;
  }
}

export function createPlatformAdapter(): PlatformAdapter {
  return new StandaloneAdapter();
}

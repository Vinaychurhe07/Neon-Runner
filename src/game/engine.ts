import { createPlatformAdapter, type PlatformAdapter } from './adapters';
import { SynthAudio } from './audio';
import { getDistrictForMeters } from './patterns';
import { GameRenderer } from './renderer';
import { createSimulation, stepSimulation, type SimEvent, type SimulationState } from './simulation';
import {
  DISTRICTS,
  PHYSICS,
  type GameMode,
  type GameSettings,
  type HudSnapshot,
  type PlayerAction,
  type ReplayInputEvent,
  type RunSummary,
} from './types';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onModeChange: (mode: GameMode) => void;
  onRunEnd: (summary: RunSummary) => void;
  onAdapterReady?: () => void;
}

export class NeonRunnerEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new GameRenderer();
  private audio = new SynthAudio();
  private adapter: PlatformAdapter = createPlatformAdapter();
  private callbacks: EngineCallbacks;
  private settings: GameSettings;
  private bestScore = 0;

  private mode: GameMode = 'TITLE';
  private sim: SimulationState;
  private simEvents: SimEvent[] = [];
  private tickActions: PlayerAction[] = [];
  private recordedEvents: ReplayInputEvent[] = [];
  private sessionId: string | null = null;

  private rafId: number | null = null;
  private lastTimeMs = 0;
  private accumulator = 0;
  private hitstopTimer = 0;
  private deathDelayTimer = 0;
  private hudEmitTimer = 0;
  private noticeText = '';
  private noticeTimer = 0;

  private viewportW = 1280;
  private viewportH = 720;
  private resizeObs: ResizeObserver | null = null;
  private heldKeys = new Set<string>();
  private jumpHeld = false;
  private touchStartY: number | null = null;
  private activeSessionPromise: Promise<void> | null = null;
  private prefetchedSession: { seed: number; sessionId: string } | null = null;
  private adSuspended = false;
  private runsSinceBreak = 0;

  constructor(
    canvas: HTMLCanvasElement,
    settings: GameSettings,
    bestScore: number,
    equippedSkin: string,
    callbacks: EngineCallbacks
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    this.ctx = ctx;
    this.settings = settings;
    this.bestScore = bestScore;
    this.callbacks = callbacks;

    this.renderer.setPalette(equippedSkin);
    this.audio.configure(settings);
    this.sim = createSimulation(this.randomSeed());

    this.bindEvents();
    this.handleResize();
    this.syncBodyState();
    this.emitHud(true);
    this.adapter
      .init()
      .catch(() => {})
      .finally(() => {
        this.adapter.gameLoadingFinished();
        this.callbacks.onAdapterReady?.();
      });
    if (this.adapter.supportsExternalLeaderboard()) {
      this.prefetchRunSession();
    }

    this.lastTimeMs = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  private randomSeed(): number {
    return (Math.floor(Math.random() * 0x7fffffff) || 123456) >>> 0;
  }

  updateSettings(settings: GameSettings): void {
    this.settings = settings;
    this.audio.configure(settings);
  }

  setBestScore(best: number): void {
    this.bestScore = best;
  }

  setEquippedSkin(skinId: string): void {
    this.renderer.setPalette(skinId);
  }

  toggleMute(): boolean {
    const nextMuted = !this.settings.muted;
    this.settings = { ...this.settings, muted: nextMuted };
    this.audio.configure(this.settings);
    this.emitHud(true);
    return nextMuted;
  }

  getAdapterName(): PlatformAdapter['name'] {
    return this.adapter.name;
  }

  supportsExternalLeaderboard(): boolean {
    return this.adapter.supportsExternalLeaderboard();
  }

  supportsAds(): boolean {
    return this.adapter.supportsAds();
  }

  hasClaimedReward(rewardKey: string): boolean {
    return this.adapter.hasClaimedReward(rewardKey);
  }

  private setAdSuspended(active: boolean): void {
    this.adSuspended = active;
    this.heldKeys.clear();
    this.jumpHeld = false;
    this.lastTimeMs = performance.now();
    this.accumulator = 0;
    if (active) {
      this.audio.suspendForAd();
    } else {
      this.audio.resumeFromAd();
    }
  }

  async requestCommercialBreakOnRetry(): Promise<void> {
    if (this.adSuspended) return;
    if (this.adapter.supportsAds() && this.runsSinceBreak >= 3) {
      this.runsSinceBreak = 0;
      await this.adapter.commercialBreak({
        onPause: () => this.setAdSuspended(true),
        onResume: () => this.setAdSuspended(false),
      });
    }
    this.startRun();
  }

  async requestRewardedBonus(rewardKey: string): Promise<boolean> {
    if (this.adSuspended || !this.adapter.supportsAds()) return false;
    return this.adapter.rewardedBreak(rewardKey, {
      onPause: () => this.setAdSuspended(true),
      onResume: () => this.setAdSuspended(false),
    });
  }

  private prefetchRunSession(): void {
    if (!this.adapter.supportsExternalLeaderboard()) return;
    if (this.activeSessionPromise || this.prefetchedSession) return;
    this.activeSessionPromise = this.requestRunSession()
      .then((res) => {
        if (res.sessionId) {
          this.prefetchedSession = { seed: res.seed, sessionId: res.sessionId };
        }
      })
      .finally(() => {
        this.activeSessionPromise = null;
      });
  }

  /**
   * Fetch a signed server session & deterministic seed for online leaderboard
   * replay validation. Falls back cleanly to a local seed when offline.
   */
  private async requestRunSession(): Promise<{ seed: number; sessionId: string | null }> {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 2000);
      const res = await fetch('/api/leaderboard/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
      });
      window.clearTimeout(timeout);
      if (!res.ok) return { seed: this.randomSeed(), sessionId: null };
      const data = (await res.json()) as { seed?: number; sessionId?: string };
      if (typeof data.seed === 'number' && data.seed > 0 && typeof data.sessionId === 'string') {
        return { seed: data.seed, sessionId: data.sessionId };
      }
    } catch {
      // Offline or standalone static hosting: run seamlessly with local seed
    }
    return { seed: this.randomSeed(), sessionId: null };
  }

  startRun(): void {
    if (this.adSuspended) return;
    this.audio.unlock();
    this.heldKeys.clear();
    this.jumpHeld = false;
    this.tickActions.length = 0;
    this.recordedEvents.length = 0;
    this.hitstopTimer = 0;
    this.deathDelayTimer = 0;
    this.accumulator = 0;

    let initialSeed = this.randomSeed();
    if (this.adapter.supportsExternalLeaderboard() && this.prefetchedSession) {
      initialSeed = this.prefetchedSession.seed;
      this.sessionId = this.prefetchedSession.sessionId;
      this.prefetchedSession = null;
    } else {
      this.sessionId = null;
    }

    this.sim = createSimulation(initialSeed);
    this.renderer.resetEffects();
    this.audio.setDistrict('rooftop');
    this.audio.startMusic();
    this.setMode('PLAYING');
    this.adapter.gameplayStart();

    if (this.adapter.supportsExternalLeaderboard() && !this.sessionId && !this.activeSessionPromise) {
      this.activeSessionPromise = this.requestRunSession()
        .then((res) => {
          if (
            this.mode === 'PLAYING' &&
            !this.sessionId &&
            res.sessionId &&
            this.sim.tick <= 45 &&
            this.recordedEvents.length === 0
          ) {
            this.sim = createSimulation(res.seed);
            this.sessionId = res.sessionId;
          } else if (res.sessionId) {
            this.prefetchedSession = { seed: res.seed, sessionId: res.sessionId };
          }
        })
        .finally(() => {
          this.activeSessionPromise = null;
        });
    }
  }

  pause(): void {
    if (this.mode !== 'PLAYING') return;
    this.heldKeys.clear();
    this.jumpHeld = false;
    this.audio.stopMusic();
    this.adapter.gameplayStop();
    this.setMode('PAUSED');
  }

  resume(): void {
    if (this.mode !== 'PAUSED' || this.adSuspended) return;
    this.audio.unlock();
    this.lastTimeMs = performance.now();
    this.accumulator = 0;
    this.audio.startMusic();
    this.adapter.gameplayStart();
    this.setMode('PLAYING');
  }

  returnToTitle(): void {
    if (this.adSuspended) return;
    this.heldKeys.clear();
    this.jumpHeld = false;
    this.audio.stopMusic();
    this.adapter.gameplayStop();
    this.sim = createSimulation(this.randomSeed());
    this.renderer.resetEffects();
    this.setMode('TITLE');
  }

  triggerAction(action: PlayerAction): void {
    if (this.adSuspended) return;
    this.audio.unlock();
    if (this.mode !== 'PLAYING') return;
    if (action === 'jump') this.jumpHeld = true;
    if (action === 'jumpRelease') this.jumpHeld = false;
    this.tickActions.push(action);
  }

  private setMode(next: GameMode): void {
    this.mode = next;
    this.syncBodyState();
    this.callbacks.onModeChange(next);
    this.emitHud(true);
  }

  private syncBodyState(): void {
    if (typeof document === 'undefined') return;
    const mapped =
      this.mode === 'TITLE'
        ? 'title'
        : this.mode === 'PLAYING'
        ? 'playing'
        : this.mode === 'PAUSED'
        ? 'paused'
        : 'gameover';
    document.body.dataset.state = mapped;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.addEventListener('touchstart', this.onTouchStart, { passive: true });
    this.canvas.addEventListener('touchend', this.onTouchEnd, { passive: true });

    this.resizeObs = new ResizeObserver(() => this.handleResize());
    if (this.canvas.parentElement) {
      this.resizeObs.observe(this.canvas.parentElement);
    }
  }

  destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.audio.stopMusic();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.removeEventListener('touchstart', this.onTouchStart);
    this.canvas.removeEventListener('touchend', this.onTouchEnd);
    this.resizeObs?.disconnect();
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.viewportW = Math.max(320, rect.width);
    this.viewportH = Math.max(240, rect.height);
    this.canvas.width = Math.round(this.viewportW * dpr);
    this.canvas.height = Math.round(this.viewportH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private matchesBinding(code: string, list: string[]): boolean {
    return list.includes(code);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    // Allow typing inside nickname or form inputs without hijacking keys
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
      return;
    }

    const code = e.code;
    const kb = this.settings.keyBindings;

    if (
      this.matchesBinding(code, kb.jump) ||
      this.matchesBinding(code, kb.slide) ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    const isFresh = !this.heldKeys.has(code);
    this.heldKeys.add(code);
    if (!isFresh) return;

    if (this.adSuspended) return;

    this.audio.unlock();

    if (this.mode === 'TITLE') {
      if (code === 'Enter' || code === 'Space') {
        this.startRun();
      }
      return;
    }

    if (this.mode === 'GAMEOVER') {
      if (this.matchesBinding(code, kb.restart) || code === 'Enter' || code === 'Space') {
        void this.requestCommercialBreakOnRetry();
      }
      return;
    }

    if (this.matchesBinding(code, kb.pause)) {
      if (this.mode === 'PLAYING') this.pause();
      else if (this.mode === 'PAUSED') this.resume();
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.mode !== 'PLAYING') return;

    if (this.matchesBinding(code, kb.jump)) {
      this.jumpHeld = true;
      this.tickActions.push('jump');
    } else if (this.matchesBinding(code, kb.slide)) {
      this.tickActions.push('slide');
    } else if (this.matchesBinding(code, kb.dash)) {
      this.tickActions.push('dash');
    } else if (this.matchesBinding(code, kb.shield)) {
      this.tickActions.push('shield');
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    this.heldKeys.delete(code);
    if (this.mode === 'PLAYING' && this.matchesBinding(code, this.settings.keyBindings.jump)) {
      if (this.jumpHeld) {
        this.jumpHeld = false;
        this.tickActions.push('jumpRelease');
      }
    }
  };

  private onBlur = (): void => {
    // Always clear held keys on focus loss so inputs never stick
    this.heldKeys.clear();
    this.jumpHeld = false;
  };

  private onVisibilityChange = (): void => {
    this.heldKeys.clear();
    this.jumpHeld = false;
    if (document.hidden && this.mode === 'PLAYING') {
      this.pause();
    }
  };

  private onTouchStart = (e: TouchEvent): void => {
    if (this.mode !== 'PLAYING') return;
    if (e.touches.length > 0) {
      this.touchStartY = e.touches[0].clientY;
    }
  };

  private onTouchEnd = (e: TouchEvent): void => {
    if (this.mode !== 'PLAYING' || this.touchStartY === null) return;
    const endY = e.changedTouches[0]?.clientY ?? this.touchStartY;
    const deltaY = endY - this.touchStartY;
    this.touchStartY = null;
    if (deltaY > 42) {
      this.triggerAction('slide');
    } else if (deltaY < -36) {
      this.triggerAction('jump');
    }
  };

  private handleSimEvents(events: SimEvent[]): void {
    const rm = this.settings.reducedMotion;
    const shake = this.settings.screenShake && !rm;

    for (const ev of events) {
      const px = ev.x ?? PHYSICS.PLAYER_X;
      const py = PHYSICS.GROUND_SCREEN_Y + (ev.y ?? this.sim.playerY);
      switch (ev.type) {
        case 'jump':
          this.audio.playJump(false);
          this.renderer.spawnBurst(px, py, 6, '#e2ebff', 60, 170, 320, 3.5, rm);
          break;
        case 'doubleJump':
          this.audio.playJump(true);
          this.renderer.spawnBurst(px, py - 8, 10, '#2ee6d6', 80, 220, 220, 3.5, rm);
          break;
        case 'land':
          this.audio.playLand();
          this.renderer.spawnBurst(px, py, 5, '#c9d7f5', 45, 130, 180, 3, rm);
          break;
        case 'slide':
          this.audio.playSlide();
          this.renderer.spawnBurst(px - 10, py, 6, '#ffb35c', 80, 190, 260, 3, rm);
          break;
        case 'dash':
          this.audio.playDash();
          this.renderer.addTrauma(0.28, shake);
          this.renderer.spawnBurst(px - 16, py - 34, 14, '#2ee6d6', 110, 310, 120, 4, rm);
          break;
        case 'shieldOn':
          this.audio.playShieldOn();
          this.renderer.spawnBurst(px, py - 36, 12, '#70f2ff', 90, 220, 0, 3.5, rm);
          break;
        case 'shieldBreak':
          this.audio.playShieldBreak();
          this.hitstopTimer = PHYSICS.HITSTOP_SHIELD;
          this.renderer.addTrauma(0.55, shake);
          this.renderer.spawnBurst(px, py - 36, 22, '#70f2ff', 140, 380, 300, 4.5, rm);
          this.renderer.spawnFloatingText(px, py - 74, 'SHIELD SAVED', '#70f2ff');
          break;
        case 'coin':
          this.audio.playCoin(ev.combo ?? 1);
          this.renderer.spawnBurst(px, py, 5, '#ffd059', 60, 180, 180, 3, rm);
          break;
        case 'nearMiss':
          this.audio.playNearMiss();
          this.renderer.spawnFloatingText(px, py - 84, `CLOSE CALL · ${ev.combo}×`, '#ffb35c');
          break;
        case 'droneClear':
          this.audio.playNearMiss();
          this.renderer.spawnFloatingText(px, py - 92, `DRONE CLEARED +${35 * (ev.combo ?? 1)}`, '#2ee6d6');
          break;
        case 'droneWarn':
          this.audio.playDroneWarn();
          break;
        case 'districtChange': {
          if (ev.district) {
            const spec = DISTRICTS.find((d) => d.id === ev.district);
            this.audio.setDistrict(ev.district);
            this.audio.playDistrictChange();
            if (spec) this.renderer.showDistrictBanner(spec.name);
          }
          break;
        }
        case 'crash':
          this.audio.playCrash();
          this.audio.stopMusic();
          this.hitstopTimer = PHYSICS.HITSTOP_HEAVY;
          this.deathDelayTimer = 0.52;
          this.renderer.addTrauma(0.85, shake);
          this.renderer.spawnBurst(px, py - 34, 28, '#ff6b6b', 120, 420, 480, 5, rm);
          this.adapter.gameplayStop();
          break;
      }
    }
  }

  private frame = (nowMs: number): void => {
    const rawDt = Math.max(0, (nowMs - this.lastTimeMs) / 1000);
    this.lastTimeMs = nowMs;
    const clampedDt = Math.min(rawDt, PHYSICS.MAX_FRAME_DT);

    if (this.adSuspended) {
      this.rafId = requestAnimationFrame(this.frame);
      return;
    }

    if (this.noticeTimer > 0) {
      this.noticeTimer = Math.max(0, this.noticeTimer - clampedDt);
      if (this.noticeTimer === 0) this.noticeText = '';
    }

    if (this.mode === 'TITLE') {
      // Atmospheric live-world cruise on Title Screen (player invulnerable & smooth)
      this.sim.worldX += 210 * clampedDt;
      this.sim.gaitPhase += 210 * clampedDt * 0.048;
      this.sim.playerY = 0;
      this.sim.grounded = true;
      this.sim.obstacles.length = 0;
      this.sim.coinItems.length = 0;
      this.sim.eyeBlinkTimer -= clampedDt;
      if (this.sim.eyeBlinkTimer < -0.14) this.sim.eyeBlinkTimer = 2.8;
      this.renderer.updateEffects(clampedDt, this.sim, this.settings.reducedMotion);
    } else if (this.mode === 'PLAYING') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - clampedDt);
      } else if (this.deathDelayTimer > 0) {
        this.deathDelayTimer = Math.max(0, this.deathDelayTimer - clampedDt);
        this.renderer.updateEffects(clampedDt, this.sim, this.settings.reducedMotion);
        if (this.deathDelayTimer <= 0) {
          this.finalizeRun();
        }
      } else {
        this.accumulator += clampedDt;
        let steps = 0;
        while (this.accumulator >= PHYSICS.FIXED_DT && steps < PHYSICS.MAX_CATCHUP_STEPS) {
          this.simEvents.length = 0;
          const actionsForTick = this.tickActions.length > 0 ? this.tickActions.splice(0) : [];
          // Record exact tick inputs for deterministic server replay verification
          const nextTick = this.sim.tick + 1;
          for (const a of actionsForTick) {
            this.recordedEvents.push({ tick: nextTick, action: a });
          }
          stepSimulation(this.sim, PHYSICS.FIXED_DT, actionsForTick, this.simEvents);
          this.handleSimEvents(this.simEvents);
          this.accumulator -= PHYSICS.FIXED_DT;
          steps += 1;
          if (!this.sim.alive) {
            this.accumulator = 0;
            break;
          }
        }
        if (steps >= PHYSICS.MAX_CATCHUP_STEPS) {
          this.accumulator = 0;
        }
        this.renderer.updateEffects(clampedDt, this.sim, this.settings.reducedMotion);
      }

      this.hudEmitTimer += clampedDt;
      if (this.hudEmitTimer >= 0.08) {
        this.hudEmitTimer = 0;
        this.emitHud(false);
      }
    }

    if (this.mode !== 'PAUSED') {
      this.renderer.render(this.ctx, this.viewportW, this.viewportH, this.sim, this.settings.reducedMotion);
    }
    this.rafId = requestAnimationFrame(this.frame);
  };

  private finalizeRun(): void {
    const isNewBest = this.sim.score > this.bestScore;
    const summary: RunSummary = {
      score: this.sim.score,
      distanceMeters: Math.round(this.sim.distanceMeters),
      coins: this.sim.coins,
      maxCombo: this.sim.maxCombo,
      survivalSec: Math.round(this.sim.survivalSec * 10) / 10,
      district: this.sim.district,
      bestScore: Math.max(this.bestScore, this.sim.score),
      isNewBest,
      dronesCleared: this.sim.dronesCleared,
      slidesPerformed: this.sim.slidesPerformed,
      shieldsBlocked: this.sim.shieldHitsBlocked,
      causeOfEnd: this.sim.causeOfEnd,
      tickCount: this.sim.tick,
      seed: this.sim.seed,
      sessionId: this.sessionId,
      events: [...this.recordedEvents],
      newlyUnlockedAchievements: [],
      completedMissions: [],
    };
    this.runsSinceBreak += 1;
    this.adapter.gameplayStop();
    if (isNewBest && this.sim.score >= 150) {
      this.adapter.happyTime();
    }
    this.setMode('GAMEOVER');
    this.callbacks.onRunEnd(summary);
    if (this.adapter.supportsExternalLeaderboard()) {
      this.prefetchRunSession();
    }
  }

  private emitHud(force: boolean): void {
    void force;
    const d = getDistrictForMeters(this.sim.distanceMeters);
    this.callbacks.onHudUpdate({
      mode: this.mode,
      score: Math.round(this.sim.score),
      distanceMeters: Math.round(this.sim.distanceMeters),
      coins: Math.round(this.sim.coins),
      combo: this.sim.combo,
      comboTimer: Math.max(0, Math.min(1, this.sim.comboTimerSec / 3.2)),
      speedKmh: Math.round(this.sim.speed * 0.085),
      survivalSec: this.sim.survivalSec,
      district: d,
      dashReadyRatio: 1 - Math.min(1, this.sim.dashCooldown / PHYSICS.DASH_COOLDOWN),
      dashCooldownLeft: this.sim.dashCooldown,
      shieldReadyRatio: 1 - Math.min(1, this.sim.shieldCooldown / PHYSICS.SHIELD_COOLDOWN),
      shieldCooldownLeft: this.sim.shieldCooldown,
      shieldActiveLeft: this.sim.shieldTimer,
      jumpsLeft: this.sim.jumpsLeft,
      bestScore: Math.max(this.bestScore, Math.round(this.sim.score)),
      muted: this.settings.muted,
      noticeText: this.noticeText,
    });
  }
}

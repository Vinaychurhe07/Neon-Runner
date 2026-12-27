import { useEffect, useRef, useState } from 'react';
import { GameOverModal } from './components/GameOverModal';
import { GarageModal } from './components/GarageModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { PauseModal } from './components/PauseModal';
import { PlayingHud } from './components/PlayingHud';
import { SettingsModal } from './components/SettingsModal';
import { TitleOverlay } from './components/TitleOverlay';
import { getBuildTarget } from './game/adapters';
import { NeonRunnerEngine } from './game/engine';
import { applyRunToProgress, purchaseOrEquipSkin } from './game/progression';
import {
  isBrowserStorageAvailable,
  loadProgress,
  loadSettings,
  saveProgress,
  saveSettings,
} from './game/storage';
import {
  DISTRICTS,
  type GameMode,
  type GameSettings,
  type HudSnapshot,
  type PlayerAction,
  type PlayerProgress,
  type RunSummary,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  mode: 'TITLE',
  score: 0,
  distanceMeters: 0,
  coins: 0,
  combo: 1,
  comboTimer: 0,
  speedKmh: 37,
  survivalSec: 0,
  district: DISTRICTS[0],
  dashReadyRatio: 1,
  dashCooldownLeft: 0,
  shieldReadyRatio: 1,
  shieldCooldownLeft: 0,
  shieldActiveLeft: 0,
  jumpsLeft: 2,
  bestScore: 0,
  muted: false,
  noticeText: '',
};

type SubModal = 'none' | 'settings' | 'garage' | 'leaderboard';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<NeonRunnerEngine | null>(null);
  const [storageAvailable] = useState(() => isBrowserStorageAvailable());

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [mode, setMode] = useState<GameMode>('TITLE');
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    bestScore: loadProgress().bestScore,
    muted: loadSettings().muted,
  }));
  const [lastSummary, setLastSummary] = useState<RunSummary | null>(null);
  const [modal, setModal] = useState<SubModal>('none');
  const [claimedRewardKeys, setClaimedRewardKeys] = useState<string[]>([]);
  const [platformCaps, setPlatformCaps] = useState(() => {
    const target = getBuildTarget();
    return {
      externalLeaderboard: target === 'web',
      adsAvailable: false,
    };
  });

  // Keep latest progress in a ref so the mounted canvas engine callback never resets
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new NeonRunnerEngine(
      canvas,
      settingsRef.current,
      progressRef.current.bestScore,
      progressRef.current.equippedSkin,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onModeChange: (nextMode) => {
          setMode(nextMode);
          if (nextMode === 'PLAYING') setModal('none');
        },
        onRunEnd: (summary) => {
          const { next, unlockedAchievements, completedMissions } = applyRunToProgress(
            progressRef.current,
            summary
          );
          saveProgress(next);
          setProgress(next);
          engine.setBestScore(next.bestScore);
          setLastSummary({
            ...summary,
            bestScore: next.bestScore,
            newlyUnlockedAchievements: unlockedAchievements,
            completedMissions,
          });
        },
        onAdapterReady: () => {
          setPlatformCaps({
            externalLeaderboard: engine.supportsExternalLeaderboard(),
            adsAvailable: engine.supportsAds(),
          });
        },
      }
    );

    engineRef.current = engine;

    // Support ?autostart=1 to launch directly into gameplay
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        engine.startRun();
      }
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  function updateSettings(next: GameSettings) {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
  }

  function handleSelectSkin(skinId: string) {
    const res = purchaseOrEquipSkin(progress, skinId);
    if (res.ok) {
      setProgress(res.next);
      saveProgress(res.next);
      engineRef.current?.setEquippedSkin(res.next.equippedSkin);
    }
    return { ok: res.ok, message: res.message };
  }

  function handleToggleMute() {
    if (!engineRef.current) return;
    const muted = engineRef.current.toggleMute();
    const next = { ...settings, muted };
    setSettings(next);
    saveSettings(next);
  }

  function handleTouchAction(action: PlayerAction) {
    engineRef.current?.triggerAction(action);
  }

  function handleGrantBonusCoins(amount: number) {
    const prev = progressRef.current;
    const next: PlayerProgress = {
      ...prev,
      bankCoins: prev.bankCoins + amount,
      totalCoins: prev.totalCoins + amount,
    };
    progressRef.current = next;
    saveProgress(next);
    setProgress(next);
  }

  function handleRetry() {
    void engineRef.current?.requestCommercialBreakOnRetry();
  }

  async function handleWatchRewardedAd(rewardKey: string): Promise<boolean> {
    if (!engineRef.current) return false;
    if (claimedRewardKeys.includes(rewardKey) || engineRef.current.hasClaimedReward(rewardKey)) {
      return false;
    }
    const earned = await engineRef.current.requestRewardedBonus(rewardKey);
    if (earned) {
      setClaimedRewardKeys((prev) => (prev.includes(rewardKey) ? prev : [...prev, rewardKey]));
      handleGrantBonusCoins(25);
    }
    return earned;
  }

  const currentRewardKey = lastSummary ? `run_bonus_${lastSummary.seed}_${lastSummary.tickCount}` : '';
  const currentRewardClaimed = currentRewardKey
    ? claimedRewardKeys.includes(currentRewardKey) ||
      Boolean(engineRef.current?.hasClaimedReward(currentRewardKey))
    : false;

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0d1124]">
      {/* Isolated full-bleed canvas container */}
      <div className="fixed inset-0">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          className="block w-full h-full"
          aria-label="Neon Runner game playfield"
        />
      </div>

      {/* Title Screen */}
      {mode === 'TITLE' && (
        <TitleOverlay
          bestScore={progress.bestScore}
          keyBindings={settings.keyBindings}
          storageAvailable={storageAvailable}
          supportsExternalLeaderboard={platformCaps.externalLeaderboard}
          onStart={() => engineRef.current?.startRun()}
          onOpenLeaderboard={() => setModal('leaderboard')}
          onOpenGarage={() => setModal('garage')}
          onOpenSettings={() => setModal('settings')}
        />
      )}

      {/* Active Gameplay HUD */}
      {mode === 'PLAYING' && (
        <PlayingHud
          hud={hud}
          keyBindings={settings.keyBindings}
          onPause={() => engineRef.current?.pause()}
          onToggleMute={handleToggleMute}
          onTouchAction={handleTouchAction}
        />
      )}

      {/* Pause Modal */}
      {mode === 'PAUSED' && modal === 'none' && (
        <PauseModal
          score={hud.score}
          distanceMeters={hud.distanceMeters}
          districtName={hud.district.name}
          onResume={() => engineRef.current?.resume()}
          onRestart={() => engineRef.current?.startRun()}
          onOpenSettings={() => setModal('settings')}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Game Over Modal */}
      {mode === 'GAMEOVER' && lastSummary && modal === 'none' && (
        <GameOverModal
          summary={lastSummary}
          initialNickname={settings.nickname}
          supportsExternalLeaderboard={platformCaps.externalLeaderboard}
          supportsAds={platformCaps.adsAvailable}
          rewardClaimed={currentRewardClaimed}
          onSaveNickname={(nick) => updateSettings({ ...settings, nickname: nick })}
          onWatchRewardedAd={
            platformCaps.adsAvailable ? () => handleWatchRewardedAd(currentRewardKey) : undefined
          }
          onRetry={handleRetry}
          onOpenLeaderboard={() => setModal('leaderboard')}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Sub-modals */}
      {modal === 'settings' && (
        <SettingsModal
          settings={settings}
          storageAvailable={storageAvailable}
          onChange={updateSettings}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'garage' && (
        <GarageModal
          progress={progress}
          onSelectSkin={handleSelectSkin}
          onClose={() => setModal('none')}
        />
      )}

      {platformCaps.externalLeaderboard && modal === 'leaderboard' && (
        <LeaderboardModal
          progress={progress}
          onClose={() => setModal('none')}
        />
      )}
    </main>
  );
}

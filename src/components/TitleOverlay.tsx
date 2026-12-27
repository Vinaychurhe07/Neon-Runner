import { Play, Settings, ShoppingBag, Trophy } from 'lucide-react';
import { NeonRunnerLogo } from './Icons';
import type { KeyBindings } from '../game/types';

function shortKey(code?: string): string {
  if (!code) return '?';
  if (code === 'Space') return 'Space';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Arrow')) return code.slice(5);
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift';
  return code;
}

interface TitleOverlayProps {
  bestScore: number;
  keyBindings: KeyBindings;
  storageAvailable: boolean;
  supportsExternalLeaderboard: boolean;
  onStart: () => void;
  onOpenLeaderboard: () => void;
  onOpenGarage: () => void;
  onOpenSettings: () => void;
}

export function TitleOverlay({
  bestScore,
  keyBindings,
  storageAvailable,
  supportsExternalLeaderboard,
  onStart,
  onOpenLeaderboard,
  onOpenGarage,
  onOpenSettings,
}: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-10 flex flex-col justify-between p-6 sm:p-10 lg:p-14 pointer-events-none">
      {/* Upper-left lockup anchored in calm sky negative space */}
      <div className="flex flex-col items-start max-w-lg mt-2 sm:mt-4 pointer-events-auto">
        <NeonRunnerLogo className="w-[270px] sm:w-[340px] lg:w-[390px] h-auto -ml-2" />

        {bestScore > 0 && (
          <p className="mt-2 ml-1 text-sm font-medium text-[#d9e4ff] hud-text-shadow tabular-nums">
            Personal Best · {bestScore.toLocaleString()} pts
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-[#ff6b4a] hover:bg-[#ff7f63] active:scale-[0.98] text-[#0d1124] font-display text-2xl font-extrabold tracking-wide shadow-[0_8px_28px_rgba(255,107,74,0.38)] transition-all cursor-pointer whitespace-nowrap"
          >
            <Play className="w-5 h-5 fill-current" />
            Play
          </button>

          {supportsExternalLeaderboard && (
            <button
              type="button"
              onClick={onOpenLeaderboard}
              aria-label="Rankings"
              className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-[#121933]/85 hover:bg-[#1b2447] text-[#f4f1ea] border border-[#c4d4f5]/20 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trophy className="w-4 h-4 text-[#ffd059]" />
              Rankings
            </button>
          )}

          <button
            type="button"
            onClick={onOpenGarage}
            aria-label="Loadout and Missions"
            className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-[#121933]/85 hover:bg-[#1b2447] text-[#f4f1ea] border border-[#c4d4f5]/20 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <ShoppingBag className="w-4 h-4 text-[#2ee6d6]" />
            Loadout
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings and Controls"
            className="inline-flex items-center justify-center w-11 h-11 rounded-lg bg-[#121933]/85 hover:bg-[#1b2447] text-[#f4f1ea] border border-[#c4d4f5]/20 transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>

        {!storageAvailable && (
          <p className="mt-3 text-xs text-[#ffd06b] hud-text-shadow">
            Browser storage is unavailable — progress is kept for this session only.
          </p>
        )}
      </div>

      {/* Flat borderless control hint & developer credit line in bottom safe margin */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs sm:text-sm text-[#e6eeff]/90 hud-text-shadow">
        <p className="font-medium tracking-wide">
          {shortKey(keyBindings.jump[0])} Jump (×2) · {shortKey(keyBindings.slide[0])} Slide ·{' '}
          {shortKey(keyBindings.dash[0])} Dash · {shortKey(keyBindings.shield[0])} Shield ·{' '}
          {shortKey(keyBindings.pause[0])} Pause
        </p>
        <p className="text-[#c5d3f2]/85 font-medium tracking-wide whitespace-nowrap">
          Game developer · Vinay Churhe
        </p>
      </div>
    </div>
  );
}

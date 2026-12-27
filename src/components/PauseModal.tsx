import { Home, Play, RotateCcw, Settings } from 'lucide-react';

interface PauseModalProps {
  score: number;
  distanceMeters: number;
  districtName: string;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({
  score,
  distanceMeters,
  districtName,
  onResume,
  onRestart,
  onOpenSettings,
  onReturnTitle,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070a18]/72">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game Paused"
        className="panel-surface w-full max-w-sm rounded-2xl p-6 text-[#f4f1ea]"
      >
        <h2 className="font-display text-4xl font-extrabold tracking-wide text-center">Paused</h2>
        <p className="mt-1 text-center text-sm text-[#aebee2] tabular-nums">
          {districtName} · {distanceMeters}m · {score.toLocaleString()} pts
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg bg-[#2ee6d6] hover:bg-[#52efe2] text-[#0d1124] font-display text-2xl font-extrabold tracking-wide cursor-pointer transition-colors"
          >
            <Play className="w-5 h-5 fill-current" />
            Resume
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#1d2748] hover:bg-[#27345e] text-[#f4f1ea] text-sm font-semibold cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Restart Run
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#161e38] hover:bg-[#202b4f] border border-[#c4d4f5]/15 text-[#dce6ff] text-sm font-medium cursor-pointer transition-colors"
            >
              <Settings className="w-4 h-4" />
              Settings
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#161e38] hover:bg-[#202b4f] border border-[#c4d4f5]/15 text-[#dce6ff] text-sm font-medium cursor-pointer transition-colors"
            >
              <Home className="w-4 h-4" />
              Title
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

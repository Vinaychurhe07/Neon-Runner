import { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { DEFAULT_KEY_BINDINGS, type GameSettings, type KeyBindings } from '../game/types';

function formatKey(code: string): string {
  if (code === 'Space') return 'Space';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Arrow')) return `${code.slice(5)} Arrow`;
  if (code === 'ShiftLeft') return 'Left Shift';
  if (code === 'ShiftRight') return 'Right Shift';
  return code;
}

const BIND_LABELS: Array<{ key: keyof KeyBindings; label: string }> = [
  { key: 'jump', label: 'Jump / Double Jump' },
  { key: 'slide', label: 'Slide / Fast-fall' },
  { key: 'dash', label: 'Dash' },
  { key: 'shield', label: 'Shield' },
  { key: 'pause', label: 'Pause' },
  { key: 'restart', label: 'Restart after crash' },
];

interface SettingsModalProps {
  settings: GameSettings;
  storageAvailable: boolean;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export function SettingsModal({ settings, storageAvailable, onChange, onClose }: SettingsModalProps) {
  const [rebinding, setRebinding] = useState<keyof KeyBindings | null>(null);

  useEffect(() => {
    if (!rebinding) return;
    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const nextBindings: KeyBindings = {
        ...settings.keyBindings,
        [rebinding]: [e.code],
      };
      onChange({ ...settings, keyBindings: nextBindings });
      setRebinding(null);
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [rebinding, settings, onChange]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#070a18]/80 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settings and Controls"
        className="panel-surface w-full max-w-lg rounded-2xl p-6 text-[#f4f1ea]"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-3xl font-extrabold tracking-wide">Settings & Controls</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-9 h-9 rounded-lg bg-[#182140] hover:bg-[#233059] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Audio */}
        <section className="mt-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#b9c8ea]">Audio</h3>
            <label className="inline-flex items-center gap-2 text-xs text-[#dce6ff] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.muted}
                onChange={(e) => onChange({ ...settings, muted: e.target.checked })}
                className="accent-[#2ee6d6] w-4 h-4"
              />
              Mute all
            </label>
          </div>

          <div className="grid grid-cols-[110px_1fr_44px] items-center gap-3 text-sm">
            <label htmlFor="sfx-vol" className="text-[#dce6ff]">Effects</label>
            <input
              id="sfx-vol"
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={settings.sfxVolume}
              onChange={(e) => onChange({ ...settings, sfxVolume: Number(e.target.value) })}
              className="range-slider"
            />
            <span className="text-right text-xs text-[#9eb0d6] tabular-nums">
              {Math.round(settings.sfxVolume * 100)}%
            </span>
          </div>

          <div className="grid grid-cols-[110px_1fr_44px] items-center gap-3 text-sm">
            <label htmlFor="music-vol" className="text-[#dce6ff]">Music</label>
            <input
              id="music-vol"
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={settings.musicVolume}
              onChange={(e) => onChange({ ...settings, musicVolume: Number(e.target.value) })}
              className="range-slider"
            />
            <span className="text-right text-xs text-[#9eb0d6] tabular-nums">
              {Math.round(settings.musicVolume * 100)}%
            </span>
          </div>
        </section>

        {/* Accessibility */}
        <section className="mt-5 pt-4 border-t border-[#c4d4f5]/12 space-y-2.5">
          <h3 className="text-sm font-semibold text-[#b9c8ea]">Comfort & Motion</h3>
          <label className="flex items-center justify-between text-sm text-[#dce6ff] cursor-pointer">
            <span>Reduced motion (disables shake, streaks, heavy particles)</span>
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) => onChange({ ...settings, reducedMotion: e.target.checked })}
              className="accent-[#2ee6d6] w-4 h-4"
            />
          </label>
          <label className="flex items-center justify-between text-sm text-[#dce6ff] cursor-pointer">
            <span>Camera impact shake</span>
            <input
              type="checkbox"
              checked={settings.screenShake}
              disabled={settings.reducedMotion}
              onChange={(e) => onChange({ ...settings, screenShake: e.target.checked })}
              className="accent-[#2ee6d6] w-4 h-4 disabled:opacity-40"
            />
          </label>
        </section>

        {/* Configurable Keys */}
        <section className="mt-5 pt-4 border-t border-[#c4d4f5]/12">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#b9c8ea]">Key Bindings</h3>
            <button
              type="button"
              onClick={() => onChange({ ...settings, keyBindings: DEFAULT_KEY_BINDINGS })}
              className="inline-flex items-center gap-1.5 text-xs text-[#9eb0d6] hover:text-[#f4f1ea] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset keys
            </button>
          </div>
          <div className="mt-2.5 divide-y divide-[#c4d4f5]/10">
            {BIND_LABELS.map(({ key, label }) => {
              const waiting = rebinding === key;
              const current = settings.keyBindings[key].map(formatKey).join(' / ');
              return (
                <div key={key} className="flex items-center justify-between py-2 text-sm">
                  <span className="text-[#dce6ff]">{label}</span>
                  <button
                    type="button"
                    onClick={() => setRebinding(waiting ? null : key)}
                    className={`px-3 py-1 rounded-md text-xs font-mono font-semibold cursor-pointer transition-colors ${
                      waiting
                        ? 'bg-[#2ee6d6] text-[#0d1124]'
                        : 'bg-[#192344] hover:bg-[#23315e] text-[#e6eeff] border border-[#c4d4f5]/18'
                    }`}
                  >
                    {waiting ? 'Press a key…' : current}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <p className="mt-4 pt-3 border-t border-[#c4d4f5]/12 text-xs text-[#8ea1c9]">
          {storageAvailable
            ? 'Preferences and progress are stored locally in your browser. Only scores you explicitly post are sent to the ranking server.'
            : 'Browser storage is blocked or full. Settings apply for this session only.'}
        </p>
      </div>
    </div>
  );
}

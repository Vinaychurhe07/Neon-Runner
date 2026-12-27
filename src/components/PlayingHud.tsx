import { Pause, Volume2, VolumeX } from 'lucide-react';
import { CoinIcon, DashIcon, ShieldIcon } from './Icons';
import type { HudSnapshot, KeyBindings, PlayerAction } from '../game/types';

function keyBadge(code?: string): string {
  if (!code) return '';
  if (code === 'Space') return 'SPACE';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Arrow')) return code.slice(5).toUpperCase();
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'SHIFT';
  return code.toUpperCase();
}

interface PlayingHudProps {
  hud: HudSnapshot;
  keyBindings: KeyBindings;
  onPause: () => void;
  onToggleMute: () => void;
  onTouchAction: (action: PlayerAction) => void;
}

export function PlayingHud({
  hud,
  keyBindings,
  onPause,
  onToggleMute,
  onTouchAction,
}: PlayingHudProps) {
  const dashReady = hud.dashReadyRatio >= 0.999;
  const shieldReady = hud.shieldReadyRatio >= 0.999;
  const shieldActive = hud.shieldActiveLeft > 0;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
      {/* Top perimeter clusters */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-left: Score hero + District / Distance / Combo */}
        <div className="flex flex-col">
          <div className="flex items-baseline gap-2.5">
            <span
              className="font-display text-4xl sm:text-5xl font-extrabold leading-none tracking-tight text-[#f4f1ea] hud-stroke-title tabular-nums"
              aria-label={`Score ${hud.score}`}
            >
              {hud.score.toLocaleString()}
            </span>
            {hud.combo > 1 && (
              <span className="font-display text-2xl sm:text-3xl font-bold text-[#ffb35c] hud-text-shadow tabular-nums">
                {hud.combo}×
              </span>
            )}
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs sm:text-sm font-medium text-[#d8e3ff] hud-text-shadow tabular-nums">
            <span>{hud.district.name}</span>
            <span aria-hidden="true">·</span>
            <span>{hud.distanceMeters}m</span>
            <span aria-hidden="true">·</span>
            <span>{hud.speedKmh} km/h</span>
          </div>
          {hud.combo > 1 && (
            <div className="mt-1.5 w-28 h-1 rounded-full bg-[#0b1024]/70 overflow-hidden">
              <div
                className="h-full bg-[#ffb35c] transition-transform duration-75 origin-left"
                style={{ transform: `scaleX(${hud.comboTimer})` }}
              />
            </div>
          )}
        </div>

        {/* Top-right: Coins + Mute & Pause icon buttons */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 pr-2">
            <CoinIcon className="w-5 h-5" />
            <span
              className="font-display text-3xl font-bold leading-none text-[#ffd059] hud-stroke-title tabular-nums"
              aria-label={`Coins ${hud.coins}`}
            >
              {hud.coins}
            </span>
          </div>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            className="pointer-events-auto w-10 h-10 rounded-lg bg-[#10162c]/82 hover:bg-[#1a2344] border border-[#c4d4f5]/20 flex items-center justify-center text-[#f4f1ea] transition-colors cursor-pointer"
          >
            {hud.muted ? <VolumeX className="w-4 h-4 text-[#ff8585]" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause game"
            className="pointer-events-auto w-10 h-10 rounded-lg bg-[#10162c]/82 hover:bg-[#1a2344] border border-[#c4d4f5]/20 flex items-center justify-center text-[#f4f1ea] transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bottom perimeter: Ability readiness & accessible mobile touch controls */}
      <div className="flex items-end justify-between gap-3">
        {/* Desktop ability indicators + Touch Dash/Shield buttons */}
        <div className="flex items-center gap-2.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.blur();
              onTouchAction('dash');
            }}
            aria-label={dashReady ? 'Activate Dash' : `Dash recharging ${hud.dashCooldownLeft.toFixed(1)}s`}
            className={`relative overflow-hidden flex items-center gap-2 px-3 py-2 min-h-[48px] rounded-lg border text-left transition-colors cursor-pointer ${
              dashReady
                ? 'bg-[#101c30]/88 border-[#2ee6d6]/70 text-[#f4f1ea]'
                : 'bg-[#10162c]/72 border-[#c4d4f5]/18 text-[#9fb0d4]'
            }`}
          >
            <div
              className="absolute inset-y-0 left-0 bg-[#2ee6d6]/18 origin-left transition-transform duration-75"
              style={{ transform: `scaleX(${hud.dashReadyRatio})`, width: '100%' }}
            />
            <DashIcon className="w-5 h-5 relative z-10 shrink-0" />
            <div className="relative z-10 leading-tight">
              <div className="text-[11px] font-semibold tracking-wider text-[#cfe0ff]">
                {keyBadge(keyBindings.dash[0])}
              </div>
              <div className="font-display text-sm font-bold tabular-nums">
                {dashReady ? 'DASH' : `${hud.dashCooldownLeft.toFixed(1)}s`}
              </div>
            </div>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.blur();
              onTouchAction('shield');
            }}
            aria-label={
              shieldActive
                ? `Shield active ${hud.shieldActiveLeft.toFixed(1)}s`
                : shieldReady
                ? 'Activate Shield'
                : `Shield recharging ${hud.shieldCooldownLeft.toFixed(1)}s`
            }
            className={`relative overflow-hidden flex items-center gap-2 px-3 py-2 min-h-[48px] rounded-lg border text-left transition-colors cursor-pointer ${
              shieldActive
                ? 'bg-[#153447]/92 border-[#70f2ff] text-[#ffffff]'
                : shieldReady
                ? 'bg-[#101c30]/88 border-[#70f2ff]/65 text-[#f4f1ea]'
                : 'bg-[#10162c]/72 border-[#c4d4f5]/18 text-[#9fb0d4]'
            }`}
          >
            <div
              className="absolute inset-y-0 left-0 bg-[#70f2ff]/20 origin-left transition-transform duration-75"
              style={{ transform: `scaleX(${shieldActive ? 1 : hud.shieldReadyRatio})`, width: '100%' }}
            />
            <ShieldIcon className="w-5 h-5 relative z-10 shrink-0" />
            <div className="relative z-10 leading-tight">
              <div className="text-[11px] font-semibold tracking-wider text-[#cfe0ff]">
                {keyBadge(keyBindings.shield[0])}
              </div>
              <div className="font-display text-sm font-bold tabular-nums">
                {shieldActive
                  ? `${hud.shieldActiveLeft.toFixed(1)}s`
                  : shieldReady
                  ? 'SHIELD'
                  : `${hud.shieldCooldownLeft.toFixed(1)}s`}
              </div>
            </div>
          </button>
        </div>

        {/* Touch Slide & Jump pads (always crisp and visible on smaller/touch screens) */}
        <div className="flex items-center gap-2.5 lg:hidden pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.blur();
              onTouchAction('slide');
            }}
            aria-label="Slide"
            className="min-w-[68px] min-h-[54px] px-4 rounded-xl bg-[#10162c]/86 active:bg-[#223057] border border-[#ffb35c]/55 text-[#f4f1ea] font-display text-lg font-bold tracking-wide cursor-pointer"
          >
            SLIDE
          </button>
          <button
            type="button"
            tabIndex={-1}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.blur();
              onTouchAction('jump');
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              onTouchAction('jumpRelease');
            }}
            aria-label="Jump"
            className="min-w-[78px] min-h-[54px] px-4 rounded-xl bg-[#ff6b4a]/92 active:bg-[#ff8569] text-[#0d1124] font-display text-lg font-extrabold tracking-wide cursor-pointer"
          >
            JUMP
          </button>
        </div>

        {/* Subtle desktop jump-charge indicator */}
        <div className="hidden lg:flex items-center gap-2 text-xs text-[#d6e2ff]/80 hud-text-shadow">
          <span>Jumps</span>
          <span className="inline-flex gap-1" aria-label={`${hud.jumpsLeft} jumps remaining`}>
            <span
              className={`w-2.5 h-2.5 rounded-sm border border-[#0d1124] ${
                hud.jumpsLeft >= 1 ? 'bg-[#2ee6d6]' : 'bg-[#1a223d]'
              }`}
            />
            <span
              className={`w-2.5 h-2.5 rounded-sm border border-[#0d1124] ${
                hud.jumpsLeft >= 2 ? 'bg-[#2ee6d6]' : 'bg-[#1a223d]'
              }`}
            />
          </span>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Check, Lock, X } from 'lucide-react';
import {
  ACHIEVEMENTS,
  CORE_MISSIONS,
  COSMETIC_PALETTES,
  DAILY_SWEEP_BONUS_COINS,
  DAILY_SWEEP_FLAG,
  generateDailyMissions,
  getDailyResetCountdown,
} from '../game/progression';
import { CoinIcon } from './Icons';
import type { PlayerProgress } from '../game/types';

interface GarageModalProps {
  progress: PlayerProgress;
  onSelectSkin: (skinId: string) => { ok: boolean; message: string };
  onClose: () => void;
}

type Tab = 'loadout' | 'daily' | 'missions' | 'badges';

const TIER_META: Record<'easy' | 'medium' | 'hard', { label: string; color: string; bar: string }> = {
  easy: { label: 'Warm-up', color: 'text-[#2ee6d6]', bar: 'bg-[#2ee6d6]' },
  medium: { label: 'Momentum', color: 'text-[#ffb35c]', bar: 'bg-[#ffb35c]' },
  hard: { label: 'Challenge', color: 'text-[#ff7d6b]', bar: 'bg-[#ff7d6b]' },
};

export function GarageModal({ progress, onSelectSkin, onClose }: GarageModalProps) {
  const [tab, setTab] = useState<Tab>('loadout');
  const [feedback, setFeedback] = useState('');
  const [countdown, setCountdown] = useState(() => getDailyResetCountdown());
  const [barsReady, setBarsReady] = useState(false);

  const dailyMissions = generateDailyMissions(progress.dailyDate || undefined);
  const dailyDoneCount = dailyMissions.filter((m) => progress.dailyClaimed.includes(m.id)).length;
  const sweepClaimed = progress.dailyClaimed.includes(DAILY_SWEEP_FLAG);

  useEffect(() => {
    if (tab !== 'daily') {
      setBarsReady(false);
      return;
    }
    setCountdown(getDailyResetCountdown());
    // Defer one paint so scaleX transitions smoothly from 0 to actual progress
    const rafId = window.requestAnimationFrame(() => setBarsReady(true));
    const id = window.setInterval(() => setCountdown(getDailyResetCountdown()), 30_000);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(id);
    };
  }, [tab]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#070a18]/80 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Loadout and Progress"
        className="panel-surface w-full max-w-xl rounded-2xl p-6 text-[#f4f1ea]"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-extrabold tracking-wide">Loadout & Goals</h2>
            <p className="text-xs text-[#b9c8ea] inline-flex items-center gap-1.5 mt-0.5 tabular-nums">
              <CoinIcon className="w-4 h-4" />
              <span>{progress.bankCoins} coins available</span>
              <span aria-hidden="true">·</span>
              <span>
                {progress.unlockedAchievements.length}/{ACHIEVEMENTS.length} badges
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close loadout"
            className="w-9 h-9 rounded-lg bg-[#182140] hover:bg-[#233059] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented tabs */}
        <div className="mt-4 grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0b1024]" role="tablist" aria-label="Loadout sections">
          {(
            [
              { id: 'loadout', label: 'Outfits' },
              { id: 'daily', label: 'Daily' },
              { id: 'missions', label: 'Missions' },
              { id: 'badges', label: 'Badges' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => {
                setTab(item.id);
                setFeedback('');
              }}
              className={`py-2 px-1 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                tab === item.id
                  ? 'bg-[#212c52] text-[#f4f1ea]'
                  : 'text-[#9eb0d6] hover:text-[#f4f1ea]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {feedback && <p className="mt-3 text-xs text-[#2ee6d6]">{feedback}</p>}

        {tab === 'loadout' && (
          <div className="mt-4 space-y-2.5 max-h-[55vh] overflow-y-auto pr-1">
            {COSMETIC_PALETTES.map((p) => {
              const unlocked = progress.unlockedSkins.includes(p.id);
              const equipped = progress.equippedSkin === p.id;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-4 p-3 rounded-xl bg-[#111831] border border-[#c4d4f5]/12"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 rounded-lg overflow-hidden border border-[#0b1024]">
                      <div className="w-1/2 h-full" style={{ backgroundColor: p.jacket }} />
                      <div className="w-1/4 h-full" style={{ backgroundColor: p.scarf }} />
                      <div className="w-1/4 h-full" style={{ backgroundColor: p.visor }} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{p.name}</div>
                      <div className="text-xs text-[#9eb0d6] truncate">{p.description}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const res = onSelectSkin(p.id);
                      setFeedback(res.message);
                    }}
                    disabled={equipped}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      equipped
                        ? 'bg-[#2ee6d6]/20 text-[#2ee6d6] cursor-default'
                        : unlocked
                        ? 'bg-[#212c52] hover:bg-[#2c3b6b] text-[#f4f1ea]'
                        : p.requirement
                        ? 'bg-[#1a223d] text-[#9eb0d6]'
                        : 'bg-[#ffd059] hover:bg-[#ffdc7e] text-[#0d1124]'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Equipped
                      </>
                    ) : unlocked ? (
                      'Equip'
                    ) : p.requirement ? (
                      <>
                        <Lock className="w-3.5 h-3.5" /> Locked
                      </>
                    ) : (
                      <>
                        <CoinIcon className="w-3.5 h-3.5" /> {p.costCoins}
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'daily' && (
          <div className="mt-4 space-y-3 max-h-[55vh] overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#b9c8ea] tabular-nums">
              <span>
                {dailyDoneCount}/{dailyMissions.length} completed today
              </span>
              <span>Resets in {countdown.label} UTC</span>
            </div>

            <div className="space-y-2.5">
              {dailyMissions.map((m, idx) => {
                const rawVal = progress.dailyProgress[m.id] ?? 0;
                const val = Math.min(m.target, rawVal);
                const ratio = Math.max(0, Math.min(1, val / m.target));
                const done = progress.dailyClaimed.includes(m.id);
                const tier = TIER_META[m.tier ?? 'medium'];
                const scale = barsReady ? (done ? 1 : ratio) : 0;
                const delayMs = idx * 75;
                return (
                  <div
                    key={m.id}
                    className={`p-3.5 rounded-xl border transition-colors duration-300 ${
                      done
                        ? 'bg-[#122634] border-[#2ee6d6]/55 shadow-[0_0_24px_rgba(46,230,214,0.12)]'
                        : 'bg-[#111831] border-[#c4d4f5]/12'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        {done && (
                          <span
                            className="relative mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center"
                            aria-label="Completed"
                          >
                            <span
                              className="daily-check-glow pointer-events-none absolute -inset-1.5 rounded-full"
                              style={{ animationDelay: `${delayMs}ms` }}
                              aria-hidden="true"
                            />
                            <span
                              className="daily-check-pop relative flex h-6 w-6 items-center justify-center rounded-full bg-[#2ee6d6] text-[#0b1024] shadow-[0_0_12px_rgba(46,230,214,0.65)]"
                              style={{ animationDelay: `${delayMs}ms` }}
                            >
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </span>
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs text-[#9eb0d6]">
                            <span className={`font-semibold ${tier.color}`}>{tier.label}</span>
                            {m.singleRun && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Single run</span>
                              </>
                            )}
                            {done && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#2ee6d6] font-medium">Completed</span>
                              </>
                            )}
                          </div>
                          <div className="mt-0.5 text-sm font-medium text-[#f4f1ea]">{m.title}</div>
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-[#ffd059] tabular-nums whitespace-nowrap">
                        +{m.rewardCoins} coins
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2.5">
                      <div className="relative flex-1 h-2 rounded-full bg-[#0b1024] overflow-hidden">
                        <div
                          className={`daily-progress-fill relative h-full w-full rounded-full overflow-hidden ${
                            done
                              ? 'bg-[#2ee6d6] shadow-[0_0_10px_rgba(46,230,214,0.55)]'
                              : tier.bar
                          }`}
                          style={{
                            transform: `scaleX(${scale})`,
                            transitionDelay: `${delayMs}ms`,
                          }}
                        >
                          {scale > 0.02 && (
                            <span
                              className="daily-progress-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      </div>
                      <span className="text-[11px] text-[#9eb0d6] tabular-nums whitespace-nowrap">
                        {val}/{m.target}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Daily Sweep Bonus summary */}
            <div
              className={`flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl border text-xs transition-colors duration-300 ${
                sweepClaimed
                  ? 'bg-[#132a36] border-[#2ee6d6]/55 text-[#2ee6d6] shadow-[0_0_24px_rgba(46,230,214,0.14)]'
                  : 'bg-[#111831] border-[#c4d4f5]/12 text-[#b9c8ea]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {sweepClaimed && (
                  <span className="relative flex h-5 w-5 shrink-0 items-center justify-center" aria-label="Sweep bonus claimed">
                    <span className="daily-check-glow pointer-events-none absolute -inset-1.5 rounded-full" aria-hidden="true" />
                    <span className="daily-check-pop relative flex h-5 w-5 items-center justify-center rounded-full bg-[#2ee6d6] text-[#0b1024] shadow-[0_0_10px_rgba(46,230,214,0.65)]">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  </span>
                )}
                <span>
                  {sweepClaimed
                    ? 'Daily sweep bonus claimed — come back tomorrow for a fresh set.'
                    : 'Finish all 3 daily challenges for a sweep bonus'}
                </span>
              </div>
              <span className="shrink-0 font-semibold text-[#ffd059] tabular-nums whitespace-nowrap">
                +{DAILY_SWEEP_BONUS_COINS} coins
              </span>
            </div>
          </div>
        )}

        {tab === 'missions' && (
          <div className="mt-4 space-y-2 max-h-[55vh] overflow-y-auto pr-1">
            {CORE_MISSIONS.map((m) => {
              const val = Math.min(m.target, progress.missionProgress[m.id] ?? 0);
              const done = progress.claimedMissions.includes(m.id);
              return (
                <div key={m.id} className="p-3 rounded-xl bg-[#111831] border border-[#c4d4f5]/12">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className={done ? 'text-[#2ee6d6] font-medium' : 'text-[#f4f1ea]'}>
                      {done ? 'Completed · ' : ''}
                      {m.title}
                    </span>
                    <span className="shrink-0 text-xs text-[#ffd059] tabular-nums whitespace-nowrap">
                      +{m.rewardCoins} coins
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-[#0b1024] overflow-hidden">
                      <div
                        className="h-full bg-[#2ee6d6]"
                        style={{ width: `${Math.round((val / m.target) * 100)}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-[#9eb0d6] tabular-nums whitespace-nowrap">
                      {val}/{m.target}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'badges' && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[55vh] overflow-y-auto pr-1">
            {ACHIEVEMENTS.map((a) => {
              const unlocked = progress.unlockedAchievements.includes(a.id);
              return (
                <div
                  key={a.id}
                  className={`p-3 rounded-xl border ${
                    unlocked
                      ? 'bg-[#132536] border-[#2ee6d6]/40'
                      : 'bg-[#111831] border-[#c4d4f5]/10 opacity-70'
                  }`}
                >
                  <div className="flex items-center justify-between text-sm font-semibold">
                    <span>{a.title}</span>
                    <span className="text-xs text-[#ffd059] tabular-nums">+{a.rewardCoins}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#9eb0d6]">{a.description}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

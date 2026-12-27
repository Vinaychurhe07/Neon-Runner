import { useState, type FormEvent } from 'react';
import { Gift, Home, RotateCcw, Send, Trophy } from 'lucide-react';
import { submitVerifiedRun } from '../game/leaderboardApi';
import { DISTRICTS, type RunSummary } from '../game/types';

interface GameOverModalProps {
  summary: RunSummary;
  initialNickname: string;
  supportsExternalLeaderboard: boolean;
  supportsAds: boolean;
  rewardClaimed: boolean;
  onSaveNickname: (nickname: string) => void;
  onWatchRewardedAd?: () => Promise<boolean>;
  onRetry: () => void;
  onOpenLeaderboard: () => void;
  onReturnTitle: () => void;
}

export function GameOverModal({
  summary,
  initialNickname,
  supportsExternalLeaderboard,
  supportsAds,
  rewardClaimed,
  onSaveNickname,
  onWatchRewardedAd,
  onRetry,
  onOpenLeaderboard,
  onReturnTitle,
}: GameOverModalProps) {
  const [nickname, setNickname] = useState(initialNickname);
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [adLoading, setAdLoading] = useState(false);
  const [adStatus, setAdStatus] = useState<string | null>(null);

  const districtName = DISTRICTS.find((d) => d.id === summary.district)?.name ?? 'Harbor Rooftops';

  async function handleRewardClick() {
    if (!onWatchRewardedAd || adLoading || rewardClaimed) return;
    setAdLoading(true);
    setAdStatus(null);
    const earned = await onWatchRewardedAd();
    setAdLoading(false);
    if (earned) {
      setAdStatus('+25 coins added to your bank.');
    } else {
      setAdStatus('Ad unavailable or closed early — no reward granted.');
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = nickname.trim();
    if (trimmed.length < 2) {
      setSubmitMessage({ ok: false, text: 'Enter at least 2 characters for your nickname.' });
      return;
    }
    setSubmitting(true);
    setSubmitMessage(null);
    onSaveNickname(trimmed);
    const res = await submitVerifiedRun(trimmed, summary);
    setSubmitting(false);
    if (res.ok) {
      setSubmitted(true);
      const rankLabel = res.dailyRank ? ` · Daily Rank #${res.dailyRank}` : '';
      setSubmitMessage({ ok: true, text: `Verified & posted${rankLabel}` });
    } else {
      setSubmitMessage({ ok: false, text: res.error || 'Could not post score.' });
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070a18]/78 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Run Complete"
        className="panel-surface w-full max-w-md rounded-2xl p-6 text-[#f4f1ea]"
      >
        <div className="text-center">
          <p className="text-xs font-semibold tracking-wider text-[#ff8b70] uppercase">
            {summary.causeOfEnd || 'Run Ended'}
          </p>
          <h2 className="mt-1 font-display text-5xl font-extrabold leading-none tabular-nums">
            {summary.score.toLocaleString()}
          </h2>
          <p className="mt-1.5 text-sm text-[#b9c8ea] tabular-nums">
            {summary.isNewBest ? 'New Local Best · ' : 'Local Best · '}
            {summary.bestScore.toLocaleString()} pts
          </p>
        </div>

        {/* Clean unboxed stat strip */}
        <div className="mt-5 grid grid-cols-4 gap-2 py-3 border-y border-[#c4d4f5]/12 text-center">
          <div>
            <div className="text-[11px] text-[#9eb0d6]">Distance</div>
            <div className="font-display text-xl font-bold tabular-nums">{summary.distanceMeters}m</div>
          </div>
          <div>
            <div className="text-[11px] text-[#9eb0d6]">Coins</div>
            <div className="font-display text-xl font-bold text-[#ffd059] tabular-nums">{summary.coins}</div>
          </div>
          <div>
            <div className="text-[11px] text-[#9eb0d6]">Time</div>
            <div className="font-display text-xl font-bold tabular-nums">{summary.survivalSec.toFixed(1)}s</div>
          </div>
          <div>
            <div className="text-[11px] text-[#9eb0d6]">Combo</div>
            <div className="font-display text-xl font-bold text-[#ffb35c] tabular-nums">{summary.maxCombo}×</div>
          </div>
        </div>

        <p className="mt-3 text-xs text-center text-[#9eb0d6]">Reached {districtName}</p>

        {(summary.newlyUnlockedAchievements.length > 0 || summary.completedMissions.length > 0) && (
          <div className="mt-4 pt-3 border-t border-[#c4d4f5]/12 text-xs space-y-1">
            {summary.newlyUnlockedAchievements.map((title) => (
              <p key={title} className="text-[#ffd059]">
                Badge unlocked · {title}
              </p>
            ))}
            {summary.completedMissions.map((title) => (
              <p key={title} className="text-[#2ee6d6]">
                Goal complete · {title}
              </p>
            ))}
          </div>
        )}

        {/* Online Verified Score Submission (Standalone web demo only) */}
        {supportsExternalLeaderboard && (
          <form onSubmit={handleSubmit} className="mt-4 pt-4 border-t border-[#c4d4f5]/12">
            <label htmlFor="nr-nickname" className="block text-xs font-medium text-[#b9c8ea]">
              Post to Online Rankings (server replay verified)
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="nr-nickname"
                type="text"
                maxLength={18}
                value={nickname}
                disabled={submitted || submitting}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Public nickname"
                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#0b1024] border border-[#c4d4f5]/20 text-sm text-[#f4f1ea] placeholder-[#6e80a8]"
              />
              <button
                type="submit"
                disabled={submitted || submitting || !summary.sessionId}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2ee6d6] hover:bg-[#56f2e4] disabled:opacity-45 disabled:cursor-not-allowed text-[#0d1124] text-sm font-bold whitespace-nowrap cursor-pointer transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                {submitted ? 'Posted' : submitting ? 'Verifying…' : 'Post'}
              </button>
            </div>
            {!summary.sessionId && (
              <p className="mt-1.5 text-[11px] text-[#9eb0d6]">
                Offline run — saved locally only. Start a new run online to submit to rankings.
              </p>
            )}
            {submitMessage && (
              <p className={`mt-1.5 text-xs ${submitMessage.ok ? 'text-[#2ee6d6]' : 'text-[#ff8f8f]'}`}>
                {submitMessage.text}
              </p>
            )}
          </form>
        )}

        {/* Optional single-claim rewarded ad bonus (Portal builds with active SDK ads) */}
        {supportsAds && onWatchRewardedAd && (
          <div className="mt-4 pt-4 border-t border-[#c4d4f5]/12">
            <button
              type="button"
              disabled={adLoading || rewardClaimed}
              onClick={() => void handleRewardClick()}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#161e38] hover:bg-[#202b4f] disabled:opacity-55 disabled:cursor-not-allowed border border-[#ffd059]/40 text-[#ffd059] text-sm font-semibold cursor-pointer transition-colors"
            >
              <Gift className="w-4 h-4" />
              {rewardClaimed
                ? 'Bonus Claimed (+25 Coins)'
                : adLoading
                ? 'Playing Ad…'
                : 'Watch Ad · +25 Coins'}
            </button>
            {adStatus && <p className="mt-1.5 text-[11px] text-center text-[#b9c8ea]">{adStatus}</p>}
          </div>
        )}

        {/* Actions */}
        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onRetry();
            }}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg bg-[#ff6b4a] hover:bg-[#ff7f63] text-[#0d1124] font-display text-2xl font-extrabold tracking-wide cursor-pointer transition-colors"
          >
            <RotateCcw className="w-5 h-5" />
            Play Again
          </button>

          {supportsExternalLeaderboard ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#161e38] hover:bg-[#202b4f] border border-[#c4d4f5]/15 text-[#dce6ff] text-sm font-medium cursor-pointer transition-colors"
              >
                <Trophy className="w-4 h-4 text-[#ffd059]" />
                Rankings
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
          ) : (
            <button
              type="button"
              onClick={onReturnTitle}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#161e38] hover:bg-[#202b4f] border border-[#c4d4f5]/15 text-[#dce6ff] text-sm font-medium cursor-pointer transition-colors"
            >
              <Home className="w-4 h-4" />
              Title
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

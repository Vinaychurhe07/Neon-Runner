import { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { fetchLeaderboard } from '../game/leaderboardApi';
import type { LeaderboardEntry, LeaderboardPeriod, PlayerProgress } from '../game/types';

interface LeaderboardModalProps {
  progress: PlayerProgress;
  onClose: () => void;
}

export function LeaderboardModal({ progress, onClose }: LeaderboardModalProps) {
  const [period, setPeriod] = useState<LeaderboardPeriod>('daily');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [online, setOnline] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load(targetPeriod: LeaderboardPeriod) {
    setLoading(true);
    setError('');
    const res = await fetchLeaderboard(targetPeriod);
    setOnline(res.online);
    setEntries(res.entries);
    if (res.error) setError(res.error);
    setLoading(false);
  }

  useEffect(() => {
    load(period);
  }, [period]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#070a18]/80 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Online Rankings"
        className="panel-surface w-full max-w-lg rounded-2xl p-6 text-[#f4f1ea]"
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-extrabold tracking-wide">Rankings</h2>
            <p className="text-xs text-[#9eb0d6]">
              {online ? 'Online · server replay verified' : 'Offline · local records only'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => load(period)}
              aria-label="Refresh rankings"
              className="w-9 h-9 rounded-lg bg-[#182140] hover:bg-[#233059] flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close rankings"
              className="w-9 h-9 rounded-lg bg-[#182140] hover:bg-[#233059] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Distinct Local Personal Record bar */}
        <div className="mt-4 flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#111831] border border-[#c4d4f5]/12 text-sm">
          <span className="text-[#b9c8ea]">Your Local Best</span>
          <span className="font-display text-xl font-bold text-[#ffd059] tabular-nums">
            {progress.bestScore.toLocaleString()} pts · {progress.bestDistance}m
          </span>
        </div>

        {/* Period tabs */}
        <div className="mt-4 grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0b1024]">
          {(['daily', 'weekly', 'alltime'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`py-2 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                period === p ? 'bg-[#212c52] text-[#f4f1ea]' : 'text-[#9eb0d6] hover:text-[#f4f1ea]'
              }`}
            >
              {p === 'daily' ? 'Daily' : p === 'weekly' ? 'Weekly' : 'All Time'}
            </button>
          ))}
        </div>

        <div className="mt-4 min-h-[200px] max-h-[45vh] overflow-y-auto">
          {loading ? (
            <p className="py-12 text-center text-sm text-[#9eb0d6]">Loading verified rankings…</p>
          ) : error ? (
            <p className="py-10 text-center text-sm text-[#ffb35c]">{error}</p>
          ) : entries.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-[#dce6ff]">No verified runs yet for this period.</p>
              <p className="mt-1 text-xs text-[#9eb0d6]">
                Finish a run and submit your nickname to claim the first real spot.
              </p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#8ea1c9] border-b border-[#c4d4f5]/12">
                  <th className="py-2 pr-2 font-medium">#</th>
                  <th className="py-2 font-medium">Player</th>
                  <th className="py-2 text-right font-medium">Dist</th>
                  <th className="py-2 text-right font-medium">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#c4d4f5]/8">
                {entries.map((entry, idx) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 pr-2 text-[#9eb0d6] tabular-nums">{idx + 1}</td>
                    <td className="py-2.5 font-medium text-[#f4f1ea]">{entry.nickname}</td>
                    <td className="py-2.5 text-right text-[#b9c8ea] tabular-nums">{entry.distanceMeters}m</td>
                    <td className="py-2.5 text-right font-display text-lg font-bold text-[#2ee6d6] tabular-nums">
                      {entry.score.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

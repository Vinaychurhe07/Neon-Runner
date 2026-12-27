import type { LeaderboardEntry, LeaderboardPeriod, RunSummary } from './types';

export interface FetchBoardResult {
  online: boolean;
  entries: LeaderboardEntry[];
  error?: string;
}

export async function fetchLeaderboard(period: LeaderboardPeriod): Promise<FetchBoardResult> {
  try {
    const res = await fetch(`/api/leaderboard?period=${encodeURIComponent(period)}`, {
      cache: 'no-store',
    });
    if (!res.ok) {
      return { online: false, entries: [], error: 'Ranking server returned an error.' };
    }
    const data = (await res.json()) as { entries?: LeaderboardEntry[] };
    return { online: true, entries: Array.isArray(data.entries) ? data.entries : [] };
  } catch {
    return { online: false, entries: [], error: 'Offline — showing local records only.' };
  }
}

export interface SubmitScoreResult {
  ok: boolean;
  entry?: LeaderboardEntry;
  dailyRank?: number | null;
  error?: string;
}

export async function submitVerifiedRun(
  nickname: string,
  summary: RunSummary
): Promise<SubmitScoreResult> {
  if (!summary.sessionId) {
    return {
      ok: false,
      error: 'This run started offline without a server session. Start a new run online to submit.',
    };
  }
  try {
    const res = await fetch('/api/leaderboard/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nickname,
        sessionId: summary.sessionId,
        tickCount: summary.tickCount,
        score: summary.score,
        coins: summary.coins,
        distanceMeters: summary.distanceMeters,
        events: summary.events,
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      entry?: LeaderboardEntry;
      dailyRank?: number | null;
      error?: string;
    };
    if (!res.ok) {
      return { ok: false, error: data.error || 'Could not verify score.' };
    }
    return { ok: true, entry: data.entry, dailyRank: data.dailyRank ?? null };
  } catch {
    return { ok: false, error: 'Network error — score remains saved locally.' };
  }
}

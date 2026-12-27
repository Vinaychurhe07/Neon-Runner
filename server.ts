import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { verifyReplay, MAX_REPLAY_EVENTS } from './src/game/replay.ts';
import type { LeaderboardEntry, LeaderboardPeriod, ReplayInputEvent } from './src/game/types.ts';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

// Read signing key from environment, falling back to an ephemeral in-memory key.
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 30; // 30 minutes per run session

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BOARD_FILE = path.resolve(DATA_DIR, 'leaderboard.json');

if (!BOARD_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid leaderboard data path configuration.');
}

const usedSessionNonces = new Set<string>();
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const prev = rateBuckets.get(key) ?? [];
  const active = prev.filter((ts) => now - ts < windowMs);
  if (active.length >= maxRequests) {
    rateBuckets.set(key, active);
    return false;
  }
  active.push(now);
  rateBuckets.set(key, active);
  return true;
}

interface SessionPayload {
  nonce: string;
  seed: number;
  issuedAt: number;
  expiresAt: number;
}

function signSession(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (
      typeof payload.nonce !== 'string' ||
      !Number.isInteger(payload.seed) ||
      payload.seed <= 0 ||
      typeof payload.expiresAt !== 'number' ||
      Date.now() > payload.expiresAt
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function sanitizeNickname(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9 _-]/g, '').replace(/\s+/g, ' ');
  if (cleaned.length < 2 || cleaned.length > 18) return null;
  return cleaned;
}

function readEntries(): LeaderboardEntry[] {
  try {
    if (!fs.existsSync(BOARD_FILE)) return [];
    const text = fs.readFileSync(BOARD_FILE, 'utf8');
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? (parsed as LeaderboardEntry[]) : [];
  } catch {
    return [];
  }
}

function writeEntries(entries: LeaderboardEntry[]): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const capped = entries
    .sort((a, b) => b.score - a.score)
    .slice(0, 500);
  const tmpFile = path.resolve(DATA_DIR, `leaderboard.${crypto.randomBytes(6).toString('hex')}.tmp`);
  if (!tmpFile.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Unsafe temporary file path.');
  }
  fs.writeFileSync(tmpFile, JSON.stringify(capped, null, 2), 'utf8');
  fs.renameSync(tmpFile, BOARD_FILE);
}

function filterByPeriod(entries: LeaderboardEntry[], period: LeaderboardPeriod): LeaderboardEntry[] {
  const now = Date.now();
  const windowMs =
    period === 'daily'
      ? 24 * 60 * 60 * 1000
      : period === 'weekly'
      ? 7 * 24 * 60 * 60 * 1000
      : Number.POSITIVE_INFINITY;

  return entries
    .filter((entry) => {
      if (!Number.isFinite(windowMs)) return true;
      const ts = Date.parse(entry.createdAt);
      return Number.isFinite(ts) && now - ts <= windowMs;
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 25);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  // Health check endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, mode: 'online', verification: 'replay-v1' });
  });

  // Issue a signed single-use run session with deterministic world seed
  app.post('/api/leaderboard/session', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`session:${ip}`, 30, 60_000)) {
      res.status(429).json({ error: 'Too many run sessions requested. Please wait a moment.' });
      return;
    }

    const now = Date.now();
    const seed = crypto.randomInt(1, 0x7fffffff);
    const payload: SessionPayload = {
      nonce: crypto.randomUUID(),
      seed,
      issuedAt: now,
      expiresAt: now + SESSION_TTL_MS,
    };

    res.json({
      sessionId: signSession(payload),
      seed,
      expiresAt: payload.expiresAt,
    });
  });

  // Retrieve verified rankings for daily, weekly, or all-time windows
  app.get('/api/leaderboard', (req: Request, res: Response) => {
    const rawPeriod = String(req.query.period ?? 'daily');
    const period: LeaderboardPeriod =
      rawPeriod === 'weekly' || rawPeriod === 'alltime' ? rawPeriod : 'daily';
    const entries = filterByPeriod(readEntries(), period);
    res.json({ period, entries, updatedAt: new Date().toISOString() });
  });

  // Submit a finished run for deterministic server replay verification
  app.post('/api/leaderboard/submit', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`submit:${ip}`, 12, 60_000)) {
      res.status(429).json({ error: 'Submission rate limit reached. Try again shortly.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const nickname = sanitizeNickname(body.nickname);
    if (!nickname) {
      res.status(400).json({ error: 'Enter a public nickname (2–18 letters, numbers, spaces, - or _).' });
      return;
    }

    const sessionId = typeof body.sessionId === 'string' ? body.sessionId : '';
    const session = verifySessionToken(sessionId);
    if (!session) {
      res.status(401).json({ error: 'Run session is missing or expired. Start a new run online to submit.' });
      return;
    }

    if (usedSessionNonces.has(session.nonce)) {
      res.status(409).json({ error: 'This run was already submitted.' });
      return;
    }

    const events = Array.isArray(body.events) ? (body.events as ReplayInputEvent[]) : [];
    if (events.length > MAX_REPLAY_EVENTS) {
      res.status(400).json({ error: 'Replay event list exceeds server limit.' });
      return;
    }

    const verification = verifyReplay({
      seed: session.seed,
      tickCount: Number(body.tickCount),
      claimedScore: Number(body.score),
      claimedCoins: Number(body.coins),
      claimedDistanceMeters: Number(body.distanceMeters),
      events,
    });

    if (!verification.valid) {
      res.status(422).json({ error: verification.reason || 'Score could not be verified.' });
      return;
    }

    usedSessionNonces.add(session.nonce);
    // Keep nonce set bounded in long-lived instances
    if (usedSessionNonces.size > 10_000) {
      const first = usedSessionNonces.values().next().value;
      if (first) usedSessionNonces.delete(first);
    }

    const entry: LeaderboardEntry = {
      id: crypto.randomUUID(),
      nickname,
      score: verification.verifiedScore,
      distanceMeters: verification.verifiedDistanceMeters,
      coins: verification.verifiedCoins,
      survivalSec: verification.verifiedSurvivalSec,
      district: verification.verifiedDistrict,
      createdAt: new Date().toISOString(),
      verified: true,
    };

    const all = readEntries();
    all.push(entry);
    writeEntries(all);

    const dailyRank = filterByPeriod(all, 'daily').findIndex((e) => e.id === entry.id) + 1;
    res.status(201).json({
      ok: true,
      entry,
      dailyRank: dailyRank > 0 ? dailyRank : null,
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Neon Runner server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

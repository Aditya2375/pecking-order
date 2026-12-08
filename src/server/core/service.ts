import {
  BOARDS,
  REPORT_HIDE_AT,
  cleanHint,
  dayNumber,
  dayStartMs,
  grade,
  isPermutation,
  liveStreak,
  msUntilNextDay,
  nextStreak,
  rankFor,
  shareLine,
  solution,
  type BoardId,
  type StreakState,
} from '../../shared/game';
import { cardsFor, puzzleFor } from './puzzles';
import type { Attempt, HintView, LeaderEntry, RankView, StateResponse } from '../../shared/api';

/** The slice of Redis the game uses. The real client and the test double both fit it. */
export type Store = {
  get(key: string): Promise<string | undefined>;
  incrBy(key: string, value: number): Promise<number>;
  expire(key: string, seconds: number): Promise<void>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hGetAll(key: string): Promise<Record<string, string>>;
  hMGet(key: string, fields: string[]): Promise<(string | null | undefined)[]>;
  hSet(key: string, fieldValues: Record<string, string>): Promise<number>;
  hSetNX(key: string, field: string, value: string): Promise<number>;
  hIncrBy(key: string, field: string, value: number): Promise<number>;
};

export type Actor = { uid: string; username: string };

export class GameError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409 | 429 = 400
  ) {
    super(message);
  }
}

const TTL = 60 * 60 * 24 * 60;
const MAX_HINTS = 300;
const SHOWN_HINTS = 4;
const SHOWN_LEADERS = 5;
const KEEP_LEADERS = 20;

type StoredHint = { id: string; text: string; by: string; uid: string; ts: number };

const k = {
  user: (b: BoardId, u: string, d: number) => `pu:${b}:${u}:${d}`,
  stats: (b: BoardId, d: number) => `ps:${b}:${d}`,
  streak: (b: BoardId, u: string) => `pstreak:${b}:${u}`,
  hints: (b: BoardId, d: number) => `ph:${b}:${d}`,
  hvotes: (b: BoardId, d: number) => `phv:${b}:${d}`,
  hvoters: (b: BoardId, d: number) => `phvb:${b}:${d}`,
  hreports: (b: BoardId, d: number) => `phr:${b}:${d}`,
  hreporters: (b: BoardId, d: number) => `phrb:${b}:${d}`,
  leaders: (b: BoardId, d: number) => `pl:${b}:${d}`,
};

const num = (v: string | null | undefined, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

function parseHint(raw: string): StoredHint | null {
  try {
    const o: unknown = JSON.parse(raw);
    if (typeof o !== 'object' || o === null) return null;
    const r = o as Record<string, unknown>;
    if (typeof r.id === 'string' && typeof r.text === 'string' && typeof r.by === 'string' && typeof r.uid === 'string' && typeof r.ts === 'number') {
      return { id: r.id, text: r.text, by: r.by, uid: r.uid, ts: r.ts };
    }
  } catch {
    // fall through
  }
  return null;
}

function parseOrder(raw: string | undefined, size: number): number[] | null {
  if (!raw) return null;
  try {
    const o: unknown = JSON.parse(raw);
    return isPermutation(o, size) ? o : null;
  } catch {
    return null;
  }
}

function parseLeader(raw: string): LeaderEntry & { uid?: string } {
  try {
    const o: unknown = JSON.parse(raw);
    const r = o as Record<string, unknown>;
    if (typeof r.by === 'string' && typeof r.tries === 'number' && typeof r.ts === 'number') return { by: r.by, tries: r.tries, ts: r.ts };
  } catch {
    // fall through
  }
  return { by: '?', tries: 0, ts: 0 };
}

export function boardOf(raw: unknown): BoardId {
  return raw === 'xpt' ? 'xpt' : 'std';
}

export function createService(store: Store, now: () => number = Date.now, seedOverride?: number) {
  // The shuffle seed lives only on the server (created once per install, kept in
  // Redis), so the answer cannot be derived from the client bundle.
  let seedCache: number | null = seedOverride === undefined ? null : seedOverride >>> 0;
  async function seedOf(): Promise<number> {
    if (seedCache !== null) return seedCache;
    const got = await store.hGet('pglobal', 'seed');
    if (got !== undefined && Number.isFinite(Number(got))) {
      seedCache = Number(got) >>> 0;
      return seedCache;
    }
    const candidate = Math.floor(Math.random() * 0xffffffff);
    await store.hSetNX('pglobal', 'seed', String(candidate));
    const final = await store.hGet('pglobal', 'seed');
    seedCache = (final !== undefined && Number.isFinite(Number(final)) ? Number(final) : candidate) >>> 0;
    return seedCache;
  }

  async function attemptsOf(board: BoardId, uid: string, day: number): Promise<Attempt[]> {
    const cfg = BOARDS[board];
    const seed = await seedOf();
    const h = await store.hGetAll(k.user(board, uid, day));
    const out: Attempt[] = [];
    for (let i = 1; i <= cfg.tries; i++) {
      const order = parseOrder(h[`g${i}`], cfg.size);
      if (!order) continue;
      out.push({ order, correct: grade(day, order, seed, cfg.size) });
    }
    return out;
  }

  function statusOf(board: BoardId, a: Attempt[]): 'playing' | 'solved' | 'failed' {
    if (a.some((x) => x.correct.every(Boolean))) return 'solved';
    return a.length >= BOARDS[board].tries ? 'failed' : 'playing';
  }

  async function hintViews(board: BoardId, day: number, actor: Actor): Promise<HintView[]> {
    const [raw, votes, reports] = await Promise.all([
      store.hGetAll(k.hints(board, day)),
      store.hGetAll(k.hvotes(board, day)),
      store.hGetAll(k.hreports(board, day)),
    ]);
    const list = Object.values(raw)
      .map(parseHint)
      .filter((r): r is StoredHint => r !== null)
      .filter((r) => num(reports[r.id]) < REPORT_HIDE_AT || r.uid === actor.uid);
    list.sort((a, b) => num(votes[b.id]) - num(votes[a.id]) || b.ts - a.ts);
    const mine = list.filter((r) => r.uid === actor.uid);
    const top = list.slice(0, SHOWN_HINTS);
    const shown = [...top, ...mine.filter((m) => !top.some((t) => t.id === m.id))];
    const voted = shown.length ? await store.hMGet(k.hvoters(board, day), shown.map((r) => `${r.id}|${actor.uid}`)) : [];
    return shown.map((r, i) => ({ id: r.id, text: r.text, by: r.by, votes: num(votes[r.id]), mine: r.uid === actor.uid, voted: Boolean(voted[i]) }));
  }

  async function streakOf(board: BoardId, uid: string): Promise<StreakState> {
    const h = await store.hGetAll(k.streak(board, uid));
    return { streak: num(h.streak), best: num(h.best), last: num(h.last), played: num(h.played), solved: num(h.solved) };
  }

  async function rankOf(uid: string): Promise<RankView> {
    const [a, b] = await Promise.all([streakOf('std', uid), streakOf('xpt', uid)]);
    const r = rankFor(a.solved + b.solved);
    return { name: r.name, solvedTotal: a.solved + b.solved, nextName: r.nextName, nextAt: r.nextAt };
  }

  async function leadersOf(board: BoardId, day: number): Promise<LeaderEntry[]> {
    const raw = await store.hGetAll(k.leaders(board, day));
    return Object.values(raw)
      .map(parseLeader)
      .sort((a, b2) => a.ts - b2.ts)
      .slice(0, SHOWN_LEADERS);
  }

  async function state(actor: Actor, board: BoardId, postId: string | null): Promise<StateResponse> {
    const cfg = BOARDS[board];
    const t = now();
    const day = dayNumber(t);
    const def = puzzleFor(day, board);
    const seed = await seedOf();
    const [attempts, st, stats, hasHint, rank, leaders] = await Promise.all([
      attemptsOf(board, actor.uid, day),
      streakOf(board, actor.uid),
      store.hGetAll(k.stats(board, day)),
      store.hGet(k.user(board, actor.uid, day), 'hint'),
      rankOf(actor.uid),
      leadersOf(board, day),
    ]);
    const status = statusOf(board, attempts);
    const finished = status !== 'playing';
    const unlocked = attempts.length >= cfg.hintsAfter || finished;
    const cards = cardsFor(day, seed, board);
    let recap: StateResponse['recap'] = null;
    if (day > 1) {
      const ya = await attemptsOf(board, actor.uid, day - 1);
      if (ya.length > 0 && statusOf(board, ya) !== 'playing') recap = { day: day - 1, solved: statusOf(board, ya) === 'solved', tries: ya.length };
    }
    const reveal = finished
      ? { rule: def.rule, order: solution(day, seed, cfg.size), vals: cards.map((c) => def.vals[def.items.indexOf(c)] ?? '') }
      : null;
    return {
      type: 'state',
      board,
      day,
      dateLabel: new Date(dayStartMs(day)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
      cards,
      size: cfg.size,
      attempts,
      status,
      maxAttempts: cfg.tries,
      theme: attempts.length >= cfg.themeAfter || finished ? def.theme : null,
      nudge: cfg.nudgeAfter !== null && (attempts.length >= cfg.nudgeAfter || finished) ? def.nudge : null,
      hints: unlocked ? await hintViews(board, day, actor) : null,
      canHint: finished && !hasHint,
      reveal,
      stats: {
        players: num(stats.players),
        solved: Array.from({ length: cfg.tries }, (_, i) => num(stats[`s${i + 1}`])),
        failed: num(stats.f),
      },
      streak: liveStreak(st, day),
      best: st.best,
      played: st.played,
      solvedTotal: st.solved,
      leaders,
      rank,
      recap,
      username: actor.username,
      resetInMs: msUntilNextDay(t),
      postId,
      share: finished ? shareLine(day, attempts.map((a) => a.correct), status === 'solved', cfg) : null,
    };
  }

  function checkDay(claimed: unknown) {
    if (claimed !== undefined && claimed !== dayNumber(now())) throw new GameError('A new puzzle just went live. Reloading.', 409);
  }

  async function submit(actor: Actor, board: BoardId, postId: string | null, orderRaw: unknown, claimedDay?: unknown) {
    checkDay(claimedDay);
    const cfg = BOARDS[board];
    if (!isPermutation(orderRaw, cfg.size)) throw new GameError('That order is not valid', 400);
    const day = dayNumber(now());
    const uk = k.user(board, actor.uid, day);
    const before = await attemptsOf(board, actor.uid, day);
    if (statusOf(board, before) !== 'playing') throw new GameError('You already finished this board today. Come back tomorrow.', 409);
    const n = await store.hIncrBy(uk, 'n', 1);
    if (n > cfg.tries) throw new GameError('No attempts left today.', 409);
    await store.hSet(uk, { [`g${n}`]: JSON.stringify(orderRaw) });
    await store.expire(uk, TTL);
    const correct = grade(day, orderRaw, await seedOf(), cfg.size);
    const solved = correct.every(Boolean);
    if (n === 1) {
      await store.hIncrBy(k.stats(board, day), 'players', 1);
      await store.expire(k.stats(board, day), TTL);
    }
    if (solved || n === cfg.tries) {
      if ((await store.hSetNX(uk, 'done', solved ? '1' : '0')) === 1) {
        await store.hIncrBy(k.stats(board, day), solved ? `s${n}` : 'f', 1);
        await store.expire(k.stats(board, day), TTL);
        const nx = nextStreak(await streakOf(board, actor.uid), day, solved);
        await store.hSet(k.streak(board, actor.uid), {
          streak: String(nx.streak),
          best: String(nx.best),
          last: String(nx.last),
          played: String(nx.played),
          solved: String(nx.solved),
        });
        if (solved) {
          const lk = k.leaders(board, day);
          const count = Object.keys(await store.hGetAll(lk)).length;
          if (count < KEEP_LEADERS) {
            await store.hSetNX(lk, actor.uid, JSON.stringify({ by: actor.username, tries: n, ts: now() }));
            await store.expire(lk, TTL);
          }
        }
      }
    }
    return { type: 'ok' as const, state: await state(actor, board, postId) };
  }

  async function requireVisible(actor: Actor, board: BoardId, day: number) {
    const a = await attemptsOf(board, actor.uid, day);
    if (a.length < BOARDS[board].hintsAfter && statusOf(board, a) === 'playing') throw new GameError('Hints unlock after your second try.', 403);
  }

  async function addHint(actor: Actor, board: BoardId, postId: string | null, textRaw: unknown, claimedDay?: unknown) {
    checkDay(claimedDay);
    const day = dayNumber(now());
    const a = await attemptsOf(board, actor.uid, day);
    if (statusOf(board, a) === 'playing') throw new GameError('Finish the puzzle first, then leave a hint for others.', 403);
    const text = cleanHint(textRaw, puzzleFor(day, board).items);
    if (!text) throw new GameError('Keep it 4 to 70 characters, no links, and do not name the cards.');
    if (Object.keys(await store.hGetAll(k.hints(board, day))).length >= MAX_HINTS) throw new GameError('Today is full of hints', 429);
    if ((await store.hSetNX(k.user(board, actor.uid, day), 'hint', '1')) !== 1) throw new GameError('You already left a hint today', 409);
    const id = `${actor.uid.slice(-6)}${now().toString(36)}`;
    const rec: StoredHint = { id, text, by: actor.username, uid: actor.uid, ts: now() };
    await store.hSet(k.hints(board, day), { [id]: JSON.stringify(rec) });
    await store.expire(k.hints(board, day), TTL);
    return { type: 'ok' as const, state: await state(actor, board, postId) };
  }

  async function findHint(board: BoardId, day: number, id: unknown): Promise<StoredHint> {
    if (typeof id !== 'string' || id.length > 60) throw new GameError('Unknown hint', 404);
    const raw = await store.hGet(k.hints(board, day), id);
    const r = raw ? parseHint(raw) : null;
    if (!r) throw new GameError('Unknown hint', 404);
    return r;
  }

  async function voteHint(actor: Actor, board: BoardId, postId: string | null, id: unknown, claimedDay?: unknown) {
    checkDay(claimedDay);
    const day = dayNumber(now());
    await requireVisible(actor, board, day);
    const r = await findHint(board, day, id);
    if (r.uid === actor.uid) throw new GameError('You cannot upvote your own hint', 403);
    if ((await store.hSetNX(k.hvoters(board, day), `${r.id}|${actor.uid}`, '1')) === 1) {
      await store.hIncrBy(k.hvotes(board, day), r.id, 1);
      await store.expire(k.hvotes(board, day), TTL);
      await store.expire(k.hvoters(board, day), TTL);
    }
    return { type: 'ok' as const, state: await state(actor, board, postId) };
  }

  async function reportHint(actor: Actor, board: BoardId, postId: string | null, id: unknown, claimedDay?: unknown) {
    checkDay(claimedDay);
    const day = dayNumber(now());
    await requireVisible(actor, board, day);
    const r = await findHint(board, day, id);
    if (r.uid === actor.uid) throw new GameError('That one is yours', 403);
    if ((await store.hSetNX(k.hreporters(board, day), `${r.id}|${actor.uid}`, '1')) === 1) {
      await store.hIncrBy(k.hreports(board, day), r.id, 1);
      await store.expire(k.hreports(board, day), TTL);
      await store.expire(k.hreporters(board, day), TTL);
    }
    return { type: 'ok' as const, state: await state(actor, board, postId) };
  }

  return { state, submit, addHint, voteHint, reportHint };
}

export type Service = ReturnType<typeof createService>;

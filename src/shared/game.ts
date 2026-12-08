// The client imports only ./const. Everything below ships server-side: the day
// functions are shared with tests, and the shuffle stays off the client so the
// answer cannot be derived from the bundle.
import { DAY_MS, EPOCH_MS, HINT_MAX, RANKS, type BoardCfg } from './const';

export { DAY_MS, EPOCH_MS, HINT_MAX, REPORT_HIDE_AT, BOARDS, BOARD_IDS, RANKS } from './const';
export type { BoardId, BoardCfg } from './const';

export function dayNumber(nowMs: number): number {
  return Math.max(1, Math.floor((nowMs - EPOCH_MS) / DAY_MS) + 1);
}
export function dayStartMs(day: number): number {
  return EPOCH_MS + (day - 1) * DAY_MS;
}
export function msUntilNextDay(nowMs: number): number {
  return dayStartMs(dayNumber(nowMs) + 1) - nowMs;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * perm[card] = the position that card belongs in. Cards start in display order 0..size-1.
 * Always a derangement, so no card starts in its right place and the first try is never a gift.
 */
export function dayPerm(day: number, seed: number, size: number): number[] {
  for (let attempt = 0; attempt < 500; attempt++) {
    const rnd = mulberry32(((day * 7919) ^ seed) + 17 + attempt * 104729);
    const p = Array.from({ length: size }, (_, i) => i);
    for (let i = size - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const a = p[i] ?? 0;
      p[i] = p[j] ?? 0;
      p[j] = a;
    }
    if (p.every((v, i) => v !== i)) return p;
  }
  return Array.from({ length: size }, (_, i) => (i + 1) % size);
}

export function isPermutation(order: unknown, size: number): order is number[] {
  if (!Array.isArray(order) || order.length !== size) return false;
  const seen = new Set<number>();
  for (const v of order) {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= size || seen.has(v)) return false;
    seen.add(v);
  }
  return true;
}

/** order[pos] = card shown at pos. Returns, per position, whether that card belongs there. */
export function grade(day: number, order: number[], seed: number, size: number): boolean[] {
  const perm = dayPerm(day, seed, size);
  return order.map((card, pos) => perm[card] === pos);
}

/** The solved order as card indices. */
export function solution(day: number, seed: number, size: number): number[] {
  const perm = dayPerm(day, seed, size);
  const out = new Array<number>(size).fill(0);
  perm.forEach((pos, card) => {
    out[pos] = card;
  });
  return out;
}

export type StreakState = { streak: number; best: number; last: number; played: number; solved: number };

export function nextStreak(prev: StreakState, day: number, solved: boolean): StreakState {
  if (prev.last === day) return prev;
  // only consecutive solved days build the streak; a miss breaks it
  const streak = solved ? (prev.last === day - 1 ? prev.streak + 1 : 1) : 0;
  return { streak, best: Math.max(prev.best, streak), last: day, played: prev.played + 1, solved: prev.solved + (solved ? 1 : 0) };
}
export function liveStreak(s: StreakState, today: number): number {
  return s.last >= today - 1 ? s.streak : 0;
}

/** Career rank from total days solved across all boards. */
export function rankFor(totalSolved: number): { name: string; nextName: string | null; nextAt: number | null } {
  let name = RANKS[0]?.name ?? 'Egg';
  let next: { name: string; min: number } | null = null;
  for (const r of RANKS) {
    if (totalSolved >= r.min) name = r.name;
    else if (!next) next = r;
  }
  return { name, nextName: next?.name ?? null, nextAt: next?.min ?? null };
}

const BLOCK = ['fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fagg', 'retard', 'rape', 'nazi', 'kill yourself', 'kys', 'porn', 'http', 'www.', '.com', '@'];

/** Returns cleaned hint text, or null when it should be refused. Item names are blocked so hints cannot hand over the answer. */
export function cleanHint(raw: unknown, items: readonly string[]): string | null {
  if (typeof raw !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const t = raw.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length < 4 || t.length > HINT_MAX) return null;
  const low = t.toLowerCase();
  const plain = low.replace(/[^a-z0-9@. ]/g, '');
  if (BLOCK.some((b) => plain.includes(b))) return null;
  if (/(.)\1{7,}/.test(t)) return null;
  // Card names are also checked with spaces and punctuation removed, so
  // "r e d" or "r.e.d" cannot sneak a card name past the filter.
  const squashed = plain.replace(/[^a-z0-9]/g, '');
  for (const it of items) {
    if (it.length <= 2) continue;
    const needle = it.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (needle.length > 2 && (low.includes(it.toLowerCase()) || squashed.includes(needle))) return null;
  }
  return t;
}

export function shareLine(day: number, rows: boolean[][], solved: boolean, cfg: BoardCfg): string {
  const grid = rows.map((r) => r.map((c) => (c ? '🟩' : '⬜')).join('')).join(' / ');
  return `Pecking Order ${cfg.shareTag}#${day} ${solved ? rows.length : 'X'}/${cfg.tries}  ${grid}`;
}

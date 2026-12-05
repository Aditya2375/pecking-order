import type { BoardId } from './const';

export type Attempt = { order: number[]; correct: boolean[] };

export type HintView = { id: string; text: string; by: string; votes: number; mine: boolean; voted: boolean };

export type Reveal = { rule: string; order: number[]; vals: string[] }; // order = solved order as card indices; vals by card index

export type Stats = { players: number; solved: number[]; failed: number };

export type LeaderEntry = { by: string; tries: number; ts: number };

export type RankView = { name: string; solvedTotal: number; nextName: string | null; nextAt: number | null };

export type StateResponse = {
  type: 'state';
  board: BoardId;
  day: number;
  dateLabel: string;
  cards: string[];
  size: number;
  attempts: Attempt[];
  status: 'playing' | 'solved' | 'failed';
  maxAttempts: number;
  theme: string | null;
  nudge: string | null;
  hints: HintView[] | null; // null = locked
  canHint: boolean;
  reveal: Reveal | null;
  stats: Stats;
  streak: number;
  best: number;
  played: number;
  solvedTotal: number;
  leaders: LeaderEntry[]; // first solvers of the day on this board
  rank: RankView; // career rank across both boards
  recap: { day: number; solved: boolean; tries: number } | null;
  username: string;
  resetInMs: number;
  postId: string | null;
  share: string | null;
};

export type OkResponse = { type: 'ok'; state: StateResponse };
export type ErrorResponse = { type: 'error'; message: string };

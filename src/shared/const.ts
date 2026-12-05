// Constants the client bundle is allowed to see. Anything that could reveal the
// answer (the puzzle list, the shuffle) lives server-side and never ships.
export const EPOCH_MS = Date.UTC(2026, 11, 4); // Pecking Order #1 = 4 Dec 2026 (UTC)
export const DAY_MS = 86_400_000;
export const HINT_MAX = 70;
export const REPORT_HIDE_AT = 3;

export type BoardId = 'std' | 'xpt';

export type BoardCfg = {
  size: number; // cards on the board
  tries: number; // attempts per day
  label: string; // "Standard" / "Expert"
  shareTag: string; // "" / "Expert " inside the share line
  themeAfter: number; // theme clue unlocks after this many tries
  nudgeAfter: number | null; // nudge clue unlocks after this many tries (null = never)
  hintsAfter: number; // community hints unlock after this many tries
};

export const BOARDS: Record<BoardId, BoardCfg> = {
  std: { size: 6, tries: 4, label: 'Standard', shareTag: '', themeAfter: 1, nudgeAfter: 2, hintsAfter: 2 },
  xpt: { size: 7, tries: 3, label: 'Expert', shareTag: 'Expert ', themeAfter: 1, nudgeAfter: null, hintsAfter: 2 },
};

export const BOARD_IDS: readonly BoardId[] = ['std', 'xpt'];

// Career ranks, from total days solved across both boards. The pecking order of players.
export const RANKS: readonly { name: string; min: number }[] = [
  { name: 'Egg', min: 0 },
  { name: 'Hatchling', min: 1 },
  { name: 'Fledgling', min: 5 },
  { name: 'Starling', min: 12 },
  { name: 'Hawk', min: 25 },
  { name: 'Eagle', min: 50 },
  { name: 'Apex', min: 100 },
];

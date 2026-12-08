import assert from 'node:assert/strict';
import test from 'node:test';
import { createService, GameError } from './service';
import { memStore } from './memstore';
import {
  BOARDS,
  DAY_MS,
  EPOCH_MS,
  cleanHint,
  dayNumber,
  dayPerm,
  grade,
  isPermutation,
  liveStreak,
  nextStreak,
  rankFor,
  shareLine,
  solution,
  type BoardId,
} from '../../shared/game';
import { cardsFor, poolFor, puzzleFor } from './puzzles';

// fixed test seed; production keeps a random one per install in Redis
const SEED = 0x5eed;

const A = { uid: 't2_aaaaaa', username: 'alice' };
const B = { uid: 't2_bbbbbb', username: 'bob' };
const C = { uid: 't2_cccccc', username: 'cara' };

const SIZE = (b: BoardId) => BOARDS[b].size;
const TRIES = (b: BoardId) => BOARDS[b].tries;

// ---- independent checks of every puzzle's answer ----
const vowels = (w: string) => [...w.toLowerCase()].filter((c) => 'aeiou'.includes(c)).length;
const consonants = (w: string) => [...w.toLowerCase()].filter((c) => c >= 'a' && c <= 'z' && !'aeiou'.includes(c)).length;
const roman = (s: string) => {
  const v: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
  let t = 0;
  for (let i = 0; i < s.length; i++) {
    const a = v[s[i]!]!;
    const b = v[s[i + 1] ?? ''] ?? 0;
    t += a < b ? -a : a;
  }
  return t;
};
const digitSum = (s: string) => [...s].reduce((a, c) => a + Number(c), 0);
const sortedBy = (items: readonly string[], key: (s: string) => number | string, dir: 1 | -1 = 1) =>
  [...items].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    return (ka < kb ? -1 : ka > kb ? 1 : 0) * dir;
  });
const ATOMIC: Record<string, number> = { Hydrogen: 1, Carbon: 6, Oxygen: 8, Iron: 26, Silver: 47, Gold: 79 };
const AU: Record<string, number> = { Venus: 0.72, Earth: 1, Mars: 1.52, Jupiter: 5.2, Uranus: 19.2, Neptune: 30.1 };
const MASS: Record<string, number> = { Jupiter: 318, Saturn: 95, Neptune: 17, Earth: 1, Mars: 0.11, Mercury: 0.055 };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SIDES: Record<string, number> = { triangle: 3, pentagon: 5, hexagon: 6, octagon: 8, decagon: 10, dodecagon: 12 };
const NUM: Record<string, number> = { four: 4, nine: 9, one: 1, seven: 7, three: 3, two: 2 };
void NUM;
const SEG: Record<string, number> = { one: 2, seven: 3, four: 4, five: 5, nine: 6, eight: 7 };
const AREA: Record<string, number> = { Asia: 44.6, Africa: 30.3, 'North America': 24.7, 'South America': 17.8, Europe: 10.2, Australia: 8.6 };
const RAINBOW = ['red', 'orange', 'yellow', 'green', 'blue', 'violet'];
const SPEED: Record<string, number> = { tortoise: 0.3, chicken: 14, elephant: 40, horse: 71, lion: 80, cheetah: 113 };
const MORSE: Record<string, string> = { a: '.-', b: '-...', c: '-.-.', d: '-..', e: '.', f: '..-.', g: '--.', h: '....', i: '..', j: '.---', k: '-.-', l: '.-..', m: '--', n: '-.', o: '---', p: '.--.', q: '--.-', r: '.-.', s: '...', t: '-', u: '..-', v: '...-', w: '.--', x: '-..-', y: '-.--', z: '--..' };
const morseLen = (w: string) => [...w].reduce((a, c) => a + (MORSE[c]?.length ?? 0), 0);
const SCRABBLE = [1, 3, 3, 2, 1, 4, 2, 4, 1, 8, 5, 1, 3, 1, 1, 3, 10, 1, 1, 1, 1, 4, 4, 8, 4, 10];
const scrabble = (w: string) => [...w].reduce((a, c) => a + (SCRABBLE[c.charCodeAt(0) - 97] ?? 0), 0);
const QROW = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const qwFirst = (w: string) => {
  const c = w[0]!;
  const row = QROW.findIndex((r) => r.includes(c));
  return row * 10 + QROW[row]!.indexOf(c) + 1;
};
const qwRowSum = (w: string) => [...w].reduce((a, c) => a + QROW.findIndex((r) => r.includes(c)) + 1, 0);
const NATO = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel', 'india', 'juliett', 'kilo', 'lima', 'mike', 'november', 'oscar', 'papa', 'quebec', 'romeo', 'sierra', 'tango', 'uniform', 'victor', 'whiskey', 'xray', 'yankee', 'zulu'];
const SYLLABLES: Record<string, number> = { frog: 1, water: 2, beautiful: 3, california: 4, electricity: 5, encyclopedia: 6, indivisibility: 7 };
const ZODIAC = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const RIVERS: Record<string, number> = { Nile: 6650, Yangtze: 6300, Congo: 4700, Danube: 2860, Ganges: 2525, Seine: 777, Thames: 346 };
const OLYMPICS: Record<string, number> = { Atlanta: 1996, Sydney: 2000, Beijing: 2008, London: 2012, Rio: 2016, Tokyo: 2020, Paris: 2024 };

const KEYS: Record<string, (s: string) => number | string> = {
  'len-up': (s) => s.length,
  'last-letter': (s) => s.at(-1)!,
  planets: (s) => AU[s]!,
  vowels: vowels,
  roman: roman,
  spelled: (s) => s,
  binary: (s) => parseInt(s, 2),
  atomic: (s) => ATOMIC[s]!,
  weekdays: (s) => s,
  'second-letter': (s) => s[1]!,
  'len-down': (s) => s.length,
  'digit-sum': digitSum,
  sides: (s) => SIDES[s]!,
  'reverse-az': (s) => s,
  months: (s) => MONTHS.indexOf(s),
  'cons-up': consonants,
  'first-letter': (s) => s[0]!.toLowerCase().charCodeAt(0) - 96,
  continents: (s) => AREA[s]!,
  rainbow: (s) => RAINBOW.indexOf(s),
  speed: (s) => SPEED[s]!,
  segments: (s) => SEG[s]!,
  'planet-mass': (s) => MASS[s]!,
  morse: morseLen,
  scrabble: scrabble,
  'qwerty-first': qwFirst,
  'qwerty-rows': qwRowSum,
  nato: (s) => NATO.indexOf(s),
  syllables: (s) => SYLLABLES[s]!,
  zodiac: (s) => ZODIAC.indexOf(s),
  rivers: (s) => RIVERS[s]!,
  olympics: (s) => OLYMPICS[s]!,
  'months-len': (s) => s.length,
};
const DESC = new Set(['len-down', 'reverse-az', 'continents', 'planet-mass', 'rivers']);
// puzzles whose shown vals are exactly the numeric sort key as a string
const VALS_MATCH_KEYS = new Set(['len-up', 'len-down', 'vowels', 'roman', 'binary', 'digit-sum', 'sides', 'cons-up', 'morse', 'scrabble', 'qwerty-rows', 'syllables', 'months-len', 'segments', 'first-letter']);

void test('every puzzle: correct order recomputed independently, keys strictly distinct, vals match', () => {
  for (const board of ['std', 'xpt'] as const) {
    const pool = poolFor(board);
    const size = SIZE(board);
    assert.equal(new Set(pool.map((p) => p.id)).size, pool.length, `duplicate ids in ${board}`);
    for (const p of pool) {
      const key = KEYS[p.id];
      assert.ok(key, `no independent check for ${p.id}`);
      assert.equal(p.items.length, size, `${p.id} has ${p.items.length} cards, ${board} wants ${size}`);
      assert.equal(p.vals.length, size);
      const expected = sortedBy(p.items, key, DESC.has(p.id) ? -1 : 1);
      assert.deepEqual(expected, [...p.items], `order wrong for ${p.id}`);
      const keys = p.items.map(key);
      assert.equal(new Set(keys).size, size, `ties in ${p.id}`);
      assert.equal(new Set(p.items.map((x) => x.toLowerCase())).size, size);
      for (const text of [p.theme, p.rule]) assert.ok(!/[—–]/.test(text) && text.length > 3);
      if (board === 'std') assert.ok(p.nudge.length > 3 && !/[—–]/.test(p.nudge), `${p.id} needs a nudge on Standard`);
      if (VALS_MATCH_KEYS.has(p.id)) assert.deepEqual(p.vals, keys.map(String), `vals wrong for ${p.id}`);
    }
  }
});

void test('day numbering is UTC and starts at 1; pools cycle independently', () => {
  assert.equal(dayNumber(EPOCH_MS - 9 * DAY_MS), 1);
  assert.equal(dayNumber(EPOCH_MS + DAY_MS - 1), 1);
  assert.equal(dayNumber(EPOCH_MS + DAY_MS), 2);
  assert.equal(puzzleFor(1, 'std').id, puzzleFor(1 + poolFor('std').length, 'std').id);
  assert.equal(puzzleFor(1, 'xpt').id, puzzleFor(1 + poolFor('xpt').length, 'xpt').id);
});

void test('start order: derangement, valid permutation, solution inverts it, stable per day, both boards', () => {
  for (const board of ['std', 'xpt'] as const) {
    const size = SIZE(board);
    for (let d = 1; d <= 300; d++) {
      const perm = dayPerm(d, SEED, size);
      assert.ok(isPermutation(perm, size));
      assert.ok(perm.every((v, i) => v !== i), `day ${d} ${board} has a card already in place`);
      assert.deepEqual(perm, dayPerm(d, SEED, size));
      const sol = solution(d, SEED, size);
      assert.ok(isPermutation(sol, size));
      assert.ok(grade(d, sol, SEED, size).every(Boolean));
      const cards = cardsFor(d, SEED, board);
      assert.equal(cards.length, size);
      assert.deepEqual(sol.map((c) => cards[c]), [...puzzleFor(d, board).items]);
      assert.ok(grade(d, Array.from({ length: size }, (_, i) => i), SEED, size).every((x) => !x));
    }
  }
});

void test('grading marks exactly the cards in the right place', () => {
  const d = 5;
  const sol = solution(d, SEED, 6);
  const swapped = [...sol];
  [swapped[0], swapped[1]] = [swapped[1]!, swapped[0]!];
  assert.deepEqual(grade(d, swapped, SEED, 6), [false, false, true, true, true, true]);
});

void test('permutation validation is size aware', () => {
  assert.ok(isPermutation([0, 1, 2, 3, 4, 5], 6));
  assert.ok(isPermutation([0, 1, 2, 3, 4, 5, 6], 7));
  assert.equal(isPermutation([0, 1, 2, 3, 4, 5], 7), false);
  for (const bad of [[0, 1, 2, 3, 4], [0, 0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 6], [0, 1, 2, 3, 4, -1], [0, 1, 2, 3, 4, 5.5], 'abc', null, undefined, {}, ['0', 1, 2, 3, 4, 5]]) {
    assert.equal(isPermutation(bad, 6), false);
  }
});

void test('streak, rank and hint cleaning', () => {
  let s = { streak: 0, best: 0, last: 0, played: 0, solved: 0 };
  s = nextStreak(s, 1, true);
  s = nextStreak(s, 2, true);
  assert.deepEqual(s, { streak: 2, best: 2, last: 2, played: 2, solved: 2 });
  assert.equal(liveStreak(s, 3), 2);
  assert.equal(liveStreak(s, 4), 0);
  s = nextStreak(s, 3, false); // a miss breaks the streak, best survives
  assert.deepEqual(s, { streak: 0, best: 2, last: 3, played: 3, solved: 2 });
  s = nextStreak(s, 3, true); // same day twice is a no-op
  assert.deepEqual(s, { streak: 0, best: 2, last: 3, played: 3, solved: 2 });
  assert.equal(nextStreak(s, 4, true).streak, 1); // fresh start the next day
  assert.equal(nextStreak(s, 6, true).streak, 1);
  assert.deepEqual(rankFor(0), { name: 'Egg', nextName: 'Hatchling', nextAt: 1 });
  assert.equal(rankFor(1).name, 'Hatchling');
  assert.equal(rankFor(12).name, 'Starling');
  assert.equal(rankFor(100).name, 'Apex');
  assert.equal(rankFor(100).nextName, null);
  const items = ['bread', 'table'];
  assert.equal(cleanHint('Look at the ends', items), 'Look at the ends');
  assert.equal(cleanHint('abc', items), null);
  assert.equal(cleanHint('x'.repeat(71), items), null);
  assert.equal(cleanHint('bread is first', items), null);
  assert.equal(cleanHint('see www.x.com', items), null);
  assert.equal(cleanHint('ping me @bob', items), null);
  assert.equal(cleanHint('aaaaaaaaaaaa', items), null);
  assert.equal(cleanHint(5, items), null);
  assert.equal(cleanHint('line\nbreak here', items), 'line break here');
  // card names cannot be smuggled past the filter with spaces or punctuation
  assert.equal(cleanHint('b r e a d goes first', items), null);
  assert.equal(cleanHint('b.r.e.a.d goes first', items), null);
  assert.equal(cleanHint('br-ead goes first', items), null);
  // ordinary clue words stay allowed
  assert.equal(cleanHint('Count the letters twice', items), 'Count the letters twice');
  assert.equal(shareLine(3, [[true, false], [true, true]], true, BOARDS.std), 'Pecking Order #3 2/4  🟩⬜ / 🟩🟩');
  assert.equal(shareLine(3, [[false]], false, BOARDS.std), 'Pecking Order #3 X/4  ⬜');
  assert.equal(shareLine(3, [[true], [true]], true, BOARDS.xpt), 'Pecking Order Expert #3 2/3  🟩 / 🟩');
});

function fresh(dayOffset = 3) {
  const store = memStore();
  const clock = { t: EPOCH_MS + dayOffset * DAY_MS + 1000 };
  const svc = createService(store, () => clock.t, SEED);
  return { store, svc, clock, day: () => dayNumber(clock.t) };
}
const solOf = (day: number, board: BoardId = 'std') => solution(day, SEED, SIZE(board));
const wrongOrder = (day: number, board: BoardId = 'std') => {
  const s = [...solOf(day, board)];
  [s[0], s[1]] = [s[1]!, s[0]!];
  return s;
};

void test('state hides the answer while playing and unlocks clues in stages', async () => {
  const { svc, day } = fresh();
  let s = await svc.state(A, 'std', 't3_x');
  assert.equal(s.status, 'playing');
  assert.equal(s.theme, null);
  assert.equal(s.nudge, null);
  assert.equal(s.hints, null);
  assert.equal(s.reveal, null);
  assert.equal(s.share, null);
  assert.equal(JSON.stringify(s).includes(puzzleFor(day(), 'std').rule), false);
  s = (await svc.submit(A, 'std', null, wrongOrder(day()))).state;
  assert.equal(s.theme, puzzleFor(day(), 'std').theme);
  assert.equal(s.nudge, null);
  assert.equal(s.hints, null);
  s = (await svc.submit(A, 'std', null, wrongOrder(day()))).state;
  assert.equal(s.nudge, puzzleFor(day(), 'std').nudge);
  assert.deepEqual(s.hints, []);
  assert.equal(s.reveal, null);
  assert.equal(s.canHint, false);
});

void test('expert board: 7 cards, 3 tries, theme but never a nudge', async () => {
  const { svc, day } = fresh();
  let s = await svc.state(A, 'xpt', null);
  assert.equal(s.size, 7);
  assert.equal(s.maxAttempts, 3);
  assert.equal(s.cards.length, 7);
  s = (await svc.submit(A, 'xpt', null, wrongOrder(day(), 'xpt'))).state;
  assert.equal(s.theme, puzzleFor(day(), 'xpt').theme);
  assert.equal(s.nudge, null);
  s = (await svc.submit(A, 'xpt', null, wrongOrder(day(), 'xpt'))).state;
  assert.equal(s.nudge, null); // even after the second try
  assert.deepEqual(s.hints, []);
  s = (await svc.submit(A, 'xpt', null, wrongOrder(day(), 'xpt'))).state;
  assert.equal(s.status, 'failed'); // three strikes and you are out
  assert.equal(s.nudge, null); // the reveal shows the rule, never a nudge
  assert.ok(s.reveal);
  assert.match(s.share!, /^Pecking Order Expert #4 X\/3/);
});

void test('solving on try 2 updates stats, streak, reveal and share', async () => {
  const { svc, day } = fresh();
  await svc.submit(A, 'std', null, wrongOrder(day()));
  const s = (await svc.submit(A, 'std', 't3_x', solOf(day()))).state;
  assert.equal(s.status, 'solved');
  assert.equal(s.attempts.length, 2);
  assert.equal(s.stats.players, 1);
  assert.deepEqual(s.stats.solved, [0, 1, 0, 0]);
  assert.equal(s.stats.failed, 0);
  assert.equal(s.streak, 1);
  assert.equal(s.solvedTotal, 1);
  assert.ok(s.reveal);
  assert.equal(s.reveal!.rule, puzzleFor(day(), 'std').rule);
  assert.match(s.share!, /^Pecking Order #4 2\/4/);
  assert.equal(s.canHint, true);
});

void test('boards are independent: stats, streaks, hints and finish state do not mix', async () => {
  const { svc, day } = fresh();
  await svc.submit(A, 'std', null, solOf(day()));
  const xs = await svc.state(A, 'xpt', null);
  assert.equal(xs.status, 'playing'); // solving Standard does not finish Expert
  assert.equal(xs.streak, 0);
  assert.equal(xs.stats.players, 0);
  assert.equal(xs.attempts.length, 0);
  // but the career rank sees both boards
  const d = day();
  await svc.submit(A, 'xpt', null, solOf(d, 'xpt'));
  const s2 = await svc.state(A, 'std', null);
  assert.equal(s2.rank.solvedTotal, 2);
  assert.equal(s2.rank.name, 'Hatchling');
  // a hint left on Standard does not appear on Expert
  await svc.addHint(A, 'std', null, 'Count something small');
  const xs2 = await svc.state(A, 'xpt', null);
  assert.deepEqual(xs2.hints, []);
  // Standard share says Standard, Expert share says Expert
  assert.match(s2.share!, /^Pecking Order #4 1\/4/);
  assert.match(xs2.share!, /^Pecking Order Expert #4 1\/3/);
});

void test('first solvers are named on the leaderboard in order', async () => {
  const { svc, day, clock } = fresh();
  const d = day();
  const users = Array.from({ length: 7 }, (_, i) => ({ uid: `t2_l${i}xxxx`, username: `p${i}` }));
  for (const u of users) {
    clock.t += 60_000;
    await svc.submit(u, 'std', null, solOf(d));
  }
  const s = await svc.state(A, 'std', null);
  assert.equal(s.leaders.length, 5); // capped at five
  assert.deepEqual(
    s.leaders.map((l) => l.by),
    ['p0', 'p1', 'p2', 'p3', 'p4']
  );
  assert.ok(s.leaders.every((l) => l.tries === 1));
  // Expert has its own board leaders
  const xs = await svc.state(A, 'xpt', null);
  assert.equal(xs.leaders.length, 0);
  // a failed round never lands on the board
  for (let i = 0; i < TRIES('std'); i++) await svc.submit(A, 'std', null, wrongOrder(d));
  assert.ok(!s.leaders.some((l) => l.by === 'alice'));
});

void test('four misses fail the round and reveal the rule; no fifth try', async () => {
  const { svc, day } = fresh();
  for (let i = 0; i < TRIES('std'); i++) await svc.submit(A, 'std', null, wrongOrder(day()));
  const s = await svc.state(A, 'std', null);
  assert.equal(s.status, 'failed');
  assert.equal(s.stats.failed, 1);
  assert.equal(s.streak, 0);
  assert.equal(s.solvedTotal, 0);
  assert.ok(s.reveal);
  assert.match(s.share!, /X\/4/);
  await assert.rejects(() => svc.submit(A, 'std', null, solOf(day())), /already finished/);
});

void test('cannot submit after solving, bad input refused, nothing counted for bad input', async () => {
  const { svc, day } = fresh();
  for (const bad of [[0, 1, 2], 'x', null, [0, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 9], [0, 1, 2, 3, 4, 5, 6]]) {
    await assert.rejects(() => svc.submit(A, 'std', null, bad), GameError);
  }
  assert.equal((await svc.state(A, 'std', null)).attempts.length, 0);
  await svc.submit(A, 'std', null, solOf(day()));
  await assert.rejects(() => svc.submit(A, 'std', null, wrongOrder(day())), /already finished/);
  assert.equal((await svc.state(A, 'std', null)).attempts.length, 1);
});

void test('concurrent submits never exceed the attempt budget or double count a finish', async () => {
  const { svc, day } = fresh();
  const rs = await Promise.allSettled(Array.from({ length: 8 }, () => svc.submit(A, 'std', null, wrongOrder(day()))));
  const s = await svc.state(A, 'std', null);
  assert.ok(s.attempts.length <= TRIES('std'));
  assert.ok(rs.filter((r) => r.status === 'fulfilled').length >= 1);
  assert.ok(s.stats.failed <= 1);
  assert.ok(s.stats.players <= 1);
});

void test('streak across days, break after a gap, recap', async () => {
  const { svc, clock } = fresh();
  const d1 = dayNumber(clock.t);
  await svc.submit(A, 'std', null, solOf(d1));
  clock.t += DAY_MS;
  const d2 = dayNumber(clock.t);
  await svc.submit(A, 'std', null, solOf(d2));
  let s = await svc.state(A, 'std', null);
  assert.equal(s.streak, 2);
  assert.equal(s.solvedTotal, 2);
  assert.deepEqual(s.recap, { day: d2 - 1, solved: true, tries: 1 });
  clock.t += 3 * DAY_MS;
  s = await svc.state(A, 'std', null);
  assert.equal(s.streak, 0);
  assert.equal(s.best, 2);
  assert.equal(s.recap, null);
});

void test('a miss after a solved day breaks the streak but keeps the best', async () => {
  const { svc, clock } = fresh();
  await svc.submit(A, 'std', null, solOf(dayNumber(clock.t)));
  clock.t += DAY_MS;
  const d2 = dayNumber(clock.t);
  for (let i = 0; i < TRIES('std'); i++) await svc.submit(A, 'std', null, wrongOrder(d2));
  const s = await svc.state(A, 'std', null);
  assert.equal(s.status, 'failed');
  assert.equal(s.streak, 0);
  assert.equal(s.best, 1);
  assert.equal(s.played, 2);
  assert.equal(s.solvedTotal, 1);
});

void test('stale client after midnight is refused', async () => {
  const { svc, clock } = fresh();
  const d = dayNumber(clock.t);
  clock.t += DAY_MS;
  await assert.rejects(() => svc.submit(A, 'std', null, [0, 1, 2, 3, 4, 5], d), /new puzzle/i);
  await assert.rejects(() => svc.addHint(A, 'std', null, 'whatever hint', d), GameError);
  await assert.rejects(() => svc.voteHint(A, 'std', null, 'x', d), GameError);
  const ok = await svc.submit(A, 'std', null, wrongOrder(d + 1), d + 1);
  assert.equal(ok.state.day, d + 1);
});

void test('community hints: finish first, one each, votes once, not own, reports hide, no card names', async () => {
  const { svc, day } = fresh();
  const d = day();
  await assert.rejects(() => svc.addHint(A, 'std', null, 'Look at the ends'), /Finish/);
  await svc.submit(A, 'std', null, solOf(d));
  await svc.submit(B, 'std', null, wrongOrder(d));
  await svc.submit(B, 'std', null, solOf(d));
  const items = puzzleFor(d, 'std').items;
  await assert.rejects(() => svc.addHint(A, 'std', null, `${items[0]} goes first`), /do not name/);
  const st = await svc.addHint(A, 'std', null, 'Count something small');
  const id = st.state.hints![0]!.id;
  await assert.rejects(() => svc.addHint(A, 'std', null, 'Second hint here'), /already left/);
  await assert.rejects(() => svc.voteHint(A, 'std', null, id), /own/);
  await svc.voteHint(B, 'std', null, id);
  const again = await svc.voteHint(B, 'std', null, id);
  assert.equal(again.state.hints![0]!.votes, 1);
  assert.equal(again.state.hints![0]!.voted, true);
  await assert.rejects(() => svc.voteHint(B, 'std', null, 'nope'), /Unknown hint/);
  // C has played one try only: hints stay locked
  await svc.submit(C, 'std', null, wrongOrder(d));
  await assert.rejects(() => svc.voteHint(C, 'std', null, id), /unlock/);
  assert.equal((await svc.state(C, 'std', null)).hints, null);
  await svc.submit(C, 'std', null, wrongOrder(d));
  const E = { uid: 't2_eeeeee', username: 'eve' };
  const D = { uid: 't2_dddddd', username: 'dan' };
  for (const u of [D, E]) {
    await svc.submit(u, 'std', null, wrongOrder(d));
    await svc.submit(u, 'std', null, wrongOrder(d));
  }
  await svc.reportHint(B, 'std', null, id);
  await svc.reportHint(C, 'std', null, id);
  await svc.reportHint(D, 'std', null, id);
  assert.equal((await svc.state(E, 'std', null)).hints!.length, 0);
  assert.equal((await svc.state(A, 'std', null)).hints!.length, 1);
  await assert.rejects(() => svc.reportHint(A, 'std', null, id), /yours/);
});

void test('hint list is ranked by votes', async () => {
  const { svc, day } = fresh();
  const d = day();
  const users = Array.from({ length: 8 }, (_, i) => ({ uid: `t2_u${i}xxxx`, username: `u${i}` }));
  for (const u of users) await svc.submit(u, 'std', null, solOf(d));
  for (const [i, u] of users.entries()) await svc.addHint(u, 'std', null, `nudge number ${i}`);
  const target = (await svc.state(users[7]!, 'std', null)).hints!.find((h) => h.mine)!;
  for (const u of users.slice(1, 5)) await svc.voteHint(u, 'std', null, target.id);
  const after = await svc.state(users[0]!, 'std', null);
  assert.equal(after.hints![0]!.id, target.id);
  assert.ok(after.hints!.length <= 5);
});

// Local preview: the real game service on an in-memory store, served with the built client.
// Not part of the Devvit bundle. Run: npx tsx scripts/preview.ts
// PREVIEW_NOW pins the clock (ms epoch) so a specific puzzle day can be previewed.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createService, GameError } from '../src/server/core/service';
import { memStore } from '../src/server/core/memstore';
import { dayNumber, grade, solution, type BoardId } from '../src/shared/game';
import { BOARDS } from '../src/shared/const';

const store = memStore();
const day0 = Number(process.env.PREVIEW_NOW ?? Date.now());
const SEED = 42; // preview-only seed; production keeps its own in Redis
const svc = createService(store, () => day0, SEED);
const root = path.resolve('dist/client');
const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.map': 'application/json' };

/** An order with exactly k positions right: start from the solution, derange the rest. */
function orderWith(day: number, k: number, board: BoardId): number[] {
  const size = BOARDS[board].size;
  const sol = solution(day, SEED, size);
  const wrong: number[] = [];
  const out = sol.slice();
  for (let i = 0; i < size - k; i++) wrong.push(i);
  // rotate the "wrong" positions so none of them keeps its solved card
  const cards = wrong.map((p) => sol[p] ?? 0);
  cards.push(cards.shift() ?? 0);
  wrong.forEach((p, i) => {
    out[p] = cards[i] ?? 0;
  });
  return out;
}

async function seed() {
  const day = dayNumber(day0);
  const names = ['maya', 'orbit_fan', 'kiwi77', 'dantheman', 'quietriver', 'pixel_pete', 'sana_k', 'moss', 'tinfoil', 'leo', 'june', 'basil'];
  // tries before solving (0 = never solves): a believable spread
  const plans = [1, 2, 2, 3, 3, 4, 2, 3, 0, 4, 3, 0];
  for (const [i, n] of names.entries()) {
    const u = { uid: `t2_seed${i}xx`, username: n };
    const plan = plans[i] ?? 3;
    let tries = plan === 0 ? 4 : plan;
    while (tries-- > 0) {
      const last = tries === 0 && plan > 0;
      // ramp: later attempts get more positions right
      const k = last ? BOARDS.std.size : Math.min(BOARDS.std.size - 2, Math.floor(((plan || 4) - tries) * 1.5 + (i % 3)));
      const order = last ? solution(day, SEED, BOARDS.std.size) : orderWith(day, Math.max(0, Math.min(k, BOARDS.std.size - 1)), 'std');
      if (grade(day, order, SEED, BOARDS.std.size).every(Boolean) !== last) continue; // keep stats honest
      try {
        await svc.submit(u, 'std', null, order);
      } catch {
        break;
      }
    }
  }
  // community hints from players who finished
  const hints: [number, string][] = [
    [0, 'Read the cards out loud first'],
    [1, 'Count something you can count'],
    [3, 'The theme matters more than the letters'],
    [5, 'Smallest first, but smallest what?'],
  ];
  for (const [i, text] of hints) {
    try {
      await svc.addHint({ uid: `t2_seed${i}xx`, username: names[i] ?? 'x' }, 'std', null, text);
    } catch {
      // they did not finish, fine
    }
  }
  // a few votes on the hints, from players who have played enough to see them
  const state = await svc.state({ uid: 't2_seed9xx', username: 'leo' }, 'std', null);
  const hs = state.hints ?? [];
  const voters = [2, 4, 6, 7, 9, 10, 1, 3];
  for (const [j, h] of hs.entries()) {
    const want = j === 0 ? 5 : 2;
    let got = 0;
    for (const vi of voters) {
      if (got >= want) break;
      try {
        await svc.voteHint({ uid: `t2_seed${vi}xx`, username: names[vi] ?? 'x' }, 'std', null, h.id);
        got++;
      } catch {
        // cannot vote this one (own hint or locked), try the next voter
      }
    }
  }
}

async function seedExpert() {
  const day = dayNumber(day0);
  const names = ['comet_tail', 'nina_w', 'rook'];
  const plans = [1, 2, 3];
  for (const [i, n] of names.entries()) {
    const u = { uid: `t2_xseed${i}xx`, username: n };
    const plan = plans[i] ?? 2;
    for (let t = plan; t > 0; t--) {
      const last = t === 1;
      const order = last ? solution(day, SEED, BOARDS.xpt.size) : orderWith(day, Math.min(BOARDS.xpt.size - 2, plan - t + 1), 'xpt');
      try {
        await svc.submit(u, 'xpt', null, order);
      } catch {
        break;
      }
    }
  }
}

const me = { uid: 't2_me1234', username: 'preview_user' };
const send = (res: http.ServerResponse, code: number, obj: unknown) => {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
};

await seed();
await seedExpert();
http
  .createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname.startsWith('/api/')) {
      let b: Record<string, unknown> = {};
      if (req.method === 'POST') {
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        try {
          b = JSON.parse(Buffer.concat(chunks).toString() || '{}');
        } catch {
          b = {};
        }
      }
      if (url.pathname === '/api/reset') {
        store.clear();
        await seed();
        await seedExpert();
        return send(res, 200, { type: 'ok' });
      }
      try {
        const pid = 't3_preview';
        const board = (b.board ?? url.searchParams.get('board') ?? 'std') as BoardId;
        if (url.pathname === '/api/state') return send(res, 200, await svc.state(me, board, pid));
        if (url.pathname === '/api/submit') return send(res, 200, await svc.submit(me, board, pid, b.order, b.day));
        if (url.pathname === '/api/hint') return send(res, 200, await svc.addHint(me, board, pid, b.text, b.day));
        if (url.pathname === '/api/vote') return send(res, 200, await svc.voteHint(me, board, pid, b.id, b.day));
        if (url.pathname === '/api/report') return send(res, 200, await svc.reportHint(me, board, pid, b.id, b.day));
        if (url.pathname === '/api/share') return send(res, 200, { type: 'ok', state: await svc.state(me, board, pid) });
        return send(res, 404, { type: 'error', message: 'nope' });
      } catch (e) {
        if (e instanceof GameError) return send(res, e.status, { type: 'error', message: e.message });
        return send(res, 500, { type: 'error', message: 'boom' });
      }
    }
    const f = path.join(root, url.pathname === '/' ? 'splash.html' : url.pathname);
    if (!f.startsWith(root) || !fs.existsSync(f)) {
      res.writeHead(404);
      return res.end('not found');
    }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] ?? 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  })
  .listen(5757, () => console.log('preview on 5757'));

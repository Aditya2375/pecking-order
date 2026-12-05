import { Hono } from 'hono';
import { context, reddit, redis } from '@devvit/web/server';
import { GameError, boardOf, createService, type Actor, type Store } from '../core/service';
import { dayNumber } from '../../shared/game';
import type { ErrorResponse } from '../../shared/api';

export const api = new Hono();

// The real Redis client covers the slice of Store the game uses.
const store: Store = {
  get: (key) => redis.get(key),
  incrBy: (key, v) => redis.incrBy(key, v),
  expire: (key, s) => redis.expire(key, s),
  hGet: (key, f) => redis.hGet(key, f),
  hGetAll: (key) => redis.hGetAll(key),
  hMGet: (key, f) => redis.hMGet(key, f),
  hSet: (key, fv) => redis.hSet(key, fv),
  hSetNX: (key, f, v) => redis.hSetNX(key, f, v),
  hIncrBy: (key, f, v) => redis.hIncrBy(key, f, v),
};
const service = createService(store);

async function actor(): Promise<Actor> {
  const uid = context.userId;
  const username = await reddit.getCurrentUsername();
  if (!uid || !username) throw new GameError('Log in to Reddit to play Pecking Order.', 403);
  return { uid, username };
}

const postId = (): string | null => context.postId ?? null;

function fail(c: { json: (b: ErrorResponse, s: 400 | 403 | 404 | 409 | 429 | 500) => Response }, e: unknown) {
  if (e instanceof GameError) return c.json({ type: 'error', message: e.message }, e.status);
  console.error('Pecking Order API error:', e);
  return c.json({ type: 'error', message: 'Something went wrong. Try again.' }, 500);
}

async function body(c: { req: { json: () => Promise<unknown> } }): Promise<Record<string, unknown>> {
  try {
    const b = await c.req.json();
    return typeof b === 'object' && b !== null ? (b as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

api.get('/state', async (c) => {
  try {
    return c.json(await service.state(await actor(), boardOf(c.req.query('board')), postId()));
  } catch (e) {
    return fail(c, e);
  }
});

api.post('/submit', async (c) => {
  try {
    const b = await body(c);
    return c.json(await service.submit(await actor(), boardOf(b.board), postId(), b.order, b.day));
  } catch (e) {
    return fail(c, e);
  }
});

api.post('/hint', async (c) => {
  try {
    const b = await body(c);
    return c.json(await service.addHint(await actor(), boardOf(b.board), postId(), b.text, b.day));
  } catch (e) {
    return fail(c, e);
  }
});

api.post('/vote', async (c) => {
  try {
    const b = await body(c);
    return c.json(await service.voteHint(await actor(), boardOf(b.board), postId(), b.id, b.day));
  } catch (e) {
    return fail(c, e);
  }
});

api.post('/report', async (c) => {
  try {
    const b = await body(c);
    return c.json(await service.reportHint(await actor(), boardOf(b.board), postId(), b.id, b.day));
  } catch (e) {
    return fail(c, e);
  }
});

/** Optional: post the player's result as a comment, only when they press the button. */
/** Optional: post the player's result as a comment, only when they press the button. */
api.post('/share', async (c) => {
  try {
    const a = await actor();
    const board = boardOf((await body(c)).board);
    const pid = postId();
    if (!pid) throw new GameError('Open a Pecking Order post first', 400);
    const s = await service.state(a, board, pid);
    if (!s.share) throw new GameError('Finish the puzzle first', 403);
    const day = dayNumber(Date.now());
    const shareKey = `pu:${board}:${a.uid}:${day}`;
    const first = await redis.hSetNX(shareKey, 'shared', '1');
    if (first !== 1) throw new GameError('You already shared this board today', 409);
    try {
      await reddit.submitComment({ id: pid as `t3_${string}`, text: s.share, runAs: 'USER' });
    } catch (err) {
      await redis.hDel(shareKey, ['shared']);
      console.error('share failed', err);
      throw new GameError('Reddit did not accept the comment. You can still reply to the post yourself.', 400);
    }
    return c.json({ type: 'ok', state: s });
  } catch (e) {
    return fail(c, e);
  }
});

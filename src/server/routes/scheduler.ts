import { Hono } from 'hono';
import type { TaskResponse } from '@devvit/web/server';
import { createDailyPost } from '../core/post';

export const scheduler = new Hono();

// Runs at 00:00 UTC. Safe to run twice: createDailyPost claims the day first.
scheduler.post('/daily-post', async (c) => {
  try {
    const post = await createDailyPost();
    console.log(post ? `Posted Pecking Order #${post.day}` : 'Daily post already exists');
    return c.json<TaskResponse>({ status: 'ok' }, 200);
  } catch (error) {
    console.error(`Daily post failed: ${error}`);
    return c.json<TaskResponse>({ status: 'error' } as TaskResponse, 500);
  }
});

import { context, reddit, redis } from '@devvit/web/server';
import { dayNumber } from '../../shared/game';

/** Creates today's post once per day per community. Returns null when it already exists. */
export async function createDailyPost(): Promise<{ id: string; day: number } | null> {
  const day = dayNumber(Date.now());
  // the claim expires so a crash between claim and post cannot block the day forever
  const claim = await redis.set(`post:${day}`, 'pending', { nx: true, expiration: new Date(Date.now() + 60 * 60 * 1000) });
  if (!claim) return null;
  try {
    // no theme in the title: the theme is a clue that unlocks after the first try
    const title = `Pecking Order #${day}: one hidden rule, two boards. Put them in order.`;
    const post = await reddit.submitCustomPost({ title });
    await redis.set(`post:${day}`, post.id);
    return { id: post.id, day };
  } catch (error) {
    await redis.del(`post:${day}`);
    throw error;
  }
}

export const subredditName = (): string => context.subredditName ?? '';

import type { Context, Next } from 'hono';
import type { Env } from '../env';

type RateLimitOptions = {
  windowSecs: number;
  maxRequests: number;
  keyPrefix: string;
};

export function rateLimit(options: RateLimitOptions) {
  return async (c: Context<{ Bindings: Env }>, next: Next) => {
    // ponytail: skip in dev — local proxy has no CF-Connecting-IP so all traffic hits rl:*:unknown
    if ((c.env.ENVIRONMENT ?? 'dev') === 'dev') {
      await next();
      return;
    }

    const ip = c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For')?.split(',')[0]?.trim() || 'unknown';
    const key = `${options.keyPrefix}:${ip}`;

    const currentStr = await c.env.KV.get(key);
    const current = currentStr ? parseInt(currentStr, 10) : 0;
    const nextCount = current + 1;

    await c.env.KV.put(key, nextCount.toString(), { expirationTtl: options.windowSecs });

    if (nextCount > options.maxRequests) {
      return c.json({ error: { code: 'RATE_LIMITED', message: 'Too many requests' } }, 429);
    }

    await next();
  };
}

import type { Context } from 'hono';
import type { Env } from '../../env';

async function checkDb(env: Env): Promise<'ok' | 'error'> {
  try {
    await env.DB.prepare('SELECT 1').first();
    return 'ok';
  } catch {
    return 'error';
  }
}

export async function getHealth(c: Context<{ Bindings: Env }>) {
  const db = await checkDb(c.env);
  const body = {
    status: db === 'ok' ? 'ok' : 'degraded',
    db,
    uptime_s: 0,
  };
  if (db !== 'ok') {
    return c.json(body, 503);
  }
  return c.json({ status: 'ok', db, uptime_s: 0 });
}

import type { Context } from 'hono';
import type { Env } from '../../env';
import { ensureSeedDevRoster } from '../roster/seed-dev-roster';

async function checkDb(env: Env): Promise<'ok' | 'error'> {
  try {
    await env.DB.prepare('SELECT 1').first();
    return 'ok';
  } catch {
    return 'error';
  }
}

export async function getHealth(c: Context<{ Bindings: Env }>) {
  // Unauthenticated route: only ever seed demo data in local dev.
  if (String(c.env.ENVIRONMENT ?? 'dev') === 'dev' && String(c.env.SEED_DEV_ROSTER ?? '') === 'true') {
    try {
      await ensureSeedDevRoster(c.env.KV);
    } catch (err) {
      console.error('seed dev roster failed', err);
    }
  }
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

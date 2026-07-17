import { Hono } from 'hono';
import { logger, logStartup } from './middleware/logger';
import { getHealth } from './modules/health/routes';
import type { Env } from './env';

const app = new Hono<{ Bindings: Env }>();

let started = false;
app.use('*', async (c, next) => {
  if (!started) {
    logStartup(String(c.env.ENVIRONMENT ?? 'dev'));
    started = true;
  }
  await next();
});

app.use('*', logger());
app.get('/v1/health', getHealth);

export default app;

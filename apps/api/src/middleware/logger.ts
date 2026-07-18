import type { Context, Next } from 'hono';

type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

export type LogVars = { traceId: string };

const SLOW_MS = 200;

function clientIp(c: Context): string | undefined {
  return c.req.header('CF-Connecting-IP') ?? c.req.header('X-Forwarded-For')?.split(',')[0]?.trim();
}

export function traceId(c: Context): string {
  return c.get('traceId') ?? crypto.randomUUID();
}

export function logJson(
  level: LogLevel,
  message: string,
  fields: Record<string, unknown> = {},
  tid?: string,
) {
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      service: 'classsync-api',
      trace_id: tid ?? crypto.randomUUID(),
      message,
      ...fields,
    }),
  );
}

export function logAuthFailure(c: Context, reason: string, route: string) {
  logJson(
    'WARN',
    'auth failure',
    {
      route,
      reason,
      client_ip: clientIp(c),
    },
    traceId(c),
  );
}

export function logFeatureSuccess(
  c: Context,
  feature: string,
  action: string,
  fields: Record<string, unknown> = {},
) {
  logJson(
    'INFO',
    `${feature} ${action}`,
    { feature, action, ...fields },
    traceId(c),
  );
}

export function logFeatureError(
  c: Context,
  feature: string,
  action: string,
  err: unknown,
  fields: Record<string, unknown> = {},
) {
  const message = err instanceof Error ? err.message : String(err);
  logJson(
    'ERROR',
    `${feature} ${action} failed`,
    {
      feature,
      action,
      error: message,
      ...fields,
    },
    traceId(c),
  );
}

export function logger() {
  return async (c: Context, next: Next) => {
    c.set('traceId', crypto.randomUUID());
    const start = Date.now();
    try {
      await next();
    } catch (err) {
      logFeatureError(c, 'api', c.req.method + ' ' + c.req.path, err);
      throw err;
    } finally {
      const duration_ms = Date.now() - start;
      const route = `${c.req.method} ${c.req.path}`;
      const status = c.res.status;
      logJson(
        'INFO',
        'request complete',
        { route, duration_ms, status },
        traceId(c),
      );
      if (duration_ms > SLOW_MS) {
        logJson(
          'WARN',
          'slow request',
          { route, duration_ms, threshold_ms: SLOW_MS },
          traceId(c),
        );
      }
    }
  };
}

export function logStartup(environment: string) {
  logJson('INFO', 'worker cold start', { environment, d1_binding: 'DB' });
}

import type { Context, Next } from 'hono';

type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

export function logJson(level: LogLevel, message: string, fields: Record<string, unknown> = {}) {
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      service: 'classsync-api',
      trace_id: crypto.randomUUID(),
      message,
      ...fields,
    })
  );
}

export function logger() {
  return async (c: Context, next: Next) => {
    const start = Date.now();
    await next();
    logJson('INFO', 'request complete', {
      route: `${c.req.method} ${c.req.path}`,
      duration_ms: Date.now() - start,
      status: c.res.status,
    });
  };
}

export function logStartup(environment: string) {
  logJson('INFO', 'worker cold start', { environment, d1_binding: 'DB' });
}

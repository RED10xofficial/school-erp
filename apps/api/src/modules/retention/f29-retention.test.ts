import { beforeEach, describe, expect, it } from 'vitest';
import app from '../../index';
import type { Env } from '../../env';
import { runRetentionCleanup } from './cleanup';

function createMemoryKv() {
  const store = new Map<string, string>();
  const ttl = new Map<string, number | undefined>();
  let ops = 0;
  return {
    store,
    ttl,
    ops: () => ops,
    resetOps: () => {
      ops = 0;
    },
    async get(key: string | string[]): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
      ops += 1;
      if (Array.isArray(key)) return new Map(key.map((k) => [k, store.get(k) ?? null]));
      return store.get(key) ?? null;
    },
    async put(key: string, value: string, opts?: { expirationTtl?: number }) {
      ops += 1;
      ttl.set(key, opts?.expirationTtl);
      store.set(key, value);
    },
    async delete(key: string) {
      ops += 1;
      store.delete(key);
    },
    async list({ prefix }: { prefix: string }) {
      ops += 1;
      return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
    },
  };
}

function createEnv(): Env & { KV: ReturnType<typeof createMemoryKv> } {
  const statement = { first: async () => null, run: async () => ({ success: true }), all: async () => ({ results: [] }) };
  return {
    ENVIRONMENT: 'dev',
    DB: { prepare: () => ({ ...statement, bind: () => statement }) } as unknown as D1Database,
    KV: createMemoryKv() as unknown as KVNamespace & ReturnType<typeof createMemoryKv>,
    R2: {} as R2Bucket,
  };
}

type TestEnv = ReturnType<typeof createEnv>;

const PATH = '/v1/admin/privacy/retention';
const DAY = 24 * 60 * 60 * 1000;
const now = new Date();
/** A night after the one-week wait. */
const later = new Date(now.getTime() + 8 * DAY);
const daysAgo = (days: number) => new Date(later.getTime() - days * DAY).toISOString();
const OLD = daysAgo(500);
const RECENT = daysAgo(100);

let env: TestEnv;
let admin: Record<string, string>;

async function login(identifier: string, client: 'web' | 'mobile' = 'web'): Promise<Record<string, string>> {
  const res = await app.request(
    '/v1/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client': client },
      body: JSON.stringify({ identifier, password: 'CorrectHorseBattery1!' }),
    },
    env,
  );
  expect(res.status).toBe(200);
  if (client === 'mobile') {
    return { Authorization: `Bearer ${((await res.json()) as { access_token: string }).access_token}` };
  }
  return { Cookie: `classsync_session=${(res.headers.get('Set-Cookie') ?? '').match(/classsync_session=([^;]+)/)![1]}` };
}

async function call(method: string, body?: unknown, auth = admin) {
  const res = await app.request(
    PATH,
    { method, headers: { ...auth, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) },
    env,
  );
  return { status: res.status, body: (await res.json()) as any }; // eslint-disable-line @typescript-eslint/no-explicit-any
}

const put = (key: string, value: unknown) => env.KV.store.set(key, JSON.stringify(value));
const read = (key: string) => JSON.parse(env.KV.store.get(key) ?? 'null');
const has = (key: string) => env.KV.store.has(key);
const audits = () =>
  [...env.KV.store].filter(([k]) => k.startsWith('audit:')).map(([k, v]) => ({ key: k, ...JSON.parse(v) }));

function thread(id: string, messages: [string, string][], last = messages.at(-1)?.[1] ?? null) {
  put(`chat:thread:${id}`, { id, student_id: 's', subject_id: id, created_at: daysAgo(600), last_message_at: last });
  put(`chat:thread_msgs:${id}`, messages.map(([mid]) => mid));
  for (const [mid, at] of messages) put(`chat:msg:${mid}`, { id: mid, thread_id: id, body: 'x', created_at: at });
  put('chat:list:threads', [...(read('chat:list:threads') ?? []), id]);
}

function leave(id: string, submitted_at: string, end_date: string, status = 'approved') {
  put(`leave:app:${id}`, { id, student_id: 's1', submitted_at, end_date, status });
}

beforeEach(async () => {
  env = createEnv();
  admin = await login('admin@classsync.school');
});

describe('F29 retention settings', () => {
  it('keeps today’s behaviour until the office chooses', async () => {
    const { status, body } = await call('GET');
    expect(status).toBe(200);
    expect(body.types.map((t: { type: string; months: number | null }) => [t.type, t.months])).toEqual([
      ['chat', null],
      ['announcements', null],
      ['leave', null],
      ['homework', null],
      ['meetings', null],
      ['cases', null],
      ['audit', 3],
    ]);
    expect(body.last_cleanup).toBeNull();
  });

  it('saves only what is sent, audits real changes and gives a week before deleting', async () => {
    const { status, body } = await call('PUT', { chat: 12 });
    expect(status).toBe(200);
    const chat = body.types[0];
    expect(chat.months).toBe(12);
    const wait = Date.parse(chat.cleanup_starts_at) - Date.now();
    expect(wait).toBeGreaterThan(6.9 * DAY);
    expect(wait).toBeLessThanOrEqual(7 * DAY);
    expect(body.types[1].months).toBeNull();

    await call('PUT', { chat: 12, leave: null });
    const changes = audits().filter((a) => a.action === 'retention.update');
    expect(changes.map((a) => a.meta)).toEqual([{ chat: 'keep -> 12m' }]);
  });

  it('refuses periods that are not offered, unknown types and keeping activity records forever', async () => {
    for (const bad of [{ chat: 1 }, { chat: '12' }, { audit: null }, { audit: 1 }, { marks: 12 }, null]) {
      expect((await call('PUT', bad)).status).toBe(422);
    }
  });

  it('is for admins only', async () => {
    const teacher = await login('teacher@classsync.school', 'mobile');
    expect((await call('GET', undefined, teacher)).status).toBe(403);
    expect((await call('PUT', { chat: 12 }, teacher)).status).toBe(403);
  });

  it('gives new activity records the chosen lifetime', async () => {
    await call('PUT', { chat: 12 });
    const first = audits().find((a) => a.action === 'retention.update')!;
    expect(env.KV.ttl.get(first.key)).toBe(90 * 24 * 60 * 60);
    await call('PUT', { audit: 12 });
    const second = audits().find((a) => a.meta?.audit)!;
    expect(env.KV.ttl.get(second.key)).toBe(365 * 24 * 60 * 60);
  });
});

describe('F29 nightly clean-up', () => {
  it('deletes nothing without a setting, or in the first week', async () => {
    thread('t1', [['m1', OLD]]);
    await runRetentionCleanup(env, later);
    expect(has('chat:msg:m1')).toBe(true);
    expect(has('retention:sweep')).toBe(false);

    await call('PUT', { chat: 12 });
    await runRetentionCleanup(env, new Date(now.getTime() + 6 * DAY));
    expect(has('chat:msg:m1')).toBe(true);
    await runRetentionCleanup(env, later);
    expect(has('chat:msg:m1')).toBe(false);
  });

  it('removes only expired messages and keeps the chat usable', async () => {
    await call('PUT', { chat: 12 });
    thread('mixed', [['m1', OLD], ['m2', OLD], ['m3', RECENT]]);
    thread('all-old', [['m4', OLD]]);
    await runRetentionCleanup(env, later);

    expect(read('chat:thread_msgs:mixed')).toEqual(['m3']);
    expect(has('chat:msg:m1')).toBe(false);
    expect(has('chat:msg:m3')).toBe(true);
    expect(read('chat:thread:mixed').last_message_at).toBe(RECENT);
    expect(read('chat:thread_msgs:all-old')).toEqual([]);
    expect(read('chat:thread:all-old').last_message_at).toBeNull();

    expect((await call('GET')).body.last_cleanup).toEqual({
      at: later.toISOString(),
      deleted: { chat: 3, announcements: 0, leave: 0, homework: 0, meetings: 0, cases: 0 },
    });
    expect(audits().find((a) => a.action === 'retention.cleanup')).toMatchObject({
      actorUserId: 'system',
      meta: { chat: '3' },
    });
  });

  it('leaves a chat that is in use for another night', async () => {
    await call('PUT', { chat: 12 });
    thread('busy', [['m1', OLD], ['m2', new Date(later.getTime() - 60_000).toISOString()]]);
    await runRetentionCleanup(env, later);
    expect(has('chat:msg:m1')).toBe(true);
    await runRetentionCleanup(env, new Date(later.getTime() + DAY));
    expect(has('chat:msg:m1')).toBe(false);
  });

  it('removes expired announcements from every list and keeps other data', async () => {
    await call('PUT', { announcements: 12 });
    const audiences = [
      ['school', {}, 'school'],
      ['class', { class_id: 'c' }, 'class:c'],
      ['division', { division_id: 'd' }, 'division:d'],
      ['student', { student_id: 's' }, 'student:s'],
      ['all_teachers', {}, 'teachers'],
      ['teacher', { teacher_id: 't' }, 'teacher:t'],
      ['fee_overdue', { class_id: 'c' }, 'segment'],
    ] as const;
    put('announce:admin:list', ['new', ...audiences.map(([a]) => a)]);
    put('announce:admin:item:new', { id: 'new', audience: 'school', published_at: RECENT });
    for (const [audience, extra, list] of audiences) {
      put(`announce:admin:item:${audience}`, { id: audience, audience, ...extra, published_at: OLD });
      put(`announce:admin:${list}`, audience === 'school' ? ['new', 'school'] : [audience]);
    }
    put('announce:list:c:d', ['k2', 'k1']);
    put('announce:item:k1', { id: 'k1', published_at: OLD });
    put('announce:item:k2', { id: 'k2', published_at: RECENT });
    thread('t1', [['m1', OLD]]);

    await runRetentionCleanup(env, later);
    expect(read('announce:admin:list')).toEqual(['new']);
    expect(read('announce:admin:school')).toEqual(['new']);
    for (const [audience, , list] of audiences) {
      expect(has(`announce:admin:item:${audience}`)).toBe(false);
      expect(read(`announce:admin:${list}`)).not.toContain(audience);
    }
    expect(read('announce:list:c:d')).toEqual(['k2']);
    expect(has('announce:item:k1')).toBe(false);
    expect(has('chat:msg:m1')).toBe(true);
  });

  it('removes a leave application only when its last day has also expired', async () => {
    await call('PUT', { leave: 12 });
    leave('recent', RECENT, RECENT.slice(0, 10));
    leave('long', OLD, RECENT.slice(0, 10));
    leave('unanswered', OLD, OLD.slice(0, 10), 'pending');
    leave('old', OLD, OLD.slice(0, 10));
    const all = ['recent', 'long', 'unanswered', 'old'];
    put('leave:all-ids', all);
    put('leave:student:s1:ids', all);
    put('leave:pending-ids', ['unanswered']);
    put('attendance:mark:d:2025-01-01:s1', { status: 'leave' });

    await runRetentionCleanup(env, later);
    expect(read('leave:all-ids')).toEqual(['recent', 'long']);
    expect(read('leave:student:s1:ids')).toEqual(['recent', 'long']);
    expect(read('leave:pending-ids')).toEqual([]);
    expect(has('leave:app:old')).toBe(false);
    expect(has('leave:app:long')).toBe(true);
    expect(has('attendance:mark:d:2025-01-01:s1')).toBe(true);
  });

  it('stays within its operation budget and finishes over several runs', async () => {
    await call('PUT', { chat: 12, announcements: 12 });
    for (let t = 0; t < 30; t += 1) {
      thread(`t${t}`, Array.from({ length: 12 }, (_, m) => [`m${t}_${m}`, OLD] as [string, string]));
    }
    put('announce:list:c:d', Array.from({ length: 40 }, (_, i) => `k${i}`));
    for (let i = 0; i < 40; i += 1) put(`announce:item:k${i}`, { id: `k${i}`, published_at: OLD });
    const left = () => [...env.KV.store.keys()].filter((k) => /^(chat:msg|announce:item):/.test(k)).length;

    let runs = 0;
    while (left() > 0 && runs < 30) {
      env.KV.resetOps();
      await runRetentionCleanup(env, new Date(later.getTime() + runs * 600_000), 200);
      expect(env.KV.ops()).toBeLessThan(220);
      runs += 1;
    }
    expect(left()).toBe(0);
    expect(runs).toBeGreaterThan(3);
  });

  it('continues with the other types when one fails, and tries it again', async () => {
    await call('PUT', { chat: 12, leave: 12 });
    thread('t1', [['m1', OLD]]);
    env.KV.store.set('leave:all-ids', 'not json');
    await runRetentionCleanup(env, later);
    expect(has('chat:msg:m1')).toBe(false);
    expect(read('retention:sweep').done).toEqual(['chat']);
  });

  it('is started by the cron trigger', async () => {
    put('retention:settings', { chat: { months: 12, changed_at: new Date(now.getTime() - 30 * DAY).toISOString() } });
    thread('t1', [['m1', OLD]]);
    await app.scheduled({} as ScheduledController, env);
    expect(has('chat:msg:m1')).toBe(false);
  });
});

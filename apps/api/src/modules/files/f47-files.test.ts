import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../../index';
import type { Env } from '../../env';
import { cleanFile } from './file-clean';

const app = worker;
import { ERASURE_WAIT_DAYS } from '../data-requests/erasure';

function createMemoryKv() {
  const store = new Map<string, string>([['push:quiet-hours', JSON.stringify({ enabled: false })]]);
  return {
    store,
    async get(key: string | string[]): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (Array.isArray(key)) return new Map(key.map((k) => [k, store.get(k) ?? null]));
      return store.get(key) ?? null;
    },
    async put(key: string, value: string, opts?: { expirationTtl?: number }) {
      void opts;
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
    async list({ prefix }: { prefix: string }) {
      return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
    },
  };
}

function createMemoryR2() {
  const objects = new Map<string, Uint8Array>();
  return {
    objects,
    async put(key: string, value: Uint8Array | ArrayBuffer) {
      objects.set(key, new Uint8Array(value));
    },
    async get(key: string) {
      const bytes = objects.get(key);
      if (!bytes) return null;
      return { body: new Response(bytes).body, arrayBuffer: async () => bytes.slice().buffer };
    },
    async delete(keys: string | string[]) {
      for (const key of [keys].flat()) objects.delete(key);
    },
  };
}

function createEnv(environment: Env['ENVIRONMENT'] = 'dev', kv = createMemoryKv()): Env & { KV: ReturnType<typeof createMemoryKv>; R2: { objects: Map<string, Uint8Array> } } {
  return {
    ENVIRONMENT: environment,
    DB: {
      prepare: () => ({
        first: async () => ({ ok: 1 }),
        bind: () => ({
          first: async () => null,
          run: async () => ({ success: true }),
          all: async () => ({ results: [] }),
        }),
        run: async () => ({ success: true }),
        all: async () => ({ results: [] }),
      }),
    } as unknown as D1Database,
    KV: kv as unknown as KVNamespace,
    R2: createMemoryR2() as unknown as R2Bucket,
  } as unknown as Env & { KV: ReturnType<typeof createMemoryKv>; R2: { objects: Map<string, Uint8Array> } };
}

type TestEnv = ReturnType<typeof createEnv>;
type Auth = Record<string, string>;

const PASSWORD = 'CorrectHorseBattery1!';

async function login(env: TestEnv, identifier: string, client: 'web' | 'mobile'): Promise<Auth> {
  const res = await app.request(
    '/v1/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client': client },
      body: JSON.stringify({ identifier, password: PASSWORD }),
    },
    env,
  );
  expect(res.status).toBe(200);
  if (client === 'web') {
    const match = (res.headers.get('Set-Cookie') ?? '').match(/classsync_session=([^;]+)/);
    return { Cookie: `classsync_session=${match![1]}` };
  }
  const body = (await res.json()) as { access_token: string };
  return { Authorization: `Bearer ${body.access_token}` };
}

function json(auth: Auth) {
  return { ...auth, 'Content-Type': 'application/json' };
}

async function call(env: TestEnv, auth: Auth, method: string, path: string, body?: unknown) {
  const res = await app.request(
    path,
    { method, headers: json(auth), body: body === undefined ? undefined : JSON.stringify(body) },
    env,
  );
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : null) as any }; // eslint-disable-line @typescript-eslint/no-explicit-any
}

type Fixture = {
  office: Auth;
  principal: Auth;
  mother: Auth;
  father: Auth;
  teacher: Auth;
  motherLink: string;
  fatherLink: string;
  studentId: string;
  threadId: string;
  assignmentId: string;
  /** Another class: its teacher, and a guardian of a child in it. */
  otherTeacher: Auth;
  stranger: Auth;
};

const ROSTER = '/v1/admin/roster';

async function make(env: TestEnv, auth: Auth, path: string, body: unknown) {
  const res = await call(env, auth, 'POST', path, body);
  expect(res.status, `${path} ${JSON.stringify(res.body)}`).toBeLessThan(300);
  return res.body;
}

async function seed(env: TestEnv): Promise<Fixture> {
  const office = await login(env, 'admin@classsync.school', 'web');
  const person = (kind: string, name: string) =>
    make(env, office, `${ROSTER}/${kind}`, { email: `f47.${name}@classsync.school`, display_name: name, password: PASSWORD, phone: '+919800000001' });
  const mother = await person('linked-contacts', 'mother');
  const father = await person('linked-contacts', 'father');
  const teacher = await person('teachers', 'teacher');
  await person('admins', 'head');
  const klass = await make(env, office, `${ROSTER}/classes`, { name: 'Class 5', grade: '5' });
  const division = await make(env, office, `${ROSTER}/classes/${klass.id}/divisions`, { name: 'A' });
  const subject = await make(env, office, `${ROSTER}/subjects`, { name: 'Maths' });
  const assignment = await make(env, office, `${ROSTER}/teaching-assignments`, {
    teacher_id: teacher.id,
    class_id: klass.id,
    division_id: division.id,
    subject_id: subject.id,
    starts_on: '2026-06-01',
  });
  await make(env, office, `${ROSTER}/class-teachers`, {
    teacher_id: teacher.id,
    class_id: klass.id,
    division_id: division.id,
    starts_on: '2026-06-01',
  });
  const otherTeacher = await person('teachers', 'other');
  const stranger = await person('linked-contacts', 'stranger');
  const divisionB = await make(env, office, `${ROSTER}/classes/${klass.id}/divisions`, { name: 'B' });
  await make(env, office, `${ROSTER}/teaching-assignments`, {
    teacher_id: otherTeacher.id,
    class_id: klass.id,
    division_id: divisionB.id,
    subject_id: subject.id,
    starts_on: '2026-06-01',
  });
  await make(env, office, `${ROSTER}/students`, {
    name: 'Rahul Das',
    admission_no: 'S2',
    class_id: klass.id,
    division_id: divisionB.id,
    primary_guardian: { linked_contact_id: stranger.id },
  });
  const student = await make(env, office, `${ROSTER}/students`, {
    name: 'Anjali Menon',
    admission_no: 'S1',
    class_id: klass.id,
    division_id: division.id,
    primary_guardian: { linked_contact_id: mother.id },
  });
  const fatherLink = await make(env, office, `${ROSTER}/student-links`, {
    student_id: student.id,
    linked_contact_id: father.id,
    is_primary_guardian: false,
  });
  const parent = async (name: string) => {
    const auth = await login(env, `f47.${name}@classsync.school`, 'mobile');
    await call(env, auth, 'POST', '/v1/mode', { mode: 'LinkedContact' });
    expect((await call(env, auth, 'PUT', '/v1/me/active-child', { student_id: student.id })).status).toBe(200);
    return auth;
  };
  const motherAuth = await parent('mother');
  const fatherAuth = await parent('father');
  const teacherAuth = await login(env, 'f47.teacher@classsync.school', 'mobile');
  await call(env, teacherAuth, 'POST', '/v1/mode', { mode: 'Teacher' });
  const thread = await make(env, teacherAuth, '/v1/chat/threads', { student_id: student.id, subject_id: subject.id });
  const strangerAuth = await login(env, 'f47.stranger@classsync.school', 'mobile');
  await call(env, strangerAuth, 'POST', '/v1/mode', { mode: 'LinkedContact' });
  const otherAuth = await login(env, 'f47.other@classsync.school', 'mobile');
  await call(env, otherAuth, 'POST', '/v1/mode', { mode: 'Teacher' });
  return {
    office,
    principal: await login(env, 'f47.head@classsync.school', 'web'),
    mother: motherAuth,
    father: fatherAuth,
    teacher: teacherAuth,
    motherLink: student.primary_guardian.link_id,
    fatherLink: fatherLink.id,
    studentId: student.id,
    threadId: thread.id,
    assignmentId: assignment.id,
    otherTeacher: otherAuth,
    stranger: strangerAuth,
  };
}

const bytes = (...parts: (string | number[])[]) =>
  Uint8Array.from(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));
const segment = (marker: number, ...parts: (string | number[])[]) => {
  const data = [...bytes(...parts)];
  return [0xff, marker, (data.length + 2) >> 8, (data.length + 2) & 255, ...data];
};
/** Orientation 6 and a camera name, as a phone writes them (little-endian). */
const EXIF = segment(0xe1, 'Exif', [0, 0], 'II', [42, 0, 8, 0, 0, 0, 1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0], 'GPS 9.93N SecretPhone');
const JPEG = bytes([0xff, 0xd8], segment(0xe0, 'JFIF', [0]), EXIF, segment(0xfe, 'a comment'), segment(0xda, [1, 2, 3]), [9, 0xff, 0, 8, 0xff, 0xd9], 'hidden after the end');
const PDF = bytes('%PDF-1.4 worksheet');
const pngChunk = (name: string, data: string) => [0, 0, 0, data.length, ...bytes(name, data), 1, 2, 3, 4];
const PNG = bytes([0x89], 'PNG', [13, 10, 26, 10], pngChunk('IHDR', 'size'), pngChunk('tEXt', 'SecretPlace'), pngChunk('IDAT', 'picture'), pngChunk('IEND', ''), 'tail');
const text = (b: Uint8Array) => String.fromCharCode(...b);

describe('F47 what is in a file', () => {
  it('removes place, phone and comments from a photo, and keeps which way up it is', () => {
    const clean = cleanFile(JPEG)!;
    expect(clean.type).toBe('image/jpeg');
    expect(text(clean.bytes)).not.toMatch(/GPS|SecretPhone|comment|hidden/);
    // The orientation block: tag 0x0112, a number, once, value 6.
    expect(text(clean.bytes)).toContain(text(bytes([0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6])));
    expect([...clean.bytes.slice(-6)]).toEqual([9, 0xff, 0, 8, 0xff, 0xd9]);
    // Cleaning again changes nothing.
    expect(cleanFile(clean.bytes)!.bytes).toEqual(clean.bytes);
  });

  it('removes text from a PNG and refuses other or broken files', () => {
    const clean = text(cleanFile(PNG)!.bytes);
    expect(clean).toContain('picture');
    expect(clean).not.toMatch(/Secret|tail/);
    expect(cleanFile(bytes('<html><script>'))).toBeNull();
    expect(cleanFile(bytes('MZ program'))).toBeNull();
    expect(cleanFile(JPEG.slice(0, 40))).toBeNull();
    expect(cleanFile(new Uint8Array())).toBeNull();
  });
});

describe('F47 attachments', () => {
  let base: Map<string, string>;
  let env: TestEnv;
  let fx: Fixture;

  beforeAll(async () => {
    const first = createEnv();
    fx = await seed(first);
    base = first.KV.store;
  }, 30_000);
  beforeEach(() => {
    const kv = createMemoryKv();
    for (const [k, v] of base) if (!k.startsWith('rl:')) kv.store.set(k, v);
    env = createEnv('dev', kv);
  });

  const add = (auth: Auth, data: Uint8Array = PDF, name = 'Worksheet.pdf') =>
    app.request('/v1/files', { method: 'POST', headers: { ...auth, 'X-File-Name': encodeURIComponent(name) }, body: data }, env);
  const added = async (auth: Auth, data?: Uint8Array, name?: string) => {
    const res = await add(auth, data, name);
    expect(res.status).toBe(201);
    return (await res.json()) as { id: string; name: string; type: string; size: number };
  };
  const status = async (auth: Auth, id: string) => (await app.request(`/v1/files/${id}`, { headers: auth }, env)).status;
  /** Who can open the file, in the order of `people`. */
  const people = () => [fx.mother, fx.father, fx.teacher, fx.stranger, fx.otherTeacher, fx.office];
  const seenBy = (id: string) => Promise.all(people().map(async (p) => (await status(p, id)) === 200));
  const say = (auth: Auth, body: string, file_ids?: unknown) =>
    call(env, auth, 'POST', `/v1/chat/threads/${fx.threadId}/messages`, { body, file_ids });
  const chatFile = async () => {
    const file = await added(fx.mother, JPEG, 'photo.jpg');
    const sent = await say(fx.mother, '', [file.id]);
    expect(sent.status).toBe(201);
    return { file, message: sent.body.id as string };
  };
  const nightly = (at: Date) => {
    vi.useFakeTimers({ now: at, toFake: ['Date'] });
    return worker.scheduled({ cron: '*/10 19-22 * * *' } as ScheduledController, env).finally(() => vi.useRealTimers());
  };
  const later = (days: number) => new Date(Date.now() + days * 86_400_000);

  it('a photo sent in chat opens for the family and the teacher only', async () => {
    const { file } = await chatFile();
    expect(await seenBy(file.id)).toEqual([true, true, true, false, false, false]);
    const list = await call(env, fx.teacher, 'GET', `/v1/chat/threads/${fx.threadId}/messages`);
    expect(list.body.data.at(-1)).toMatchObject({ body: '', files: [file] });

    const res = await app.request(`/v1/files/${file.id}`, { headers: fx.teacher }, env);
    expect(res.headers.get('Content-Type')).toBe('image/jpeg');
    expect(res.headers.get('Content-Disposition')).toContain('attachment');
    expect(res.headers.get('Content-Security-Policy')).toContain('sandbox');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    const got = new Uint8Array(await res.arrayBuffer());
    expect(got).toEqual(cleanFile(JPEG)!.bytes);
    expect(got.length).toBe(file.size);
  });

  it('refuses other kinds of files, files that are too large, and too many', async () => {
    expect((await add(fx.mother, bytes('<html>'), 'fake.pdf')).status).toBe(422);
    const large = new Uint8Array(10 * 1024 * 1024 + 1);
    large.set(PDF);
    expect((await add(fx.mother, large)).status).toBe(413);
    expect((await app.request('/v1/files', { method: 'POST', body: PDF }, env)).status).toBe(401);
    expect(env.R2.objects.size).toBe(0);
    const ids = await Promise.all([1, 2, 3, 4, 5, 6].map(async () => (await added(fx.mother)).id));
    expect((await say(fx.mother, 'six', ids)).status).toBe(422);
    expect((await say(fx.mother, 'five', ids.slice(0, 5))).status).toBe(201);
    env.KV.store.set([...env.KV.store.keys()].find((k) => k.startsWith('file:count:'))!, '100');
    expect((await add(fx.mother)).status).toBe(429);
  });

  it('cleans the name, and gives it the ending of what the file really is', async () => {
    expect((await added(fx.mother, PDF, '../../a\u202e<b>.exe')).name).toBe('.. .. a b.pdf');
    expect((await added(fx.mother, JPEG, 'ഗൃഹപാഠം.png')).name).toBe('ഗൃഹപാഠം.jpg');
    expect((await added(fx.mother, PDF, '')).name).toBe('file.pdf');
  });

  it('a file is sent once, by the person who added it, and is closed until then', async () => {
    const file = await added(fx.mother);
    expect(await seenBy(file.id)).toEqual([false, false, false, false, false, false]);
    expect((await say(fx.father, 'not mine', [file.id])).status).toBe(422);
    expect((await say(fx.mother, 'mine', [file.id])).status).toBe(201);
    expect((await say(fx.mother, 'again', [file.id])).body.error.code).toBe('BAD_FILES');
    expect((await say(fx.mother, 'bad', 'text')).status).toBe(422);
    expect((await say(fx.mother, '', [])).status).toBe(422);
  });

  it('homework: the class sees the files; changing and removing it removes them', async () => {
    const path = `/v1/teacher/homework/${fx.assignmentId}`;
    const [one, two] = [await added(fx.teacher), await added(fx.teacher, JPEG, 'board.jpg')];
    const input = { title: 'Fractions', details: '', due_on: later(2).toISOString().slice(0, 10) };
    const { id } = await make(env, fx.teacher, path, { ...input, file_ids: [one.id, two.id] });
    expect(await seenBy(one.id)).toEqual([true, true, true, false, false, false]);
    expect((await call(env, fx.mother, 'GET', '/v1/linked-contact/homework')).body.data[0].files).toEqual([one, two]);

    // An older app sends no files and changes only the text.
    await call(env, fx.teacher, 'PUT', `${path}/${id}`, { ...input, title: 'New title' });
    expect(await status(fx.mother, one.id)).toBe(200);
    expect((await call(env, fx.teacher, 'PUT', `${path}/${id}`, { ...input, file_ids: [two.id] })).status).toBe(200);
    expect(await status(fx.mother, one.id)).toBe(404);
    expect(await status(fx.mother, two.id)).toBe(200);
    await call(env, fx.teacher, 'DELETE', `${path}/${id}`);
    expect(await status(fx.mother, two.id)).toBe(404);
    await nightly(later(0.01));
    expect(env.R2.objects.size).toBe(0);
    expect([...env.KV.store.keys()].filter((k) => /^file:(item|drop)/.test(k))).toEqual([]);
  });

  it('announcements: a class teacher’s for the class, the office’s for its audience', async () => {
    const own = await added(fx.teacher);
    await make(env, fx.teacher, '/v1/teacher/announcements', { title: 'Trip', body: 'Form', file_ids: [own.id] });
    expect(await seenBy(own.id)).toEqual([true, true, true, false, false, false]);

    const all = await added(fx.office);
    await make(env, fx.office, '/v1/admin/announcements', { title: 'Circular', body: 'Read', audience: 'school', file_ids: [all.id] });
    expect(await seenBy(all.id)).toEqual([true, true, false, true, false, true]);
    const staff = await added(fx.office);
    await make(env, fx.office, '/v1/admin/announcements', { title: 'Staff', body: 'Read', audience: 'all_teachers', file_ids: [staff.id] });
    expect(await seenBy(staff.id)).toEqual([false, false, true, false, true, true]);
    const inbox = await call(env, fx.mother, 'GET', '/v1/linked-contact/announcements');
    expect(inbox.body.data.map((r: { files: { id: string }[] }) => r.files[0]!.id).sort()).toEqual([own.id, all.id].sort());
  });

  it('an announcement that waits to be sent keeps its files closed, and cancelling removes them', async () => {
    const [one, two] = [await added(fx.office), await added(fx.office)];
    const at = `${later(3).toISOString().slice(0, 10)}T10:00`;
    const input = { title: 'Later', body: 'Read', publish_at: at };
    const { announcement } = await make(env, fx.office, '/v1/admin/announcements', { ...input, audience: 'school', file_ids: [one.id] });
    expect(await seenBy(one.id)).toEqual([false, false, false, false, false, true]);
    const path = `/v1/admin/announcements/${announcement.id}/schedule`;
    const changed = await call(env, fx.office, 'PUT', path, { ...input, file_ids: [two.id] });
    expect(changed.body.announcement.files).toEqual([two]);
    expect((await call(env, fx.office, 'DELETE', path)).status).toBe(200);
    await nightly(later(0.01));
    expect(env.R2.objects.size).toBe(0);
  });

  it('a file that was never sent is deleted after a day', async () => {
    await added(fx.mother);
    await nightly(later(0.5));
    expect(env.R2.objects.size).toBe(1);
    await nightly(later(1.1));
    expect(env.R2.objects.size).toBe(0);
  });

  it('files go with chat messages when their storage period ends, and a paused family cannot open them', async () => {
    const { file } = await chatFile();
    await nightly(later(100));
    expect(await status(fx.teacher, file.id)).toBe(200);
    expect((await call(env, fx.office, 'PUT', '/v1/admin/privacy/retention', { chat: 12 })).status).toBe(200);
    await nightly(later(400));
    expect(await status(fx.teacher, file.id)).toBe(404);
    expect(env.R2.objects.size).toBe(0);
  });

  it('a reported photo is kept with the report, for the school only', async () => {
    const { message, file } = await chatFile();
    const reported = await call(env, fx.teacher, 'POST', `/v1/chat/threads/${fx.threadId}/messages/${message}/report`, { reason: 'private', note: '' });
    expect(reported.status).toBe(201);
    const row = (await call(env, fx.office, 'GET', `/v1/admin/cases/${reported.body.id}`)).body;
    const copy = row.report.messages.find((m: { reported: boolean }) => m.reported).files[0];
    expect(copy.id).not.toBe(file.id);
    expect(await seenBy(copy.id)).toEqual([false, false, false, false, false, true]);
    // The office still cannot open the photo in the chat itself.
    expect(await status(fx.office, file.id)).toBe(404);
  });

  it('the principal opens a photo only while the chat is open to them', async () => {
    const { file } = await chatFile();
    const accounts = (await call(env, fx.office, 'GET', '/v1/admin/report-cards/settings')).body.accounts;
    const principal_user_id = accounts.find((a: { name: string }) => a.name === 'head').user_id;
    await call(env, fx.office, 'PUT', '/v1/admin/report-cards/settings', { school_name: 'S', address: 'A', principal_user_id });
    expect(await status(fx.principal, file.id)).toBe(404);
    await make(env, fx.principal, '/v1/admin/chat-access', { thread_id: fx.threadId, reason: 'A complaint about a photo', hidden: false });
    expect(await status(fx.principal, file.id)).toBe(200);
    expect(await status(fx.office, file.id)).toBe(404);
    vi.useFakeTimers({ now: Date.now() + 61 * 60_000, toFake: ['Date'] });
    expect(await status(fx.principal, file.id)).toBe(404);
    vi.useRealTimers();
  });

  it('erasing a child deletes the files of the chats and of notices to the family', async () => {
    const { file } = await chatFile();
    const notice = await added(fx.office);
    await make(env, fx.office, '/v1/admin/announcements', { title: 'A', body: 'B', audience: 'student', student_id: fx.studentId, file_ids: [notice.id] });
    expect(await status(fx.mother, notice.id)).toBe(200);
    const request = await make(env, fx.mother, '/v1/linked-contact/data-requests', { student_id: fx.studentId, type: 'erasure', details: '' });
    await make(env, fx.office, `/v1/admin/privacy/requests/${request.id}/erasure`, { reply: 'Agreed' });
    await nightly(later(ERASURE_WAIT_DAYS + 1));
    expect(env.R2.objects.size).toBe(0);
    expect(await status(fx.teacher, file.id)).toBe(404);
  });

  it('tells a teacher whose guardian has not allowed photos, for their own class', async () => {
    const get = (auth: Auth, query = '') => call(env, auth, 'GET', `/v1/teacher/photo-consent${query}`);
    expect((await get(fx.teacher)).body).toEqual({ students: 1, not_allowed: ['Anjali Menon'] });
    expect((await get(fx.teacher, `?assignment_id=${fx.assignmentId}`)).body.students).toBe(1);
    expect((await get(fx.otherTeacher)).status).toBe(403);
    expect((await get(fx.otherTeacher, `?assignment_id=${fx.assignmentId}`)).status).toBe(403);
    expect((await get(fx.mother)).status).toBe(403);
  });
});

/**
 * F45 — sends an urgent message to every family and teacher. KV allows about 1,000 operations in one
 * run, which is about 60 families, so it goes in parts: the office's page asks for the next part
 * until all are done, and the job that runs every minute goes on if that page was closed.
 */
import type { Env } from '../../env';
import { withKeyLock } from '../../lib/key-lock';
import { logJson } from '../../middleware/logger';
import { listActiveEnrolments } from '../bus/bus-store';
import { schoolNow } from '../fees/fees-store';
import type { PushLanguage } from '../push/device-store';
import { guardianUserIds, livePhones } from '../push/notify';
import { pushSender, type PushMessage } from '../push/sender';
import { allStudentIds, getStudent, listTeachers, type StudentRecord } from '../roster/roster-store';
import {
  addForFamily,
  isShown,
  KEEP_S,
  latest,
  listEmergencies,
  versionOf,
  type EmergencyAudience,
  type EmergencyMessage,
} from './emergency-store';

type SendJob = {
  version: number;
  student_ids: string[];
  /** How many of `student_ids` are done. */
  next: number;
  teachers_done: boolean;
  /** Accounts told already, so that parents of two children get one alert. */
  told: string[];
  phones: number;
  touched_at: string;
};

const CHUNK = 20;
const OPS_PER_RUN = 700;
/** Reading a child who is not meant, and telling a family. */
const OPS_CHILD = 1;
const OPS_FAMILY = 14;
/** After this long without progress the office's page is taken to be closed. */
const STALLED_MS = 90_000;

const TITLE: Record<EmergencyMessage['updates'][number]['state'], Record<PushLanguage, string>> = {
  active: { en: 'URGENT: message from the school', ml: 'അടിയന്തരം: സ്കൂളിൽ നിന്നുള്ള സന്ദേശം' },
  clear: { en: 'All clear: message from the school', ml: 'പ്രശ്നം കഴിഞ്ഞു: സ്കൂളിൽ നിന്നുള്ള സന്ദേശം' },
};
const BODY_MAX = 170;

const jobKey = (id: string) => `emergency:job:${id}`;

export const isMeant = (audience: EmergencyAudience, student: StudentRecord) =>
  student.status === 'active' && (audience.type !== 'classes' || audience.class_ids.includes(student.class_id));

async function readJob(kv: KVNamespace, id: string): Promise<SendJob | null> {
  const raw = await kv.get(jobKey(id), { type: 'text' });
  return raw ? (JSON.parse(raw) as SendJob) : null;
}

const saveJob = (kv: KVNamespace, id: string, job: SendJob) =>
  kv.put(jobKey(id), JSON.stringify({ ...job, touched_at: schoolNow().toISOString() }), { expirationTtl: KEEP_S });

/** The children who may be meant. Whether they are in one of the classes is checked when they are read. */
export async function candidateIds(kv: KVNamespace, audience: EmergencyAudience): Promise<string[]> {
  if (audience.type !== 'bus_route') return allStudentIds(kv);
  return (await listActiveEnrolments(kv)).filter((e) => e.route_id === audience.route_id).map((e) => e.student_id);
}

/** Starts from the beginning: after an update everyone is told again. */
export async function startSending(kv: KVNamespace, message: EmergencyMessage): Promise<void> {
  const job: SendJob = {
    version: versionOf(message),
    // An update goes to the same families, also when a child has changed buses since.
    student_ids: (await readJob(kv, message.id))?.student_ids ?? (await candidateIds(kv, message.audience)),
    next: 0,
    teachers_done: false,
    told: [],
    phones: 0,
    touched_at: '',
  };
  await withKeyLock(jobKey(message.id), () => saveJob(kv, message.id, job));
}

const progressOf = (job: SendJob) => ({
  done: job.next >= job.student_ids.length && job.teachers_done,
  checked: job.next,
  total: job.student_ids.length,
  /** Phones that got an alert. */
  phones: job.phones,
});

export type SendProgress = ReturnType<typeof progressOf>;

export async function sendProgress(kv: KVNamespace, id: string): Promise<(SendProgress & { student_ids: string[]; touched_at: string }) | null> {
  const job = await readJob(kv, id);
  return job && { ...progressOf(job), student_ids: job.student_ids, touched_at: job.touched_at };
}

/** Sends the next part. */
export function sendNext(env: Env, message: EmergencyMessage): Promise<SendProgress | null> {
  const kv = env.KV;
  return withKeyLock(jobKey(message.id), async () => {
    const job = await readJob(kv, message.id);
    // Without this a run that started before an update would mark the new one as sent.
    if (!job || job.version !== versionOf(message)) return null;
    if (progressOf(job).done) return progressOf(job);

    const sender = pushSender(env);
    const { state, text } = latest(message);
    const told = new Set(job.told);
    const alertsFor = async (userId: string): Promise<PushMessage[]> => {
      if (!sender || told.has(userId)) return [];
      told.add(userId);
      return (await livePhones(kv, userId)).map(({ token, language }) => ({
        to: token,
        title: TITLE[state][language],
        body: shorten(text[language] || text.en || text.ml),
        data: { screen: 'emergency' },
        urgent: true,
      }));
    };
    const send = async (messages: PushMessage[]) => {
      if (sender && messages.length > 0) await sender.send(messages);
      job.phones += messages.length;
      job.told = [...told];
      await saveJob(kv, message.id, job);
    };

    let ops = OPS_PER_RUN;
    // Teachers first: they are asked by the children and the parents.
    if (!job.teachers_done) {
      const teachers = (await listTeachers(kv)).filter((t) => t.status === 'active');
      const messages = (await Promise.all(teachers.map((t) => alertsFor(t.user_id)))).flat();
      job.teachers_done = true;
      ops -= teachers.length * 4;
      await send(messages);
    }
    while (job.next < job.student_ids.length && ops > 0) {
      const ids = job.student_ids.slice(job.next, job.next + CHUNK);
      const students = await Promise.all(ids.map((id) => getStudent(kv, id)));
      const meant = students.filter((s): s is StudentRecord => s !== null && isMeant(message.audience, s));
      const families = new Map<string, string[]>();
      const guardians = await Promise.all(meant.map(async (s) => ({ id: s.id, users: await guardianUserIds(kv, s.id) })));
      for (const { id, users } of guardians) for (const u of users) families.set(u, [...(families.get(u) ?? []), id]);
      const messages = await Promise.all(
        [...families].map(async ([userId, studentIds]) => {
          await addForFamily(kv, userId, message.id, studentIds);
          return alertsFor(userId);
        }),
      );
      job.next += ids.length;
      ops -= ids.length * OPS_CHILD + families.size * OPS_FAMILY;
      await send(messages.flat());
    }
    logJson('INFO', 'emergency sending', { id: message.id, ...progressOf(job) });
    return progressOf(job);
  });
}

function shorten(text: string): string {
  return text.length <= BODY_MAX ? text : `${text.slice(0, BODY_MAX - 1).trimEnd()}…`;
}

/** Every minute: goes on with a message whose sending has stopped. True when there was one. */
export async function continueEmergencies(env: Env): Promise<boolean> {
  for (const message of (await listEmergencies(env.KV)).filter(isShown)) {
    const job = await readJob(env.KV, message.id);
    if (!job || progressOf(job).done || Date.parse(job.touched_at) + STALLED_MS > schoolNow().getTime()) continue;
    await sendNext(env, message);
    return true;
  }
  return false;
}

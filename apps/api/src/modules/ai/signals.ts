import { listLinkedContactAttendance, presentShare } from '../attendance/attendance-store';
import { listDefinedExams } from '../marks/defined-exam-store';
import { getMarksEntryForScope, type MarksEntryRecord } from '../marks/marks-entry-keys';
import {
  getLinkedContact,
  getStudent,
  getSubject,
  getTeacher,
  linksForStudent,
  listStudentsInDivision,
  listTeachingAssignments,
} from '../roster/roster-store';
import { correctionsFor } from './teacher-store';
import type { AiLanguage, AiPayload, AiTopic, Band } from './provider';
import { hasIdentifier, isLatinOnly, scrubText, type Identifiers } from './redaction';

const ATTENDANCE_DAYS = 60;
const FEEDBACK_MAX = 500;

export function markBand(score: number): Band {
  if (score >= 80) return 'high';
  if (score >= 60) return 'good';
  if (score >= 40) return 'fair';
  return 'low';
}

function presentBand(present: number, marked: number): Band {
  const pct = (present / marked) * 100;
  if (pct >= 95) return 'high';
  if (pct >= 85) return 'good';
  if (pct >= 75) return 'fair';
  return 'low';
}

/** Newest published entry across ad-hoc marks and every named exam (F9 + F20). */
async function latestPublished(
  kv: KVNamespace,
  assignmentId: string,
  studentId: string,
  examIds: string[],
): Promise<MarksEntryRecord | null> {
  const entries = await Promise.all(
    [undefined, null, ...examIds].map((scope) => getMarksEntryForScope(kv, assignmentId, studentId, scope)),
  );
  return entries.reduce<MarksEntryRecord | null>((latest, entry) => {
    if (entry?.status !== 'published' || !entry.published_at) return latest;
    return !latest || entry.published_at > latest.published_at! ? entry : latest;
  }, null);
}

export type SignalsResult =
  | {
      ok: true;
      payload: AiPayload;
      /** F61: subjects worth talking to the teacher about, and what teachers wrote themselves. */
      concerns: Array<{ subject_id: string; subject_name: string }>;
      notes: Array<{ subject_name: string; note: string }>;
    }
  | { ok: false; code: 'NOT_FOUND' | 'AI_NO_DATA' | 'AI_SCRUB_FAILED' };

/** The only place a provider payload is built. Bands and scrubbed text; never ids or names. */
export async function buildPayload(
  kv: KVNamespace,
  userId: string,
  studentId: string,
  topic: AiTopic,
  language: AiLanguage,
): Promise<SignalsResult> {
  const student = await getStudent(kv, studentId);
  if (!student) return { ok: false, code: 'NOT_FOUND' };

  const today = new Date().toISOString().slice(0, 10);
  const [allAssignments, exams, classmates, links, attendance] = await Promise.all([
    listTeachingAssignments(kv),
    listDefinedExams(kv),
    listStudentsInDivision(kv, student.division_id),
    linksForStudent(kv, studentId),
    listLinkedContactAttendance(kv, userId, studentId, { limit: ATTENDANCE_DAYS }),
  ]);
  const assignments = allAssignments.filter(
    (a) =>
      a.class_id === student.class_id &&
      a.division_id === student.division_id &&
      (a.ends_on == null || a.ends_on >= today),
  );
  const [contacts, teachers] = await Promise.all([
    Promise.all(links.map((l) => getLinkedContact(kv, l.linked_contact_id))),
    Promise.all(assignments.map((a) => getTeacher(kv, a.teacher_id))),
  ]);
  const ids: Identifiers = {
    studentName: student.name,
    admissionNo: student.admission_no,
    otherNames: [
      ...classmates.filter((s) => s.id !== studentId).map((s) => s.name),
      ...contacts.map((c) => c?.display_name ?? ''),
      ...teachers.map((teacher) => teacher?.display_name ?? ''),
    ],
  };

  const examIds = exams.map((e) => e.id);
  const subjects: AiPayload['subjects'] = [];
  const concerns: Array<{ subject_id: string; subject_name: string }> = [];
  const notes: Array<{ subject_name: string; note: string }> = [];
  const corrections = await correctionsFor(kv, studentId);
  // A subject can have two teachers; only its newest mark counts, so a reply cannot call it both good and weak.
  const newest = new Map<string, { assignment: (typeof assignments)[number]; entry: MarksEntryRecord }>();
  for (const a of assignments) {
    const correction = corrections[a.id];
    if (correction) {
      const name = (await getSubject(kv, a.subject_id))?.name ?? '';
      // A teacher's own note is shown to the family as written; it never goes to the AI step.
      if (correction.note) notes.push({ subject_name: name, note: correction.note });
      if (correction.hidden) continue;
    }
    const entry = await latestPublished(kv, a.id, studentId, examIds);
    if (!entry || (entry.score == null && !entry.feedback)) continue;
    const known = newest.get(a.subject_id);
    if (!known || entry.published_at! > known.entry.published_at!) newest.set(a.subject_id, { assignment: a, entry });
  }
  for (const { assignment, entry } of newest.values()) {
    const subject = await getSubject(kv, assignment.subject_id);
    // Feedback in another script than the name cannot be checked, so it stays here.
    const checkable = entry.feedback && isLatinOnly(entry.feedback) && isLatinOnly(student.name);
    if (entry.score != null && ['fair', 'low'].includes(markBand(entry.score))) {
      concerns.push({ subject_id: assignment.subject_id, subject_name: subject?.name ?? '' });
    }
    subjects.push({
      subject: scrubText(subject?.name ?? 'Subject', ids),
      band: entry.score == null ? null : markBand(entry.score),
      // Scrub the whole text first: cutting it first could leave half a name behind.
      feedback: checkable ? scrubText(entry.feedback!, ids).slice(0, FEEDBACK_MAX) : null,
    });
  }

  const marked = attendance.ok ? attendance.items.filter((i) => i.status !== 'unmarked') : [];
  const count = (status: string) => marked.filter((i) => i.status === status).length;
  if (subjects.length === 0 && marked.length === 0 && notes.length === 0) return { ok: false, code: 'AI_NO_DATA' };

  // AC 7: fail closed if any free text still looks identifying.
  const freeText = subjects.flatMap((s) => [s.subject, s.feedback ?? '']);
  if (freeText.some((text) => hasIdentifier(text, ids))) return { ok: false, code: 'AI_SCRUB_FAILED' };

  return {
    ok: true,
    concerns,
    notes,
    payload: {
      topic,
      language,
      attendance: marked.length
        ? {
            days_marked: marked.length,
            present: presentBand(marked.reduce((sum, i) => sum + presentShare(i.status, i.half_leave), 0), marked.length),
            absent_days: count('absent'),
            leave_days: count('leave'),
          }
        : null,
      subjects,
    },
  };
}

import { claimFiles, dropFiles, takeFiles, type FileRef } from '../files/file-store';
import { collectExpired, dropFromIndex, type ErasedPart, type OpBudget } from '../retention/expire';
import {
  findClassTeacherForDivision,
  findTeacherByUserId,
  getStudent,
  getSubject,
  getTeacher,
  linkedContactStudentView,
  listStudentsInDivision,
  listTeachingAssignments,
  type StudentRecord,
  type TeachingAssignmentRecord,
} from '../roster/roster-store';

export type ChatThreadRecord = {
  id: string;
  student_id: string;
  subject_id: string;
  created_at: string;
  last_message_at: string | null;
  /** Teachers who held TeachingAssignment while using this thread — AC5 read after end/delete. */
  teacher_participant_ids?: string[];
};

export type ChatSenderRole = 'SubjectTeacher' | 'LinkedContact';

export type ChatMessageRecord = {
  id: string;
  thread_id: string;
  sender_user_id: string;
  sender_role: ChatSenderRole;
  body: string;
  created_at: string;
  /** F47 */
  files?: FileRef[];
};

// ponytail: KV chat store — ceiling until D1 + Drizzle per F7 DATABASE.md
const P = {
  thread: 'chat:thread:',
  byPair: 'chat:thread_pair:',
  list: 'chat:list:threads',
  msg: 'chat:msg:',
  threadMsgs: 'chat:thread_msgs:',
};

const BODY_MAX = 4000;

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function putJson(kv: KVNamespace, key: string, value: unknown): Promise<void> {
  await kv.put(key, JSON.stringify(value));
}

function pairKey(studentId: string, subjectId: string) {
  return `${P.byPair}${studentId}:${subjectId}`;
}

function isActiveAssignment(row: TeachingAssignmentRecord, onDate = new Date().toISOString().slice(0, 10)) {
  if (row.ends_on != null && row.ends_on < onDate) return false;
  return true;
}

/** Active TeachingAssignment covering student's class/division × subject. */
export async function findActiveAssignmentForStudentSubject(
  kv: KVNamespace,
  student: StudentRecord,
  subjectId: string,
): Promise<TeachingAssignmentRecord | null> {
  const rows = await listTeachingAssignments(kv);
  return (
    rows.find(
      (a) =>
        isActiveAssignment(a) &&
        a.subject_id === subjectId &&
        a.class_id === student.class_id &&
        a.division_id === student.division_id,
    ) ?? null
  );
}

function matchesTeacherStudentSubject(
  a: TeachingAssignmentRecord,
  teacherId: string,
  student: StudentRecord,
  subjectId: string,
) {
  return (
    a.teacher_id === teacherId &&
    a.subject_id === subjectId &&
    a.class_id === student.class_id &&
    a.division_id === student.division_id
  );
}

export async function findTeacherAssignmentForStudentSubject(
  kv: KVNamespace,
  teacherId: string,
  student: StudentRecord,
  subjectId: string,
): Promise<TeachingAssignmentRecord | null> {
  const rows = await listTeachingAssignments(kv);
  return (
    rows.find(
      (a) => isActiveAssignment(a) && matchesTeacherStudentSubject(a, teacherId, student, subjectId),
    ) ?? null
  );
}

/** Any TeachingAssignment for teacher×student×subject, including ended (ends_on past). */
export async function findTeacherAssignmentIncludingEnded(
  kv: KVNamespace,
  teacherId: string,
  student: StudentRecord,
  subjectId: string,
): Promise<TeachingAssignmentRecord | null> {
  const rows = await listTeachingAssignments(kv);
  return rows.find((a) => matchesTeacherStudentSubject(a, teacherId, student, subjectId)) ?? null;
}

async function rememberTeacherParticipant(
  kv: KVNamespace,
  thread: ChatThreadRecord,
  teacherId: string,
): Promise<ChatThreadRecord> {
  const ids = thread.teacher_participant_ids ?? [];
  if (ids.includes(teacherId)) return thread;
  const next: ChatThreadRecord = {
    ...thread,
    teacher_participant_ids: [...ids, teacherId],
  };
  await putJson(kv, `${P.thread}${thread.id}`, next);
  return next;
}

export async function getChatThread(
  kv: KVNamespace,
  threadId: string,
): Promise<ChatThreadRecord | null> {
  return getJson<ChatThreadRecord>(kv, `${P.thread}${threadId}`);
}

export async function getChatThreadByPair(
  kv: KVNamespace,
  studentId: string,
  subjectId: string,
): Promise<ChatThreadRecord | null> {
  const id = await kv.get(pairKey(studentId, subjectId));
  if (!id) return null;
  return getChatThread(kv, id);
}

export type EnsureThreadResult =
  | {
      ok: true;
      created: boolean;
      thread: ChatThreadRecord;
      can_write: boolean;
      subject_name: string;
      student_display_name: string;
    }
  | { ok: false; code: 'NOT_FOUND' | 'FORBIDDEN' | 'NO_ASSIGNMENT' | 'WRONG_MODE' };

export async function ensureChatThread(
  kv: KVNamespace,
  input: {
    userId: string;
    activeMode: 'Teacher' | 'LinkedContact' | 'Admin' | null;
    activeStudentId: string | null | undefined;
    studentId: string;
    subjectId: string;
  },
): Promise<EnsureThreadResult> {
  if (input.activeMode !== 'Teacher' && input.activeMode !== 'LinkedContact') {
    return { ok: false, code: 'WRONG_MODE' };
  }

  const student = await getStudent(kv, input.studentId);
  if (!student || student.status !== 'active') return { ok: false, code: 'NOT_FOUND' };
  const subject = await getSubject(kv, input.subjectId);
  if (!subject) return { ok: false, code: 'NOT_FOUND' };

  const anyAssignment = await findActiveAssignmentForStudentSubject(kv, student, input.subjectId);
  if (!anyAssignment) return { ok: false, code: 'NO_ASSIGNMENT' };

  let canWrite = false;
  let teacherIdToRemember: string | null = null;

  if (input.activeMode === 'Teacher') {
    const teacher = await findTeacherByUserId(kv, input.userId);
    if (!teacher) return { ok: false, code: 'FORBIDDEN' };
    const mine = await findTeacherAssignmentForStudentSubject(
      kv,
      teacher.id,
      student,
      input.subjectId,
    );
    if (!mine) return { ok: false, code: 'FORBIDDEN' };
    canWrite = true;
    teacherIdToRemember = teacher.id;
  } else {
    if (input.activeStudentId && input.activeStudentId !== input.studentId) {
      return { ok: false, code: 'FORBIDDEN' };
    }
    const view = await linkedContactStudentView(kv, input.userId, input.studentId);
    if (!view.ok) {
      return { ok: false, code: view.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'FORBIDDEN' };
    }
    canWrite = true;
  }

  const existing = await getChatThreadByPair(kv, input.studentId, input.subjectId);
  if (existing) {
    const thread = teacherIdToRemember
      ? await rememberTeacherParticipant(kv, existing, teacherIdToRemember)
      : existing;
    return {
      ok: true,
      created: false,
      thread,
      can_write: canWrite,
      subject_name: subject.name,
      student_display_name: student.name,
    };
  }

  const thread: ChatThreadRecord = {
    id: `cth_${crypto.randomUUID().slice(0, 8)}`,
    student_id: input.studentId,
    subject_id: input.subjectId,
    created_at: new Date().toISOString(),
    last_message_at: null,
    ...(teacherIdToRemember ? { teacher_participant_ids: [teacherIdToRemember] } : {}),
  };
  await putJson(kv, `${P.thread}${thread.id}`, thread);
  await kv.put(pairKey(input.studentId, input.subjectId), thread.id);
  const ids = (await getJson<string[]>(kv, P.list)) ?? [];
  if (!ids.includes(thread.id)) {
    ids.push(thread.id);
    await putJson(kv, P.list, ids);
  }

  return {
    ok: true,
    created: true,
    thread,
    can_write: canWrite,
    subject_name: subject.name,
    student_display_name: student.name,
  };
}

export function toChatThreadResponse(
  thread: ChatThreadRecord,
  extras: { can_write: boolean; subject_name?: string; student_display_name?: string },
) {
  return {
    id: thread.id,
    student_id: thread.student_id,
    subject_id: thread.subject_id,
    subject_name: extras.subject_name,
    student_display_name: extras.student_display_name,
    can_write: extras.can_write,
    last_message_at: thread.last_message_at,
    created_at: thread.created_at,
  };
}

export type AuthorizeWriteResult =
  | { ok: true; sender_role: ChatSenderRole }
  | { ok: false; code: 'NOT_FOUND' | 'FORBIDDEN' | 'WRONG_MODE' };

/** Write gate for send — TeachingAssignment (teacher) or active unfrozen StudentLink. */
export async function authorizeThreadWrite(
  kv: KVNamespace,
  input: {
    userId: string;
    activeMode: 'Teacher' | 'LinkedContact' | 'Admin' | null;
    thread: ChatThreadRecord;
  },
): Promise<AuthorizeWriteResult> {
  if (input.activeMode !== 'Teacher' && input.activeMode !== 'LinkedContact') {
    return { ok: false, code: 'WRONG_MODE' };
  }

  const student = await getStudent(kv, input.thread.student_id);
  if (!student) return { ok: false, code: 'NOT_FOUND' };

  if (input.activeMode === 'Teacher') {
    const teacher = await findTeacherByUserId(kv, input.userId);
    if (!teacher) return { ok: false, code: 'FORBIDDEN' };
    const mine = await findTeacherAssignmentForStudentSubject(
      kv,
      teacher.id,
      student,
      input.thread.subject_id,
    );
    if (!mine) return { ok: false, code: 'FORBIDDEN' };
    await rememberTeacherParticipant(kv, input.thread, teacher.id);
    return { ok: true, sender_role: 'SubjectTeacher' };
  }

  const view = await linkedContactStudentView(kv, input.userId, input.thread.student_id);
  if (!view.ok) {
    return { ok: false, code: view.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'FORBIDDEN' };
  }
  return { ok: true, sender_role: 'LinkedContact' };
}

export type SendMessageResult =
  | { ok: true; message: ChatMessageRecord; thread: ChatThreadRecord }
  | { ok: false; code: 'NOT_FOUND' | 'FORBIDDEN' | 'WRONG_MODE' | 'UNPROCESSABLE' | 'BAD_FILES' };

export async function sendChatMessage(
  kv: KVNamespace,
  input: {
    userId: string;
    activeMode: 'Teacher' | 'LinkedContact' | 'Admin' | null;
    threadId: string;
    body: string;
    file_ids?: unknown;
  },
): Promise<SendMessageResult> {
  const thread = await getChatThread(kv, input.threadId);
  if (!thread) return { ok: false, code: 'NOT_FOUND' };

  const authz = await authorizeThreadWrite(kv, {
    userId: input.userId,
    activeMode: input.activeMode,
    thread,
  });
  if (!authz.ok) return { ok: false, code: authz.code };

  const body = input.body.trim();
  if (body.length > BODY_MAX) return { ok: false, code: 'UNPROCESSABLE' };
  const files = await takeFiles(kv, input.userId, input.file_ids);
  if (!files) return { ok: false, code: 'BAD_FILES' };
  // A photo can go without words.
  if (!body && files.length === 0) return { ok: false, code: 'UNPROCESSABLE' };

  // AC9: re-check write gate immediately before persist — mid-freeze fail-closed, no partial deliver
  const gate = await authorizeThreadWrite(kv, {
    userId: input.userId,
    activeMode: input.activeMode,
    thread,
  });
  if (!gate.ok) return { ok: false, code: gate.code };

  const now = new Date().toISOString();
  const message: ChatMessageRecord = {
    id: `cmsg_${crypto.randomUUID().slice(0, 8)}`,
    thread_id: thread.id,
    sender_user_id: input.userId,
    sender_role: gate.sender_role,
    body,
    created_at: now,
    ...(files.length > 0 ? { files } : {}),
  };

  await putJson(kv, `${P.msg}${message.id}`, message);
  const ids = (await getJson<string[]>(kv, `${P.threadMsgs}${thread.id}`)) ?? [];
  ids.push(message.id);
  await putJson(kv, `${P.threadMsgs}${thread.id}`, ids);

  await claimFiles(kv, files, { kind: 'chat', thread_id: thread.id, message_id: message.id });

  thread.last_message_at = now;
  await putJson(kv, `${P.thread}${thread.id}`, thread);

  return { ok: true, message, thread };
}

export function toChatMessageResponse(message: ChatMessageRecord) {
  return {
    id: message.id,
    thread_id: message.thread_id,
    sender_user_id: message.sender_user_id,
    sender_role: message.sender_role,
    body: message.body,
    files: message.files ?? [],
    created_at: message.created_at,
  };
}

export type AuthorizeReadResult =
  | { ok: true; can_write: boolean }
  | { ok: false; code: 'NOT_FOUND' | 'FORBIDDEN' | 'WRONG_MODE' };

/** Read gate — active TeachingAssignment (write) or prior/ended assignee (read-only); or active unfrozen StudentLink. */
export async function authorizeThreadRead(
  kv: KVNamespace,
  input: {
    userId: string;
    activeMode: 'Teacher' | 'LinkedContact' | 'Admin' | null;
    thread: ChatThreadRecord;
  },
): Promise<AuthorizeReadResult> {
  if (input.activeMode !== 'Teacher' && input.activeMode !== 'LinkedContact') {
    return { ok: false, code: 'WRONG_MODE' };
  }

  const student = await getStudent(kv, input.thread.student_id);
  if (!student) return { ok: false, code: 'NOT_FOUND' };

  if (input.activeMode === 'Teacher') {
    const teacher = await findTeacherByUserId(kv, input.userId);
    if (!teacher) return { ok: false, code: 'FORBIDDEN' };

    const active = await findTeacherAssignmentForStudentSubject(
      kv,
      teacher.id,
      student,
      input.thread.subject_id,
    );
    if (active) return { ok: true, can_write: true };

    // AC5: ended assignment still stored (ends_on) → history readable, no write
    const ended = await findTeacherAssignmentIncludingEnded(
      kv,
      teacher.id,
      student,
      input.thread.subject_id,
    );
    if (ended) return { ok: true, can_write: false };

    // AC5: hard-deleted assignment — prior teacher remembered on thread
    if ((input.thread.teacher_participant_ids ?? []).includes(teacher.id)) {
      return { ok: true, can_write: false };
    }

    return { ok: false, code: 'FORBIDDEN' };
  }

  const view = await linkedContactStudentView(kv, input.userId, input.thread.student_id);
  if (!view.ok) {
    return { ok: false, code: view.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'FORBIDDEN' };
  }
  return { ok: true, can_write: true };
}

export type GetThreadResult =
  | {
      ok: true;
      thread: ChatThreadRecord;
      can_write: boolean;
      subject_name: string;
      student_display_name: string;
    }
  | { ok: false; code: 'NOT_FOUND' | 'FORBIDDEN' | 'WRONG_MODE' };

export async function getAuthorizedChatThread(
  kv: KVNamespace,
  input: {
    userId: string;
    activeMode: 'Teacher' | 'LinkedContact' | 'Admin' | null;
    threadId: string;
  },
): Promise<GetThreadResult> {
  const thread = await getChatThread(kv, input.threadId);
  if (!thread) return { ok: false, code: 'NOT_FOUND' };

  const authz = await authorizeThreadRead(kv, {
    userId: input.userId,
    activeMode: input.activeMode,
    thread,
  });
  if (!authz.ok) return { ok: false, code: authz.code };

  const student = await getStudent(kv, thread.student_id);
  const subject = await getSubject(kv, thread.subject_id);
  return {
    ok: true,
    thread,
    can_write: authz.can_write,
    subject_name: subject?.name ?? '',
    student_display_name: student?.name ?? '',
  };
}

export type ListMessagesResult =
  | { ok: true; messages: ChatMessageRecord[] }
  | { ok: false; code: 'NOT_FOUND' | 'FORBIDDEN' | 'WRONG_MODE' };

export async function listChatMessages(
  kv: KVNamespace,
  input: {
    userId: string;
    activeMode: 'Teacher' | 'LinkedContact' | 'Admin' | null;
    threadId: string;
  },
): Promise<ListMessagesResult> {
  const thread = await getChatThread(kv, input.threadId);
  if (!thread) return { ok: false, code: 'NOT_FOUND' };

  const authz = await authorizeThreadRead(kv, {
    userId: input.userId,
    activeMode: input.activeMode,
    thread,
  });
  if (!authz.ok) return { ok: false, code: authz.code };

  const ids = (await getJson<string[]>(kv, `${P.threadMsgs}${thread.id}`)) ?? [];
  const rows = await Promise.all(ids.map((id) => getJson<ChatMessageRecord>(kv, `${P.msg}${id}`)));
  const messages = rows.flatMap((msg) => (msg ? [msg] : []));
  return { ok: true, messages };
}

export const getChatMessage = (kv: KVNamespace, id: string) => getJson<ChatMessageRecord>(kv, `${P.msg}${id}`);

/**
 * F46 — messages in the order they were sent: the last `count`, or with `aroundId` that message and
 * `count` on each side. Checks no access; the caller must.
 */
export async function threadMessages(
  kv: KVNamespace,
  threadId: string,
  aroundId: string | null,
  count: number,
): Promise<ChatMessageRecord[]> {
  const ids = (await getJson<string[]>(kv, `${P.threadMsgs}${threadId}`)) ?? [];
  const at = aroundId === null ? -1 : ids.indexOf(aroundId);
  if (aroundId !== null && at < 0) return [];
  const wanted = aroundId === null ? ids.slice(-count) : ids.slice(Math.max(0, at - count), at + count + 1);
  const rows = await Promise.all(wanted.map((id) => getJson<ChatMessageRecord>(kv, `${P.msg}${id}`)));
  return rows.filter((row): row is ChatMessageRecord => row != null);
}

export type ListThreadsResult =
  | {
      ok: true;
      threads: Array<{
        thread: ChatThreadRecord;
        can_write: boolean;
        subject_name: string;
        student_display_name: string;
      }>;
    }
  | { ok: false; code: 'FORBIDDEN' | 'WRONG_MODE' };

/** AC7: Student×Subject threads — all LinkedContacts of the active child see the same ids. */
export async function listChatThreads(
  kv: KVNamespace,
  input: {
    userId: string;
    activeMode: 'Teacher' | 'LinkedContact' | 'Admin' | null;
    activeStudentId: string | null | undefined;
  },
): Promise<ListThreadsResult> {
  if (input.activeMode !== 'Teacher' && input.activeMode !== 'LinkedContact') {
    return { ok: false, code: 'WRONG_MODE' };
  }

  // LinkedContact: fail closed when frozen for active child (equal visibility only when active)
  if (input.activeMode === 'LinkedContact') {
    if (!input.activeStudentId) {
      return { ok: true, threads: [] };
    }
    const view = await linkedContactStudentView(kv, input.userId, input.activeStudentId);
    if (!view.ok) {
      return { ok: false, code: 'FORBIDDEN' };
    }
  }

  const ids = (await getJson<string[]>(kv, P.list)) ?? [];
  const out: Array<{
    thread: ChatThreadRecord;
    can_write: boolean;
    subject_name: string;
    student_display_name: string;
  }> = [];

  // Threads, then their children and subjects, asked for together so they go out as bulk reads.
  const threads = await Promise.all(ids.map((id) => getChatThread(kv, id)));
  await Promise.all(
    threads.flatMap((t) =>
      t && (input.activeMode === 'Teacher' || t.student_id === input.activeStudentId)
        ? [getStudent(kv, t.student_id), getSubject(kv, t.subject_id)]
        : [],
    ),
  );

  for (const id of ids) {
    const thread = await getChatThread(kv, id);
    if (!thread) continue;

    if (input.activeMode === 'LinkedContact' && thread.student_id !== input.activeStudentId) {
      continue;
    }

    const authz = await authorizeThreadRead(kv, {
      userId: input.userId,
      activeMode: input.activeMode,
      thread,
    });
    if (!authz.ok) continue;

    const student = await getStudent(kv, thread.student_id);
    const subject = await getSubject(kv, thread.subject_id);
    out.push({
      thread,
      can_write: authz.can_write,
      subject_name: subject?.name ?? '',
      student_display_name: student?.name ?? '',
    });
  }

  return { ok: true, threads: out };
}

export type ChatTargetRow = {
  student_id: string;
  subject_id: string;
  subject_name: string;
  teacher_id: string;
  teacher_name: string;
  thread_id: string | null;
};

export type ListChatTargetsResult =
  | {
      ok: true;
      /** One chat target: class teacher + the subject she teaches in this class. */
      class_teacher: ChatTargetRow | null;
      /** Other subject teachers — excludes the class teacher row above. */
      subject_teachers: ChatTargetRow[];
    }
  | { ok: false; code: 'FORBIDDEN' | 'WRONG_MODE' | 'NOT_FOUND' };

/** Active TeachingAssignments for linked contact's active child — parent chat initiation (F7 AC4). */
export async function listLinkedContactChatTargets(
  kv: KVNamespace,
  input: {
    userId: string;
    activeMode: 'Teacher' | 'LinkedContact' | 'Admin' | null;
    activeStudentId: string | null | undefined;
  },
): Promise<ListChatTargetsResult> {
  if (input.activeMode !== 'LinkedContact') {
    return { ok: false, code: 'WRONG_MODE' };
  }
  if (!input.activeStudentId) {
    return { ok: true, class_teacher: null, subject_teachers: [] };
  }

  const view = await linkedContactStudentView(kv, input.userId, input.activeStudentId);
  if (!view.ok) {
    return { ok: false, code: view.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'FORBIDDEN' };
  }

  const student = await getStudent(kv, input.activeStudentId);
  if (!student) return { ok: false, code: 'NOT_FOUND' };

  const classTeacherRow = await findClassTeacherForDivision(
    kv,
    student.class_id,
    student.division_id,
  );

  const assignments = await listTeachingAssignments(kv);
  const activeForClass = assignments.filter(
    (a) =>
      isActiveAssignment(a) &&
      a.class_id === student.class_id &&
      a.division_id === student.division_id,
  );

  const rows: ChatTargetRow[] = [];
  await Promise.all(
    activeForClass.flatMap((a) => [
      getSubject(kv, a.subject_id),
      getTeacher(kv, a.teacher_id),
      getChatThreadByPair(kv, student.id, a.subject_id),
    ]),
  );
  for (const assignment of activeForClass) {
    const subject = await getSubject(kv, assignment.subject_id);
    const teacher = await getTeacher(kv, assignment.teacher_id);
    if (!subject || !teacher) continue;

    const existing = await getChatThreadByPair(kv, student.id, assignment.subject_id);
    rows.push({
      student_id: student.id,
      subject_id: assignment.subject_id,
      subject_name: subject.name,
      teacher_id: teacher.id,
      teacher_name: teacher.display_name,
      thread_id: existing?.id ?? null,
    });
  }

  rows.sort((a, b) => a.subject_name.localeCompare(b.subject_name));

  let classTeacher: ChatTargetRow | null = null;
  const subjectTeachers: ChatTargetRow[] = [];

  if (classTeacherRow) {
    const ctRows = rows.filter((r) => r.teacher_id === classTeacherRow.teacher_id);
    if (ctRows.length > 0) {
      classTeacher = ctRows[0]!;
      const primarySubjectId = classTeacher.subject_id;
      for (const row of rows) {
        if (row.subject_id === primarySubjectId && row.teacher_id === classTeacherRow.teacher_id) {
          continue;
        }
        subjectTeachers.push(row);
      }
    } else {
      const teacher = await getTeacher(kv, classTeacherRow.teacher_id);
      if (teacher) {
        // ponytail: CT roster role without TeachingAssignment — no F7 thread until admin assigns
        classTeacher = null;
      }
      subjectTeachers.push(...rows);
    }
  } else {
    subjectTeachers.push(...rows);
  }

  return { ok: true, class_teacher: classTeacher, subject_teachers: subjectTeachers };
}

/** Number of existing chat threads covered by these assignments (student × subject in that division). */
export async function countThreadsForAssignments(
  kv: KVNamespace,
  assignments: Array<Pick<TeachingAssignmentRecord, 'class_id' | 'division_id' | 'subject_id'>>,
): Promise<number> {
  let count = 0;
  for (const a of assignments) {
    const students = (await listStudentsInDivision(kv, a.division_id)).filter((s) => s.class_id === a.class_id);
    const ids = await Promise.all(students.map((s) => kv.get(pairKey(s.id, a.subject_id))));
    count += ids.filter(Boolean).length;
  }
  return count;
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * F29 — deletes messages sent before the cutoff, thread by thread from `offset`. The thread itself
 * stays, so the chat can continue. `next_offset` is null once every thread has been checked.
 */
export async function purgeChatMessages(
  kv: KVNamespace,
  cutoff: string,
  budget: OpBudget,
  offset: number,
  now: Date,
): Promise<{ deleted: number; next_offset: number | null }> {
  const threadIds = (await getJson<string[]>(kv, P.list)) ?? [];
  const quietSince = new Date(now.getTime() - HOUR_MS).toISOString();
  let deleted = 0;
  for (let i = offset; i < threadIds.length; i += 1) {
    // Reading the thread and its list, then writing both back.
    if (!budget.take(5)) return { deleted, next_offset: i };
    const thread = await getChatThread(kv, threadIds[i]!);
    if (!thread || thread.created_at >= cutoff || !thread.last_message_at) continue;
    // A chat in use now is left for another night: rewriting its list could lose a new message.
    if (thread.last_message_at >= quietSince) continue;

    const key = `${P.threadMsgs}${thread.id}`;
    const expired = await collectExpired<ChatMessageRecord>(
      kv,
      (await getJson<string[]>(kv, key)) ?? [],
      (id) => `${P.msg}${id}`,
      (m) => m.created_at,
      cutoff,
      budget,
    );
    if (expired.ids.length > 0) {
      for (const m of expired.rows) {
        await kv.delete(`${P.msg}${m.id}`);
        await dropFiles(kv, m.files);
      }
      const left = await dropFromIndex(kv, key, expired.ids);
      if (left.length === 0) await putJson(kv, `${P.thread}${thread.id}`, { ...thread, last_message_at: null });
      deleted += expired.rows.length;
    }
    if (!expired.complete) return { deleted, next_offset: i };
  }
  return { deleted, next_offset: null };
}

async function studentPairKeys(kv: KVNamespace, studentId: string): Promise<string[]> {
  // One chat per subject, so this never reaches a second page.
  return (await kv.list({ prefix: `${P.byPair}${studentId}:` })).keys.map((k) => k.name);
}

/** F46 — the child's chats, one for each subject. */
export async function studentThreads(kv: KVNamespace, studentId: string): Promise<ChatThreadRecord[]> {
  const ids = await Promise.all((await studentPairKeys(kv, studentId)).map((key) => kv.get(key)));
  const threads = await Promise.all(ids.map((id) => (id ? getChatThread(kv, id) : null)));
  return threads.filter((thread): thread is ChatThreadRecord => thread != null);
}

export async function countStudentMessages(kv: KVNamespace, studentId: string): Promise<number> {
  const counts = await Promise.all(
    (await studentPairKeys(kv, studentId)).map(async (key) => {
      const ids = await getJson<string[]>(kv, `${P.threadMsgs}${await kv.get(key)}`);
      return ids?.length ?? 0;
    }),
  );
  return counts.reduce((sum, n) => sum + n, 0);
}

/** F31 — deletes every chat about a child, teachers' messages included. The pair key goes last, so a
 * stopped run finds the chat again. */
export async function eraseStudentChats(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(1)) return { deleted: 0, complete: false };
  let deleted = 0;
  for (const pair of await studentPairKeys(kv, studentId)) {
    if (!budget.take(9)) return { deleted, complete: false };
    const threadId = await kv.get(pair);
    if (threadId) {
      const key = `${P.threadMsgs}${threadId}`;
      const ids = (await getJson<string[]>(kv, key)) ?? [];
      const done: string[] = [];
      for (const id of ids) {
        if (!budget.take(3)) break;
        const message = await getChatMessage(kv, id);
        await dropFiles(kv, message?.files);
        await kv.delete(`${P.msg}${id}`);
        done.push(id);
      }
      deleted += done.length;
      const left = await dropFromIndex(kv, key, done);
      if (left.length > 0) return { deleted, complete: false };
      await kv.delete(key);
      await kv.delete(`${P.thread}${threadId}`);
      await dropFromIndex(kv, P.list, [threadId]);
    }
    await kv.delete(pair);
  }
  return { deleted, complete: true };
}

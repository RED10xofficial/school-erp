import {
  findTeacherByUserId,
  getStudent,
  getSubject,
  linkedContactStudentView,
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
};

export type ChatSenderRole = 'SubjectTeacher' | 'LinkedContact';

export type ChatMessageRecord = {
  id: string;
  thread_id: string;
  sender_user_id: string;
  sender_role: ChatSenderRole;
  body: string;
  created_at: string;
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

export async function findTeacherAssignmentForStudentSubject(
  kv: KVNamespace,
  teacherId: string,
  student: StudentRecord,
  subjectId: string,
): Promise<TeachingAssignmentRecord | null> {
  const rows = await listTeachingAssignments(kv);
  return (
    rows.find(
      (a) =>
        isActiveAssignment(a) &&
        a.teacher_id === teacherId &&
        a.subject_id === subjectId &&
        a.class_id === student.class_id &&
        a.division_id === student.division_id,
    ) ?? null
  );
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
  if (!student) return { ok: false, code: 'NOT_FOUND' };
  const subject = await getSubject(kv, input.subjectId);
  if (!subject) return { ok: false, code: 'NOT_FOUND' };

  const anyAssignment = await findActiveAssignmentForStudentSubject(kv, student, input.subjectId);
  if (!anyAssignment) return { ok: false, code: 'NO_ASSIGNMENT' };

  let canWrite = false;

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
    return {
      ok: true,
      created: false,
      thread: existing,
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
    return { ok: true, sender_role: 'SubjectTeacher' };
  }

  const view = await linkedContactStudentView(kv, input.userId, input.thread.student_id);
  if (!view.ok) {
    return { ok: false, code: view.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'FORBIDDEN' };
  }
  return { ok: true, sender_role: 'LinkedContact' };
}

export type SendMessageResult =
  | { ok: true; message: ChatMessageRecord }
  | { ok: false; code: 'NOT_FOUND' | 'FORBIDDEN' | 'WRONG_MODE' | 'UNPROCESSABLE' };

export async function sendChatMessage(
  kv: KVNamespace,
  input: {
    userId: string;
    activeMode: 'Teacher' | 'LinkedContact' | 'Admin' | null;
    threadId: string;
    body: string;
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
  if (!body) return { ok: false, code: 'UNPROCESSABLE' };
  if (body.length > BODY_MAX) return { ok: false, code: 'UNPROCESSABLE' };

  const now = new Date().toISOString();
  const message: ChatMessageRecord = {
    id: `cmsg_${crypto.randomUUID().slice(0, 8)}`,
    thread_id: thread.id,
    sender_user_id: input.userId,
    sender_role: authz.sender_role,
    body,
    created_at: now,
  };

  await putJson(kv, `${P.msg}${message.id}`, message);
  const ids = (await getJson<string[]>(kv, `${P.threadMsgs}${thread.id}`)) ?? [];
  ids.push(message.id);
  await putJson(kv, `${P.threadMsgs}${thread.id}`, ids);

  thread.last_message_at = now;
  await putJson(kv, `${P.thread}${thread.id}`, thread);

  return { ok: true, message };
}

export function toChatMessageResponse(message: ChatMessageRecord) {
  return {
    id: message.id,
    thread_id: message.thread_id,
    sender_user_id: message.sender_user_id,
    sender_role: message.sender_role,
    body: message.body,
    created_at: message.created_at,
  };
}

export type AuthorizeReadResult =
  | { ok: true; can_write: boolean }
  | { ok: false; code: 'NOT_FOUND' | 'FORBIDDEN' | 'WRONG_MODE' };

/** Read gate — active TeachingAssignment (teacher) or active unfrozen StudentLink. */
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
    const mine = await findTeacherAssignmentForStudentSubject(
      kv,
      teacher.id,
      student,
      input.thread.subject_id,
    );
    // ponytail: AC3 active-path only; AC5 ended-assignment read lands later
    if (!mine) return { ok: false, code: 'FORBIDDEN' };
    return { ok: true, can_write: true };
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
  const messages: ChatMessageRecord[] = [];
  for (const id of ids) {
    const msg = await getJson<ChatMessageRecord>(kv, `${P.msg}${id}`);
    if (msg) messages.push(msg);
  }
  return { ok: true, messages };
}

import type { Context } from 'hono';

import type { Env } from '../../env';
import { logAuthFailure, logFeatureError, logFeatureSuccess } from '../../middleware/logger';
import type { AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { afterResponse, chatTeacherUserId, notifyChat } from '../push/notify';
import { teacherWaitsUntil } from '../push/quiet-hours';
import { openingsOfChat } from '../safety/chat-access-store';
import {
  ensureChatThread,
  getAuthorizedChatThread,
  listChatMessages,
  listChatThreads,
  listLinkedContactChatTargets,
  sendChatMessage,
  toChatMessageResponse,
  toChatThreadResponse,
} from './chat-store';

const FEATURE = 'chat';

function err(code: string, message: string) {
  return { error: { code, message } };
}

function denyMode(c: Context, action: string) {
  logAuthFailure(c, 'WRONG_MODE', `chat ${action}`);
  return c.json(err('WRONG_MODE', 'Teacher or LinkedContact mode required'), 403);
}

/** GET /v1/chat/threads — Teacher assignments / LinkedContact active child (AC7 shared ids). */
export async function listChatThreadsRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const result = await listChatThreads(c.env.KV, {
    userId: c.get('userId'),
    activeMode: c.get('activeMode'),
    activeStudentId: c.get('session').activeStudentId,
  });

  if (!result.ok) {
    if (result.code === 'WRONG_MODE') return denyMode(c, 'list_threads');
    logAuthFailure(c, result.code, 'chat list_threads');
    return c.json(err('FORBIDDEN', 'Not authorized to list chat threads'), 403);
  }

  logFeatureSuccess(c, FEATURE, 'list_threads', {
    count: result.threads.length,
    duration_ms: Date.now() - start,
  });

  // ponytail: full page, no cursor until pagination needed
  return c.json({
    data: result.threads.map((row) =>
      toChatThreadResponse(row.thread, {
        can_write: row.can_write,
        subject_name: row.subject_name,
        student_display_name: row.student_display_name,
      }),
    ),
    next_cursor: null,
  });
}

/** GET /v1/linked-contact/chat/targets — subjects/teachers parent may start a thread with (F7 AC4). */
export async function listLinkedContactChatTargetsRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  const start = Date.now();
  const result = await listLinkedContactChatTargets(c.env.KV, {
    userId: c.get('userId'),
    activeMode: c.get('activeMode'),
    activeStudentId: c.get('session').activeStudentId,
  });

  if (!result.ok) {
    if (result.code === 'WRONG_MODE') return denyMode(c, 'list_targets');
    if (result.code === 'NOT_FOUND') {
      return c.json(err('NOT_FOUND', 'Active child not found'), 404);
    }
    logAuthFailure(c, result.code, 'chat list_targets');
    return c.json(err('FORBIDDEN', 'Not authorized to list chat targets'), 403);
  }

  logFeatureSuccess(c, FEATURE, 'list_targets', {
    count: result.subject_teachers.length + (result.class_teacher ? 1 : 0),
    duration_ms: Date.now() - start,
  });

  return c.json({
    class_teacher: result.class_teacher,
    subject_teachers: result.subject_teachers,
  });
}

/** POST /v1/chat/threads — ensure (get-or-create) latent Student × Subject thread. */
export async function ensureChatThreadRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  let body: { student_id?: string; subject_id?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  const studentId = body.student_id?.trim();
  const subjectId = body.subject_id?.trim();
  if (!studentId || !subjectId) {
    return c.json(err('VALIDATION_ERROR', 'student_id and subject_id are required'), 400);
  }

  const result = await ensureChatThread(c.env.KV, {
    userId: c.get('userId'),
    activeMode: c.get('activeMode'),
    activeStudentId: c.get('session').activeStudentId,
    studentId,
    subjectId,
  });

  if (!result.ok) {
    if (result.code === 'NOT_FOUND') {
      logFeatureError(c, FEATURE, 'ensure_thread', result.code, {
        student_id: studentId,
        subject_id: subjectId,
      });
      return c.json(err('NOT_FOUND', 'Student or subject not found'), 404);
    }
    if (result.code === 'NO_ASSIGNMENT') {
      logAuthFailure(c, result.code, 'chat ensure_thread');
      return c.json(
        err('FORBIDDEN', 'No active TeachingAssignment for this student and subject'),
        403,
      );
    }
    if (result.code === 'WRONG_MODE') return denyMode(c, 'ensure_thread');
    logAuthFailure(c, result.code, 'chat ensure_thread');
    return c.json(err('FORBIDDEN', 'Not authorized for this chat thread'), 403);
  }

  if (result.created) {
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get('userId'),
      action: 'chat.ensure_thread',
      meta: { thread_id: result.thread.id, student_id: studentId, subject_id: subjectId },
    });
  }

  logFeatureSuccess(c, FEATURE, 'ensure_thread', {
    thread_id: result.thread.id,
    created: result.created,
    student_id: studentId,
    subject_id: subjectId,
    duration_ms: Date.now() - start,
  });

  const payload = toChatThreadResponse(result.thread, {
    can_write: result.can_write,
    subject_name: result.subject_name,
    student_display_name: result.student_display_name,
  });
  return c.json(payload, result.created ? 201 : 200);
}

/** POST /v1/chat/threads/:threadId/messages — send text (AC2 teacher write). */
export async function sendChatMessageRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const threadId = c.req.param('threadId')?.trim();
  if (!threadId) {
    return c.json(err('VALIDATION_ERROR', 'threadId is required'), 400);
  }

  let body: { body?: string; file_ids?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  if (typeof body.body !== 'string') {
    return c.json(err('VALIDATION_ERROR', 'body is required'), 400);
  }

  const result = await sendChatMessage(c.env.KV, {
    userId: c.get('userId'),
    activeMode: c.get('activeMode'),
    threadId,
    body: body.body,
    file_ids: body.file_ids,
  });

  if (!result.ok) {
    if (result.code === 'NOT_FOUND') {
      logFeatureError(c, FEATURE, 'send_message', result.code, { thread_id: threadId });
      return c.json(err('NOT_FOUND', 'Thread not found'), 404);
    }
    if (result.code === 'WRONG_MODE') return denyMode(c, 'send_message');
    if (result.code === 'BAD_FILES') {
      logFeatureError(c, FEATURE, 'send_message', result.code, { thread_id: threadId });
      return c.json(err('BAD_FILES', 'A file is missing or was already used'), 422);
    }
    if (result.code === 'UNPROCESSABLE') {
      logFeatureError(c, FEATURE, 'send_message', result.code, { thread_id: threadId });
      return c.json(err('UNPROCESSABLE', 'Message body empty or exceeds 4000 characters'), 422);
    }
    // Freeze / scope deny — fail-closed, audited (no message body in logs)
    logAuthFailure(c, result.code, 'chat send_message');
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get('userId'),
      action: 'chat.send_denied',
      meta: { thread_id: threadId, reason: result.code },
    });
    return c.json(err('FORBIDDEN', 'Not authorized to send in this thread'), 403);
  }

  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'chat.send_message',
    meta: { thread_id: threadId, message_id: result.message.id },
  });

  logFeatureSuccess(c, FEATURE, 'send_message', {
    thread_id: threadId,
    message_id: result.message.id,
    duration_ms: Date.now() - start,
  });

  await afterResponse(c, notifyChat(c.env, result.thread, result.message.sender_role));
  return c.json(toChatMessageResponse(result.message), 201);
}

/** GET /v1/chat/threads/:threadId — thread metadata for authorized caller. */
export async function getChatThreadRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const threadId = c.req.param('threadId')?.trim();
  if (!threadId) {
    return c.json(err('VALIDATION_ERROR', 'threadId is required'), 400);
  }

  const result = await getAuthorizedChatThread(c.env.KV, {
    userId: c.get('userId'),
    activeMode: c.get('activeMode'),
    threadId,
  });

  if (!result.ok) {
    if (result.code === 'NOT_FOUND') {
      logFeatureError(c, FEATURE, 'get_thread', result.code, { thread_id: threadId });
      return c.json(err('NOT_FOUND', 'Thread not found'), 404);
    }
    if (result.code === 'WRONG_MODE') return denyMode(c, 'get_thread');
    logAuthFailure(c, result.code, 'chat get_thread');
    return c.json(err('FORBIDDEN', 'Not authorized for this chat thread'), 403);
  }

  logFeatureSuccess(c, FEATURE, 'get_thread', {
    thread_id: threadId,
    duration_ms: Date.now() - start,
  });

  // F45 — so that a family writing at night does not expect an answer at once.
  const teacher = c.get('activeMode') === 'LinkedContact' ? await chatTeacherUserId(c.env.KV, result.thread) : null;
  return c.json({
    ...toChatThreadResponse(result.thread, {
      can_write: result.can_write,
      subject_name: result.subject_name,
      student_display_name: result.student_display_name,
    }),
    teacher_away_until: teacher && (await teacherWaitsUntil(c.env.KV, teacher)),
    /** F46 — when the principal read this chat, and why. */
    school_openings: await openingsOfChat(c.env.KV, threadId),
  });
}

/** GET /v1/chat/threads/:threadId/messages — list messages (AC3 LinkedContact read). */
export async function listChatMessagesRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const threadId = c.req.param('threadId')?.trim();
  if (!threadId) {
    return c.json(err('VALIDATION_ERROR', 'threadId is required'), 400);
  }

  const result = await listChatMessages(c.env.KV, {
    userId: c.get('userId'),
    activeMode: c.get('activeMode'),
    threadId,
  });

  if (!result.ok) {
    if (result.code === 'NOT_FOUND') {
      logFeatureError(c, FEATURE, 'list_messages', result.code, { thread_id: threadId });
      return c.json(err('NOT_FOUND', 'Thread not found'), 404);
    }
    if (result.code === 'WRONG_MODE') return denyMode(c, 'list_messages');
    logAuthFailure(c, result.code, 'chat list_messages');
    return c.json(err('FORBIDDEN', 'Not authorized to read this thread'), 403);
  }

  logFeatureSuccess(c, FEATURE, 'list_messages', {
    thread_id: threadId,
    count: result.messages.length,
    duration_ms: Date.now() - start,
  });

  // ponytail: full page, no cursor until pagination needed
  return c.json({
    data: result.messages.map(toChatMessageResponse),
    next_cursor: null,
  });
}

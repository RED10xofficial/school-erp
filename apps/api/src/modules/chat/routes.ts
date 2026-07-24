import type { Context } from 'hono';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess } from '../../middleware/logger';
import type { AuthVars } from '../../middleware/session-auth';
import {
  ensureChatThread,
  getAuthorizedChatThread,
  listChatMessages,
  listChatThreads,
  sendChatMessage,
  toChatMessageResponse,
  toChatThreadResponse,
} from './chat-store';

const FEATURE = 'chat';

function err(code: string, message: string) {
  return { error: { code, message } };
}

/** GET /v1/chat/threads — Teacher assignments / LinkedContact active child (AC7 shared ids). */
export async function listChatThreadsRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const result = await listChatThreads(c.env.KV, {
    userId: c.get('userId'),
    activeMode: c.get('activeMode'),
    activeStudentId: c.get('session').activeStudentId,
  });

  if (!result.ok) {
    if (result.code === 'WRONG_MODE') {
      return c.json(err('WRONG_MODE', 'Teacher or LinkedContact mode required'), 403);
    }
    return c.json(err('FORBIDDEN', 'Not authorized to list chat threads'), 403);
  }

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

/** POST /v1/chat/threads — ensure (get-or-create) latent Student × Subject thread. */
export async function ensureChatThreadRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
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
      logFeatureError(c, FEATURE, 'ensure_thread', result.code, {
        student_id: studentId,
        subject_id: subjectId,
      });
      return c.json(
        err('FORBIDDEN', 'No active TeachingAssignment for this student and subject'),
        403,
      );
    }
    if (result.code === 'WRONG_MODE') {
      return c.json(err('WRONG_MODE', 'Teacher or LinkedContact mode required'), 403);
    }
    logFeatureError(c, FEATURE, 'ensure_thread', result.code, {
      student_id: studentId,
      subject_id: subjectId,
    });
    return c.json(err('FORBIDDEN', 'Not authorized for this chat thread'), 403);
  }

  logFeatureSuccess(c, FEATURE, 'ensure_thread', {
    thread_id: result.thread.id,
    created: result.created,
    student_id: studentId,
    subject_id: subjectId,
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
  const threadId = c.req.param('threadId')?.trim();
  if (!threadId) {
    return c.json(err('VALIDATION_ERROR', 'threadId is required'), 400);
  }

  let body: { body?: string };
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
  });

  if (!result.ok) {
    if (result.code === 'NOT_FOUND') {
      logFeatureError(c, FEATURE, 'send_message', result.code, { thread_id: threadId });
      return c.json(err('NOT_FOUND', 'Thread not found'), 404);
    }
    if (result.code === 'WRONG_MODE') {
      return c.json(err('WRONG_MODE', 'Teacher or LinkedContact mode required'), 403);
    }
    if (result.code === 'UNPROCESSABLE') {
      return c.json(err('UNPROCESSABLE', 'Message body empty or exceeds 4000 characters'), 422);
    }
    logFeatureError(c, FEATURE, 'send_message', result.code, { thread_id: threadId });
    return c.json(err('FORBIDDEN', 'Not authorized to send in this thread'), 403);
  }

  logFeatureSuccess(c, FEATURE, 'send_message', {
    thread_id: threadId,
    message_id: result.message.id,
  });

  return c.json(toChatMessageResponse(result.message), 201);
}

/** GET /v1/chat/threads/:threadId — thread metadata for authorized caller. */
export async function getChatThreadRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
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
      return c.json(err('NOT_FOUND', 'Thread not found'), 404);
    }
    if (result.code === 'WRONG_MODE') {
      return c.json(err('WRONG_MODE', 'Teacher or LinkedContact mode required'), 403);
    }
    return c.json(err('FORBIDDEN', 'Not authorized for this chat thread'), 403);
  }

  return c.json(
    toChatThreadResponse(result.thread, {
      can_write: result.can_write,
      subject_name: result.subject_name,
      student_display_name: result.student_display_name,
    }),
  );
}

/** GET /v1/chat/threads/:threadId/messages — list messages (AC3 LinkedContact read). */
export async function listChatMessagesRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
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
    if (result.code === 'WRONG_MODE') {
      return c.json(err('WRONG_MODE', 'Teacher or LinkedContact mode required'), 403);
    }
    logFeatureError(c, FEATURE, 'list_messages', result.code, { thread_id: threadId });
    return c.json(err('FORBIDDEN', 'Not authorized to read this thread'), 403);
  }

  logFeatureSuccess(c, FEATURE, 'list_messages', {
    thread_id: threadId,
    count: result.messages.length,
  });

  // ponytail: full page, no cursor until pagination needed
  return c.json({
    data: result.messages.map(toChatMessageResponse),
    next_cursor: null,
  });
}

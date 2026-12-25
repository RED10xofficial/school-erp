import type { FileRef } from './files';
import { apiFetch } from './http';

export type ChatThread = {
  id: string;
  student_id: string;
  subject_id: string;
  subject_name?: string;
  student_display_name?: string;
  can_write: boolean;
  last_message_at: string | null;
  created_at: string;
  /** F45 — for a parent: when the teacher is told about a message written now. Null = at once. */
  teacher_away_until?: string | null;
  /** F46 — when the principal read this chat, and why. Newest first. */
  school_openings?: { at: string; reason: string }[];
};

export type ChatMessage = {
  id: string;
  thread_id: string;
  sender_user_id: string;
  sender_role: 'SubjectTeacher' | 'LinkedContact';
  /** Empty when only a file was sent. */
  body: string;
  created_at: string;
  files?: FileRef[];
};

export type ChatThreadPage = {
  data: ChatThread[];
  next_cursor: string | null;
};

export type ChatMessagePage = {
  data: ChatMessage[];
  next_cursor: string | null;
};

export async function listChatThreadsMobile(token: string) {
  return apiFetch('/v1/chat/threads', { method: 'GET' }, token);
}

export async function getChatThreadMobile(token: string, threadId: string) {
  return apiFetch(`/v1/chat/threads/${encodeURIComponent(threadId)}`, { method: 'GET' }, token);
}

export async function listChatMessagesMobile(token: string, threadId: string) {
  return apiFetch(
    `/v1/chat/threads/${encodeURIComponent(threadId)}/messages`,
    { method: 'GET' },
    token,
  );
}

export async function sendChatMessageMobile(token: string, threadId: string, body: string, fileIds: string[]) {
  return apiFetch(
    `/v1/chat/threads/${encodeURIComponent(threadId)}/messages`,
    { method: 'POST', body: JSON.stringify({ body, file_ids: fileIds }) },
    token,
  );
}

export type ChatTarget = {
  student_id: string;
  subject_id: string;
  subject_name: string;
  teacher_id: string;
  teacher_name: string;
  thread_id: string | null;
};

export type ChatTargetsPage = {
  class_teacher: ChatTarget | null;
  subject_teachers: ChatTarget[];
};

export async function listLinkedContactChatTargetsMobile(token: string) {
  return apiFetch('/v1/linked-contact/chat/targets', { method: 'GET' }, token);
}

export async function ensureChatThreadMobile(
  token: string,
  input: { student_id: string; subject_id: string },
) {
  return apiFetch('/v1/chat/threads', {
    method: 'POST',
    body: JSON.stringify(input),
  }, token);
}

import { apiFetch } from './http';

export const AI_TOPICS = ['overview', 'subjects', 'attendance', 'home_support'] as const;
export type AiTopic = (typeof AI_TOPICS)[number];

/** The outside AI service replies are sent to, when the school has connected one. */
export type AiRecipient = { host: string; data_location: string };

export type ParentAiView = {
  student_id: string;
  /** School switch is on and a provider exists. */
  available: boolean;
  /** `demo` = fixed-rule replies, no AI service connected; else the model's name. */
  provider: string | null;
  recipient: AiRecipient | null;
  is_primary_guardian: boolean;
  consent: { status: 'accepted' | 'withdrawn' | 'none'; accepted_at: string | null };
  notice_version: string;
};

export type AiReply = {
  topic: AiTopic;
  reply: string;
  provider: string;
  concerns: Array<{ subject_id: string; subject_name: string }>;
  practice: Array<{ subject_name: string; title: string }>;
  notes: Array<{ subject_name: string; note: string }>;
};

export function getParentAiMobile(token: string) {
  return apiFetch('/v1/linked-contact/ai', { method: 'GET' }, token);
}

export function acceptAiConsentMobile(token: string, view: ParentAiView) {
  const body = { student_id: view.student_id, accepted: true, notice_version: view.notice_version };
  return apiFetch('/v1/linked-contact/ai/consent', { method: 'POST', body: JSON.stringify(body) }, token);
}

export function withdrawAiConsentMobile(token: string) {
  return apiFetch('/v1/linked-contact/ai/consent', { method: 'DELETE' }, token);
}

export function askAiMobile(token: string, topic: AiTopic, language: 'en' | 'ml') {
  return apiFetch('/v1/linked-contact/ai/ask', { method: 'POST', body: JSON.stringify({ topic, language }) }, token);
}

// --- F61 teacher ---

export const MESSAGE_PURPOSES = ['praise', 'missing_work', 'needs_practice', 'meet'] as const;
export type MessagePurpose = (typeof MESSAGE_PURPOSES)[number];
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export type TeacherAi = { available: boolean; provider: string | null };
export type DraftInput =
  | { kind: 'message'; subject_id: string; purpose: MessagePurpose }
  | { kind: 'paper'; assignment_id: string; topic: string; difficulty: Difficulty; questions: number }
  | { kind: 'lesson'; assignment_id: string; topic: string; minutes: number }
  | { kind: 'remark'; assignment_id: string; student_id: string; score: number };
export type Draft = { draft: string; provider: string };
export type ClassInsight = {
  student_id: string;
  name: string;
  band: 'high' | 'good' | 'fair' | 'low' | null;
  hidden: boolean;
  note: string;
};
export type TopicResult = { id: string; topic: string; struggled: number; total: number };
export type Topics = { data: TopicResult[]; class_size: number };

/** Longer than the server allows the AI service, so its answer is not cut off here. */
const DRAFT_TIMEOUT_MS = 45_000;
const TEACHER = '/v1/teacher/ai';

export function getTeacherAiMobile(token: string) {
  return apiFetch(TEACHER, { method: 'GET' }, token);
}

export function draftMobile(token: string, input: DraftInput, language: 'en' | 'ml') {
  const body = JSON.stringify({ ...input, language });
  return apiFetch(`${TEACHER}/drafts`, { method: 'POST', body }, token, DRAFT_TIMEOUT_MS);
}

export function getClassInsightsMobile(token: string, assignmentId: string) {
  return apiFetch(`${TEACHER}/insights/${assignmentId}`, { method: 'GET' }, token);
}

export function correctInsightMobile(
  token: string,
  assignmentId: string,
  studentId: string,
  correction: { hidden: boolean; note: string },
) {
  const path = `${TEACHER}/insights/${assignmentId}/${studentId}`;
  return apiFetch(path, { method: 'PUT', body: JSON.stringify(correction) }, token);
}

export function getTopicsMobile(token: string, assignmentId: string) {
  return apiFetch(`${TEACHER}/topics/${assignmentId}`, { method: 'GET' }, token);
}

export function saveTopicMobile(
  token: string,
  assignmentId: string,
  input: { topic: string; struggled: number; total: number },
) {
  return apiFetch(`${TEACHER}/topics/${assignmentId}`, { method: 'POST', body: JSON.stringify(input) }, token);
}

export function removeTopicMobile(token: string, assignmentId: string, topicId: string) {
  return apiFetch(`${TEACHER}/topics/${assignmentId}/${topicId}`, { method: 'DELETE' }, token);
}

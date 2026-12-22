import { apiFetch } from './http';

export const AI_TOPICS = ['overview', 'subjects', 'attendance', 'home_support'] as const;
export type AiTopic = (typeof AI_TOPICS)[number];

export type ParentAiView = {
  student_id: string;
  /** School switch is on and a provider exists. */
  available: boolean;
  /** `demo` = fixed-rule replies, no AI service connected. */
  provider: 'demo' | null;
  is_primary_guardian: boolean;
  consent: { status: 'accepted' | 'withdrawn' | 'none'; accepted_at: string | null };
  notice_version: string;
};

export type AiReply = { topic: AiTopic; reply: string; provider: 'demo' };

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

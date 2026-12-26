import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { draftMobile, getTeacherAiMobile, type Draft, type DraftInput, type TeacherAi } from '../../api/ai';
import { ApiError, callAuthed } from '../../api/http';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';

const KNOWN_ERRORS: Record<string, string> = {
  AI_DISABLED: 'teacher.ai.error.off',
  AI_UNAVAILABLE: 'teacher.ai.error.off',
  AI_CONSENT_REQUIRED: 'teacher.ai.error.consent',
  AI_NAME_IN_TEXT: 'teacher.ai.error.name',
  RATE_LIMITED: 'parent.ai.error.rate',
};

/** F60 — asks for one draft at a time. Nothing is sent or saved until the teacher does it. */
export function useTeacherAi() {
  const { i18n } = useTranslation();
  const { data } = useRefreshableQuery({
    queryKey: teacherKeys.ai(),
    queryFn: () => callAuthed<TeacherAi>(getTeacherAiMobile),
  });
  const [busy, setBusy] = useState(false);
  /** A translation key. */
  const [error, setError] = useState<string | null>(null);

  async function write(input: DraftInput): Promise<string | null> {
    setBusy(true);
    setError(null);
    try {
      const language = i18n.language.startsWith('ml') ? 'ml' : 'en';
      return (await callAuthed<Draft>((token) => draftMobile(token, input, language))).draft;
    } catch (e) {
      setError(KNOWN_ERRORS[e instanceof ApiError ? e.code : ''] ?? 'teacher.ai.error.generic');
      return null;
    } finally {
      setBusy(false);
    }
  }

  return { available: data?.available ?? false, demo: data?.provider === 'demo', write, busy, error };
}

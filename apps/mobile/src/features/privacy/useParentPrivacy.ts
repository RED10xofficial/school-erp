import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError, callAuthed, callConsented } from '../../api/http';
import {
  decideConsentMobile,
  getParentPrivacyMobile,
  type ConsentPurpose,
  type ParentPrivacyView,
  type PurposeState,
} from '../../api/privacy';
import { invalidateParentData } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';

/** No retries: the app waits for this once per child, so an offline phone must not wait long. */
export function useParentPrivacyQuery(studentId: string | null) {
  return useQuery({
    queryKey: parentKeys.privacy(studentId ?? ''),
    queryFn: () => callConsented<ParentPrivacyView>(getParentPrivacyMobile),
    enabled: studentId != null,
    retry: false,
  });
}

/** True when the primary guardian still has to read the notice for this child. */
export function needsPrivacyNotice(view: ParentPrivacyView): boolean {
  const core = view.purposes.find((p) => p.purpose === 'core');
  return view.is_primary_guardian && core != null && core.status !== 'accepted';
}

export function useConsentDecision(studentId: string) {
  const { t, i18n } = useTranslation();
  const [busy, setBusy] = useState<ConsentPurpose | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(state: PurposeState, granted: boolean) {
    setBusy(state.purpose);
    setError(null);
    const language = i18n.language.startsWith('ml') ? 'ml' : 'en';
    try {
      await callAuthed((token) => decideConsentMobile(token, studentId, state, granted, language));
      await invalidateParentData(studentId);
    } catch (e) {
      const changed = e instanceof ApiError && (e.status === 403 || e.status === 409);
      setError(t(changed ? 'parent.privacy.error.changed' : 'parent.privacy.error.save'));
      // The notice or the guardian's role changed elsewhere: show the current state.
      if (changed) await invalidateParentData(studentId);
    } finally {
      setBusy(null);
    }
  }

  return { busy, error, decide };
}

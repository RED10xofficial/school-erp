import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '../components/ErrorState';
import { privacyApi, type PrivacyContact } from '../lib/privacy-api';
import { PrivacyContactForm } from './PrivacyContactForm';
import { RetentionForm } from './RetentionForm';

/** Who parents can contact (F28) and how long data is kept (F29). */
export function PrivacySettingsTab() {
  const { t } = useTranslation();
  const [contact, setContact] = useState<{ value: PrivacyContact | null } | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const res = await privacyApi.contact().catch(() => null);
    if (res?.ok) setContact({ value: res.body.contact });
    else setFailed(true);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      {failed ? <ErrorState message={t('admin.privacy.contact.error.load')} onRetry={() => void load()} /> : null}
      {contact ? <PrivacyContactForm initial={contact.value} /> : null}
      <RetentionForm />
    </div>
  );
}

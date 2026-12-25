import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { setLeaveCertificatesMobile, type LeaveApplication } from '../../api/leave';
import { getSessionToken } from '../../lib/session';
import { AttachmentsField } from '../../ui/files/AttachmentsField';
import { useAttachments } from '../../ui/files/useAttachments';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { leaveDates } from './leave-dates';

type LeaveCertificatesScreenProps = { application: LeaveApplication; onBack: () => void; onSaved: () => void };

/** F49 — medical certificates of a leave; also after approval, as the paper often comes later. */
export function LeaveCertificatesScreen({ application, onBack, onSaved }: LeaveCertificatesScreenProps) {
  const { t, i18n } = useTranslation();
  const attachments = useAttachments(application.certificates);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    setError(null);
    const token = await getSessionToken();
    const result = token
      ? await setLeaveCertificatesMobile(token, application.id, attachments.files.map((file) => file.id))
      : null;
    setSaving(false);
    if (result?.ok) return onSaved();
    setError(t(result?.status === 409 ? 'leave.certificate.error.closed' : 'leave.certificate.error.save'));
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader
        title={t('leave.certificate.title')}
        subtitle={leaveDates(application, t, i18n.language)}
        onBack={onBack}
        backLabel={t('parent.leave.back')}
      />
      {error ? <Notice message={error} /> : null}
      <Notice tone="info" message={t('leave.certificate.hint')} />
      <GlassCard padding="lg">
        <AttachmentsField attachments={attachments} label={t('leave.certificate.title')} photoNote={false} />
      </GlassCard>
      <GlassButton onPress={() => void save()} loading={saving} disabled={attachments.adding}>
        {t('parent.leave.save')}
      </GlassButton>
    </Screen>
  );
}

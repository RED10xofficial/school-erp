import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { handInHomeworkMobile, type ChildHomework } from '../../api/homework';
import { ApiError, callAuthed } from '../../api/http';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { AttachmentsField } from '../../ui/files/AttachmentsField';
import { useAttachments } from '../../ui/files/useAttachments';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';

type HandInHomeworkScreenProps = { homework: ChildHomework; onBack: () => void; onSent: () => void };

/** F59 — photos or a PDF of the finished work, with who sees them and how long they are kept. */
export function HandInHomeworkScreen({ homework, onBack, onSent }: HandInHomeworkScreenProps) {
  const { t } = useTranslation();
  const child = useSelectedChild();
  const attachments = useAttachments(homework.work?.files);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function send() {
    setSending(true);
    setError(null);
    try {
      await callAuthed((token) => handInHomeworkMobile(token, homework.id, attachments.files.map((file) => file.id)));
      onSent();
    } catch (e) {
      const closed = e instanceof ApiError && (e.code === 'CLOSED' || e.code === 'NOT_FOUND');
      setError(t(closed ? 'parent.homework.handIn.closed' : 'parent.homework.handIn.failed'));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader title={homework.title} subtitle={`${homework.subject_name}, ${child.display_name}`} onBack={onBack} />
      {error ? <Notice message={error} /> : null}
      <GlassCard padding="lg">
        <AttachmentsField attachments={attachments} label={t('parent.homework.handIn.tip')} photoNote={false} />
      </GlassCard>
      <Notice tone="info" message={t('parent.homework.handIn.privacy')} />
      <GlassButton
        onPress={() => void send()}
        loading={sending}
        disabled={attachments.adding || attachments.files.length === 0}
      >
        {t('parent.homework.handIn.send')}
      </GlassButton>
    </Screen>
  );
}

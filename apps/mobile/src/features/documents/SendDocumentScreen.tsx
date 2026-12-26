import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { sendDocumentMobile, type ChildDocument } from '../../api/documents';
import { ApiError, callAuthed } from '../../api/http';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { AttachmentsField } from '../../ui/files/AttachmentsField';
import { useAttachments } from '../../ui/files/useAttachments';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';

type SendDocumentScreenProps = { document: ChildDocument; onBack: () => void; onSent: () => void };

/** F57 — photos or a PDF of a document, with who sees them and how long they are kept. */
export function SendDocumentScreen({ document, onBack, onSent }: SendDocumentScreenProps) {
  const { t } = useTranslation();
  const child = useSelectedChild();
  const attachments = useAttachments(document.files);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function send() {
    setSending(true);
    setError(null);
    try {
      await callAuthed((token) => sendDocumentMobile(token, document.id, attachments.files.map((file) => file.id)));
      onSent();
    } catch (e) {
      setError(t(e instanceof ApiError && e.code === 'CLOSED' ? 'parent.documents.error.closed' : 'parent.documents.error.send'));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader
        title={document.title || t(`documents.type.${document.type}`)}
        subtitle={child.display_name}
        onBack={onBack}
      />
      {error ? <Notice message={error} /> : null}
      {document.reason ? <Notice tone="warning" message={t('parent.documents.reason', { reason: document.reason })} /> : null}
      <GlassCard padding="lg">
        <AttachmentsField attachments={attachments} label={document.note || t('parent.documents.tip')} photoNote={false} />
      </GlassCard>
      <Notice
        tone="info"
        message={[
          t('parent.documents.privacy'),
          t(`parent.documents.keep.${document.keep_months ?? 'leave'}`),
        ].join(' ')}
      />
      <GlassButton onPress={() => void send()} loading={sending} disabled={attachments.adding || attachments.files.length === 0}>
        {t('parent.documents.send')}
      </GlassButton>
    </Screen>
  );
}

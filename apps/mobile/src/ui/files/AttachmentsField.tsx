import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { photoConsentMobile, type PhotoConsent } from '../../api/files';
import { callAuthed } from '../../api/http';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../glass/GlassButton';
import { Notice } from '../layout/Notice';
import { FileList } from './FileList';
import type { Attachments } from './useAttachments';

type AttachmentsFieldProps = {
  attachments: Attachments;
  /** The class and subject it is for; without it, the class this teacher is class teacher of. */
  assignmentId?: string;
  label?: string;
  /** The reminder about photos of children; not for papers of the family itself. */
  photoNote?: boolean;
};

/** F47 — files of homework or a class announcement, with a reminder about photos of children. */
export function AttachmentsField({ attachments, assignmentId, label, photoNote = true }: AttachmentsFieldProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { files, adding, error, full, choose, remove } = attachments;
  return (
    <View style={styles.stack}>
      <Text style={styles.label}>{label ?? t('files.label')}</Text>
      <FileList files={files} onRemove={remove} />
      {full ? null : (
        <GlassButton variant="secondary" size="sm" onPress={choose} loading={adding}>
          {t('files.add')}
        </GlassButton>
      )}
      {error ? <Notice message={t(error)} /> : null}
      {photoNote && files.some((file) => file.type !== 'application/pdf') ? <PhotoConsentNote assignmentId={assignmentId} /> : null}
    </View>
  );
}

function PhotoConsentNote({ assignmentId }: { assignmentId?: string }) {
  const { t } = useTranslation();
  const [consent, setConsent] = useState<PhotoConsent | null>(null);
  useEffect(() => {
    let current = true;
    callAuthed<PhotoConsent>((token) => photoConsentMobile(token, assignmentId)).then(
      (result) => current && setConsent(result),
      // The general reminder stays.
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [assignmentId]);

  if (consent && consent.not_allowed.length === 0) return <Notice tone="info" message={t('files.consent.all')} />;
  return (
    <Notice
      tone="warning"
      message={consent ? t('files.consent.some', { names: consent.not_allowed.join(', ') }) : t('files.consent.general')}
    />
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  stack: { gap: spacing.sm },
  label: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.textMuted },
}));

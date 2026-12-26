import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  getDocumentsMobile,
  takeBackDocumentMobile,
  type ChildDocument,
  type ChildDocuments,
  type DocumentStatus,
} from '../../api/documents';
import { callAuthed } from '../../api/http';
import { invalidateParentData } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel } from '../../lib/dates';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import type { Tone } from '../../theme/tones';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { FileList } from '../../ui/files/FileList';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { DocumentsTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';
import { StatusPill } from '../../ui/layout/StatusPill';

const STATUS_TONE: Record<DocumentStatus, Tone> = { missing: 'warning', sent: 'info', accepted: 'success', returned: 'danger' };

/** F57 — what the school asks for, everything sent so far, and the school's own papers. */
export function DocumentsScreen({ studentId, onSend }: { studentId: string; onSend: (document: ChildDocument) => void }) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: parentKeys.documents(studentId),
    queryFn: () => callAuthed<ChildDocuments>(getDocumentsMobile),
  });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const { data: documents = [], handbook = [] } = data ?? {};
  const date = (iso: string) => formatDateLabel(iso, i18n.language);
  const todo = documents.filter((d) => d.status === 'missing' || d.status === 'returned');
  const rest = documents.filter((d) => !todo.includes(d));

  async function takeBack(row: ChildDocument) {
    setBusyId(row.id);
    setFailed(false);
    try {
      await callAuthed((token) => takeBackDocumentMobile(token, row.id));
    } catch {
      setFailed(true);
    }
    // Also after a failure: the school may have checked it in the meantime.
    await invalidateParentData(studentId);
    setBusyId(null);
  }

  const askTakeBack = (row: ChildDocument) =>
    Alert.alert(t('parent.documents.takeBack.title'), t('parent.documents.takeBack.body'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('parent.documents.takeBack'), style: 'destructive', onPress: () => void takeBack(row) },
    ]);

  const card = (row: ChildDocument) => (
    <GlassCard key={row.id} padding="lg" contentStyle={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        {row.title || t(`documents.type.${row.type}`)}
      </Text>
      <StatusPill label={t(`parent.documents.status.${row.status}`)} tone={STATUS_TONE[row.status]} />
      {row.reason ? <Notice tone="warning" message={t('parent.documents.reason', { reason: row.reason })} /> : null}
      {row.due_on && row.can_send && row.status !== 'sent' ? (
        <Text style={styles.body}>{t('parent.documents.by', { date: date(row.due_on) })}</Text>
      ) : null}
      {row.note && row.can_send ? <Text style={styles.body}>{row.note}</Text> : null}
      <FileList files={row.files} />
      {row.status === 'accepted' && row.files.length === 0 ? (
        <Text style={styles.meta}>{t('parent.documents.noFiles')}</Text>
      ) : null}
      {/* The time starts again when the school accepts it, so an earlier date would be wrong. */}
      {row.delete_on && row.status === 'accepted' ? (
        <Text style={styles.meta}>{t('parent.documents.deleteOn', { date: date(row.delete_on) })}</Text>
      ) : null}
      {row.can_send ? (
        <GlassButton
          size="sm"
          variant={row.status === 'sent' ? 'secondary' : undefined}
          disabled={busyId != null}
          onPress={() => onSend(row)}
        >
          {t(row.status === 'sent' ? 'parent.documents.change' : 'parent.documents.send')}
        </GlassButton>
      ) : null}
      {row.status === 'sent' ? (
        <GlassButton
          size="sm"
          variant="secondary"
          loading={busyId === row.id}
          disabled={busyId != null}
          onPress={() => askTakeBack(row)}
        >
          {t('parent.documents.takeBack')}
        </GlassButton>
      ) : null}
    </GlassCard>
  );

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('parent.documents.title')} subtitle={child.display_name} />
      {failed ? <Notice message={t('parent.documents.error.takeBack')} /> : null}
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('parent.documents.error.load')}
        onRetry={refresh}
        empty={documents.length === 0 && handbook.length === 0}
        emptyTitle={t('parent.documents.empty')}
        emptyIcon={DocumentsTabIcon}
      >
        {todo.length > 0 ? <Section title={t('parent.documents.todo')}>{todo.map(card)}</Section> : null}
        {rest.length > 0 ? <Section title={t('parent.documents.done')}>{rest.map(card)}</Section> : null}
        {handbook.length > 0 ? (
          <Section title={t('parent.documents.handbook')}>
            <GlassCard padding="lg" contentStyle={styles.papers}>
              {handbook.map((item) => (
                <View key={item.id} style={styles.card}>
                  <Text style={styles.title}>{item.title}</Text>
                  <FileList files={[item.file]} />
                </View>
              ))}
            </GlassCard>
          </Section>
        ) : null}
      </AsyncState>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  card: { gap: spacing.sm },
  papers: { gap: spacing.md },
  title: { fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
  meta: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
}));

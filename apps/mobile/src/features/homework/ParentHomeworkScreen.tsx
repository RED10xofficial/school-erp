import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  listChildHomeworkMobile,
  markHomeworkMobile,
  type ChildHomework,
  type HomeworkMark,
} from '../../api/homework';
import { callAuthed, callConsentedList } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel, todayIsoLocal } from '../../lib/dates';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { FileList } from '../../ui/files/FileList';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { HomeworkTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';
import { StatusPill } from '../../ui/layout/StatusPill';
import { HomeworkNote } from './HomeworkNote';

/** F33 — the child's homework by due date; either guardian marks it seen or done. */
export function ParentHomeworkScreen({ studentId }: { studentId: string }) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const queryKey = parentKeys.homework(studentId);
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey,
    queryFn: () => callConsentedList<ChildHomework>(listChildHomeworkMobile),
  });

  const items = data?.items ?? [];
  const today = todayIsoLocal();
  const upcoming = items.filter((item) => item.due_on >= today);
  const past = items.filter((item) => item.due_on < today).reverse();

  async function mark(id: string, status: HomeworkMark) {
    setBusy(id);
    setFailed(false);
    try {
      await callAuthed((token) => markHomeworkMobile(token, id, status));
      await queryClient.invalidateQueries({ queryKey });
    } catch {
      setFailed(true);
    }
    setBusy(null);
  }

  function dueLabel(due: string) {
    if (due === today) return t('parent.homework.dueToday');
    return t('parent.homework.due', { date: formatDateLabel(due, i18n.language) });
  }

  function card(item: ChildHomework) {
    const about = `${item.subject_name}: ${item.title}`;
    const action = (status: HomeworkMark, label: string, variant: 'primary' | 'secondary') => (
      <GlassButton
        size="sm"
        variant={variant}
        onPress={() => void mark(item.id, status)}
        disabled={busy != null}
        accessibilityLabel={`${label}. ${about}`}
      >
        {label}
      </GlassButton>
    );
    return (
      <GlassCard key={item.id} padding="lg" contentStyle={styles.card}>
        <View style={styles.top}>
          <Text style={styles.subject}>{item.subject_name}</Text>
          {item.status ? (
            <StatusPill
              label={t(`parent.homework.status.${item.status}`)}
              tone={item.status === 'done' ? 'success' : 'info'}
            />
          ) : null}
        </View>
        <Text style={styles.title} accessibilityRole="header">
          {item.title}
        </Text>
        {item.details ? <Text style={styles.body}>{item.details}</Text> : null}
        <FileList files={item.files} />
        <Text style={styles.meta}>{dueLabel(item.due_on)}</Text>
        {item.missed ? <Notice tone="warning" message={t('parent.homework.missed')} /> : null}
        <View style={styles.actions}>
          {item.status === 'done' ? (
            action('seen', t('parent.homework.undo'), 'secondary')
          ) : (
            <>
              {action('done', t('parent.homework.markDone'), 'primary')}
              {item.status ? null : action('seen', t('parent.homework.markSeen'), 'secondary')}
            </>
          )}
        </View>
        <HomeworkNote
          homeworkId={item.id}
          about={about}
          note={item.note}
          onSaved={() => queryClient.invalidateQueries({ queryKey })}
        />
      </GlassCard>
    );
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('parent.homework.title')} subtitle={child.display_name} />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('parent.homework.error.load')}
        onRetry={refresh}
        frozen={data?.frozen}
        frozenMessage={t('parent.privacy.frozen')}
        empty={items.length === 0}
        emptyTitle={t('parent.homework.empty')}
        emptyIcon={HomeworkTabIcon}
      >
        {failed ? <Notice message={t('parent.homework.error.save')} /> : null}
        {upcoming.length > 0 ? (
          <Section title={t('parent.homework.upcoming')}>{upcoming.map(card)}</Section>
        ) : (
          <Notice tone="info" message={t('parent.homework.noneDue')} />
        )}
        {past.length > 0 ? <Section title={t('parent.homework.past')}>{past.map(card)}</Section> : null}
      </AsyncState>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  card: { gap: spacing.sm },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  subject: { flex: 1, fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.primaryAccent },
  title: { fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
  meta: { fontSize: typeScale.link, fontFamily: fonts.regular, color: colors.textMuted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
}));

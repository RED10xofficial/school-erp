import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { getChildDiaryMobile, type ChildDiary } from '../../api/diary';
import { callAuthed } from '../../api/http';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel } from '../../lib/dates';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassCard } from '../../ui/glass/GlassCard';
import { DiaryTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';

/** F55 — what to bring, and what the class did on each of the last days. */
export function ParentDiaryScreen({ studentId }: { studentId: string }) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: parentKeys.diary(studentId),
    queryFn: () => callAuthed<ChildDiary>(getChildDiaryMobile),
  });
  const { today = '', bring = [], days = [] } = data ?? {};
  const day = (iso: string) => {
    const label = formatDateLabel(iso, i18n.language);
    return iso === today ? t('diary.todayIs', { date: label }) : label;
  };
  const bringDays = [...new Set(bring.map((b) => b.date))];

  const line = (key: string, about: string, text: string, meta?: string) => (
    <View key={key} style={styles.line} accessible>
      <Text style={styles.subject}>{about}</Text>
      <Text style={styles.body}>{text}</Text>
      {meta ? <Text style={styles.meta}>{meta}</Text> : null}
    </View>
  );

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('diary.title')} subtitle={child.display_name} />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('diary.error.load')}
        onRetry={refresh}
        empty={bring.length === 0 && days.length === 0}
        emptyTitle={t('diary.empty')}
        emptyIcon={DiaryTabIcon}
      >
        {bringDays.length > 0 ? (
          <Section title={t('diary.bring')}>
            {bringDays.map((date) => (
              <GlassCard key={date} padding="lg" contentStyle={styles.card}>
                <Text style={styles.day} accessibilityRole="header">
                  {day(date)}
                </Text>
                {bring
                  .filter((b) => b.date === date)
                  .map((b, i) => line(`${i}`, b.subject_name ?? t('diary.fromClassTeacher'), b.text))}
              </GlassCard>
            ))}
          </Section>
        ) : null}
        {days.length > 0 ? (
          <Section title={t('diary.lastDays')}>
            {days.map(({ date, away, taught, homework }) => (
              <GlassCard key={date} padding="lg" contentStyle={styles.card}>
                <Text style={styles.day} accessibilityRole="header">
                  {day(date)}
                </Text>
                {away ? <Notice tone="info" message={t('diary.away')} /> : null}
                {taught.map((l, i) => line(`${i}`, l.subject_name ?? t('diary.fromClassTeacher'), l.text))}
                {homework.map((h) =>
                  line(
                    h.id,
                    t('diary.homework', { subject: h.subject_name }),
                    h.title,
                    t('parent.homework.due', { date: formatDateLabel(h.due_on, i18n.language) }),
                  ),
                )}
              </GlassCard>
            ))}
          </Section>
        ) : null}
      </AsyncState>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  card: { gap: spacing.sm },
  day: { fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  line: { gap: 2 },
  subject: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.primaryAccent },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
  meta: { fontSize: typeScale.link, fontFamily: fonts.regular, color: colors.textMuted },
}));

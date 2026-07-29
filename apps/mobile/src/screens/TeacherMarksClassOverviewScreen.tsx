import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassPanel } from '../components/GlassPanel';
import type { TeacherMarksClassOverview } from '../lib/api';
import { getTeacherMarksClassOverviewMobile } from '../lib/api';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type TeacherMarksClassOverviewScreenProps = {
  onBack: () => void;
};

export function TeacherMarksClassOverviewScreen({ onBack }: TeacherMarksClassOverviewScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<TeacherMarksClassOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    setForbidden(false);
    const token = await getSessionToken();
    if (!token) {
      setError(t('teacher.marks.error.load'));
      return false;
    }
    // AC-4: ClassTeacher read-only overview
    const result = await getTeacherMarksClassOverviewMobile(token);
    if (result.status === 403) {
      setForbidden(true);
      setData(null);
      return true;
    }
    if (!result.ok) {
      setError(t('teacher.marks.error.load'));
      return false;
    }
    setData(result.body as TeacherMarksClassOverview);
    return true;
  }, [t]);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);

  async function handleRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <View style={styles.root}>
      <Pressable
        onPress={onBack}
        style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
        accessibilityRole="button"
        accessibilityLabel={t('teacher.marks.back')}
        hitSlop={12}
      >
        <Text style={styles.back}>{t('teacher.marks.back')}</Text>
      </Pressable>

      <ScrollView
        contentContainerStyle={[
          glassScrollInsets({ tabBar: true, logout: false }),
          styles.scroll,
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} />
        }
      >
        <Text style={styles.title}>{t('teacher.marks.overviewTitle')}</Text>
        <View style={styles.banner}>
          <Text style={styles.bannerText}>{t('teacher.marks.overviewReadOnly')}</Text>
        </View>

        {loading ? (
          <ActivityIndicator
            color={colors.primary}
            accessibilityLabel={t('teacher.marks.loading')}
          />
        ) : forbidden ? (
          <Text style={styles.empty}>{t('teacher.marks.overviewForbidden')}</Text>
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : !data || data.students.length === 0 ? (
          <Text style={styles.empty}>{t('teacher.marks.overviewEmpty')}</Text>
        ) : (
          data.students.map((student) => (
            <GlassPanel key={student.student_id} style={styles.card}>
              <Text style={styles.name}>{student.display_name}</Text>
              {student.cells.map((cell) => {
                const subject =
                  data.subjects.find((s) => s.subject_id === cell.subject_id)?.subject_name ??
                  cell.subject_id;
                const published = cell.status === 'published';
                return (
                  <View key={`${student.student_id}-${cell.subject_id}`} style={styles.cell}>
                    <Text style={styles.subject}>{subject}</Text>
                    <Text
                      style={[
                        styles.cellMeta,
                        published ? styles.published : styles.draft,
                      ]}
                    >
                      {published
                        ? cell.score == null
                          ? t('teacher.marks.published')
                          : String(cell.score)
                        : t('teacher.marks.draft')}
                    </Text>
                  </View>
                );
              })}
            </GlassPanel>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: touch.comfort,
    minWidth: touch.min,
    justifyContent: 'center',
    zIndex: 2,
  },
  back: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryOnDark,
  },
  scroll: { gap: spacing.md },
  title: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  banner: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.warningOnDarkBg,
  },
  bannerText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.warningOnDark,
  },
  card: { padding: spacing.md, gap: spacing.sm },
  name: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  cell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: touch.min,
  },
  subject: {
    flex: 1,
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.profileSheetText,
  },
  cellMeta: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    fontVariant: ['tabular-nums'],
  },
  draft: { color: colors.warningOnDark },
  published: { color: colors.successOnDark },
  empty: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
  },
  error: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.errorOnDark,
  },
});

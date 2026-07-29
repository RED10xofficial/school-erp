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
import type { LinkedContactMarkDetail, LinkedContactMarksSubjectRow } from '../lib/api';
import {
  getLinkedContactMarkDetailMobile,
  listLinkedContactMarksMobile,
} from '../lib/api';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentMarksScreenProps = {
  onBack: () => void;
};

export function ParentMarksScreen({ onBack }: ParentMarksScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [subjects, setSubjects] = useState<LinkedContactMarksSubjectRow[]>([]);
  const [detail, setDetail] = useState<LinkedContactMarkDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frozen, setFrozen] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    setFrozen(false);
    setDetail(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('parent.marks.error.load'));
      return false;
    }
    // AC-2 / AC-7: published-only; freeze → 403
    const result = await listLinkedContactMarksMobile(token);
    if (result.status === 403) {
      setFrozen(true);
      setSubjects([]);
      return true;
    }
    if (!result.ok) {
      setError(t('parent.marks.error.load'));
      return false;
    }
    const page = result.body as { subjects?: LinkedContactMarksSubjectRow[] };
    setSubjects(page.subjects ?? []);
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

  async function openDetail(subjectId: string, status: LinkedContactMarksSubjectRow['status']) {
    if (status !== 'published') return;
    setError(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('parent.marks.error.load'));
      return;
    }
    const result = await getLinkedContactMarkDetailMobile(token, subjectId);
    if (result.status === 403 || result.status === 404) {
      // AC-2: drafts must not surface
      setError(t('parent.marks.notPublished'));
      setDetail(null);
      return;
    }
    if (!result.ok) {
      setError(t('parent.marks.error.load'));
      return;
    }
    setDetail(result.body as LinkedContactMarkDetail);
  }

  return (
    <View style={styles.root}>
      <Pressable
        onPress={onBack}
        style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
        accessibilityRole="button"
        accessibilityLabel={t('parent.marks.back')}
        hitSlop={12}
      >
        <Text style={styles.back}>{t('parent.marks.back')}</Text>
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
        <Text style={styles.title}>{t('parent.marks.title')}</Text>

        {loading ? (
          <ActivityIndicator
            color={colors.primary}
            accessibilityLabel={t('parent.marks.loading')}
          />
        ) : frozen ? (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>{t('parent.marks.frozen')}</Text>
          </View>
        ) : error && subjects.length === 0 ? (
          <Text style={styles.error}>{error}</Text>
        ) : subjects.length === 0 ? (
          <Text style={styles.empty}>{t('parent.marks.empty')}</Text>
        ) : (
          subjects.map((row) => {
            const published = row.status === 'published';
            return (
              <Pressable
                key={row.subject_id}
                onPress={() => void openDetail(row.subject_id, row.status)}
                disabled={!published}
                accessibilityRole={published ? 'button' : undefined}
                accessibilityLabel={row.subject_name}
              >
                <GlassPanel style={styles.row}>
                  <View style={styles.rowText}>
                    <Text style={styles.rowLabel}>{row.subject_name}</Text>
                    {/* AC-6: published vs not */}
                    <Text style={published ? styles.score : styles.pending}>
                      {published
                        ? row.score == null
                          ? t('parent.marks.published')
                          : String(row.score)
                        : t('parent.marks.notPublished')}
                    </Text>
                  </View>
                  {published ? <Text style={styles.chevron}>›</Text> : null}
                </GlassPanel>
              </Pressable>
            );
          })
        )}

        {detail ? (
          <GlassPanel style={styles.detail}>
            <Text style={styles.detailTitle}>{detail.subject_name}</Text>
            <Text style={styles.score}>
              {detail.score == null ? t('parent.marks.published') : String(detail.score)}
            </Text>
            {detail.feedback ? (
              <Text style={styles.feedback}>{detail.feedback}</Text>
            ) : null}
            <Text style={styles.meta}>
              {t('parent.marks.publishedAt', {
                date: new Date(detail.published_at).toLocaleDateString(),
              })}
            </Text>
          </GlassPanel>
        ) : null}

        {error && subjects.length > 0 ? <Text style={styles.error}>{error}</Text> : null}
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    minHeight: touch.comfort,
    gap: spacing.sm,
  },
  rowText: { flex: 1, gap: spacing.sm },
  rowLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  score: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.successOnDark,
    fontVariant: ['tabular-nums'],
  },
  pending: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
  },
  chevron: {
    fontSize: typeScale.title,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
  },
  detail: { padding: spacing.md, gap: spacing.sm },
  detailTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  feedback: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.profileSheetText,
  },
  meta: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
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

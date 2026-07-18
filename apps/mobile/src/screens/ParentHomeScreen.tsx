import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { DashboardShell } from '../lib/api';
import { getDashboardMobile } from '../lib/api';
import { getSessionToken } from '../lib/session';
import { colors, radius, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

const SECTION_KEYS: Record<string, string> = {
  overall_score: 'parent.dashboard.score',
  attendance: 'parent.dashboard.attendance',
  timetable: 'parent.dashboard.timetable',
  quick_links: 'parent.dashboard.quickLinks',
};

export function ParentHomeScreen() {
  const { t } = useTranslation();
  const [data, setData] = useState<DashboardShell | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('parent.error.load'));
      setLoading(false);
      return;
    }
    const result = await getDashboardMobile(token);
    if (!result.ok) {
      setError(t('parent.error.load'));
      setLoading(false);
      return;
    }
    setData(result.body as DashboardShell);
    setLoading(false);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (error || !data) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error ?? t('parent.error.load')}</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      {/* AC 5: dashboard shell placeholders until F6/F9 */}
      {data.sections.map((section) => (
        <View key={section.id} style={styles.card}>
          <Text style={styles.cardTitle}>
            {SECTION_KEYS[section.id] ? t(SECTION_KEYS[section.id]) : section.title}
          </Text>
          <Text style={styles.placeholder}>{section.placeholder}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: spacing.md, paddingBottom: spacing.lg },
  card: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  placeholder: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  error: { fontSize: typeScale.link, color: colors.error, textAlign: 'center' },
});

import { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import { GlassPrimaryButton } from '../components/GlassPrimaryButton';
import { SkeletonList } from '../components/SkeletonBlock';
import { useCachedFetch } from '../hooks/useCachedFetch';
import type { LeaveApplication } from '../lib/api';
import {
  deleteLinkedContactLeaveApplicationMobile,
  listLinkedContactLeaveApplicationsMobile,
} from '../lib/api';
import { formatDateLabel } from '../lib/dates';
import { parentCacheKey } from '../lib/screen-cache';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, glass, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentLeaveListScreenProps = {
  studentId?: string;
  active?: boolean;
  onBack?: () => void;
  onApply: () => void;
  onEdit: (application: LeaveApplication) => void;
};

function statusStyle(status: LeaveApplication['status']) {
  if (status === 'approved') {
    return { badge: styles.badgeApproved, text: colors.success };
  }
  if (status === 'rejected') {
    return { badge: styles.badgeRejected, text: colors.error };
  }
  return { badge: styles.badgePending, text: colors.warning };
}

export function ParentLeaveListScreen({
  studentId,
  active = true,
  onBack,
  onApply,
  onEdit,
}: ParentLeaveListScreenProps) {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetcher = useCallback(async (): Promise<{ frozen: boolean; items: LeaveApplication[] }> => {
    const token = await getSessionToken();
    if (!token) throw new Error('auth');
    const result = await listLinkedContactLeaveApplicationsMobile(token);
    if (result.status === 403) return { frozen: true, items: [] };
    if (!result.ok) throw new Error('load');
    const page = result.body as { data: LeaveApplication[] };
    return { frozen: false, items: page.data ?? [] };
  }, []);

  const { data, loading, refreshing, refresh, setData } = useCachedFetch({
    cacheKey: parentCacheKey('leave', studentId),
    fetcher,
    active,
    enabled: Boolean(studentId),
  });

  const frozen = data?.frozen ?? false;
  const rows = data?.items ?? [];

  function confirmDelete(row: LeaveApplication) {
    Alert.alert(t('parent.leave.delete.title'), t('parent.leave.delete.message'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('parent.leave.delete.confirm'),
        style: 'destructive',
        onPress: () => void deleteRow(row),
      },
    ]);
  }

  async function deleteRow(row: LeaveApplication) {
    const token = await getSessionToken();
    if (!token) return;
    setBusyId(row.id);
    const result = await deleteLinkedContactLeaveApplicationMobile(token, row.id);
    setBusyId(null);
    if (result.status === 409) {
      setError(t('parent.leave.error.notPending'));
      return;
    }
    if (!result.ok) {
      setError(t('parent.leave.error.delete'));
      return;
    }
    setData((prev) => ({
      frozen: prev?.frozen ?? false,
      items: (prev?.items ?? []).filter((item) => item.id !== row.id),
    }));
  }

  const listInsets = glassScrollInsets({ tabBar: true, logout: false });

  return (
    <View style={styles.root}>
      {onBack ? (
        <GlassPressable
          haptic="light"
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('parent.leave.back')}
          style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
        >
          <Text style={styles.backLabel}>‹ {t('parent.leave.back')}</Text>
        </GlassPressable>
      ) : null}

      <FlatList
        data={rows}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[listInsets, styles.listContent]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.title}>{t('parent.leave.listTitle')}</Text>
            {error ? (
              <View style={styles.errorBox} accessibilityLiveRegion="polite">
                <Text style={styles.errorText}>
                  {frozen ? t('parent.leave.error.frozen') : error}
                </Text>
              </View>
            ) : null}
            <GlassPrimaryButton onPress={onApply} accessibilityLabel={t('parent.leave.newApplication')}>
              {t('parent.leave.newApplication')}
            </GlassPrimaryButton>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <SkeletonList count={3} />
          ) : (
            <Text style={styles.empty}>{t('parent.leave.empty')}</Text>
          )
        }
        renderItem={({ item }) => {
          const status = statusStyle(item.status);
          const pending = item.status === 'pending';
          return (
            <GlassPanel style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.dates}>
                  {formatDateLabel(item.start_date, i18n.language)} →{' '}
                  {formatDateLabel(item.end_date, i18n.language)}
                </Text>
                <View style={[styles.badge, status.badge]}>
                  <Text style={[styles.badgeLabel, { color: status.text }]}>
                    {t(`parent.leave.status.${item.status}`)}
                  </Text>
                </View>
              </View>
              <Text style={styles.reason}>{item.reason}</Text>
              {pending ? (
                <View style={styles.actions}>
                  <GlassPressable
                    haptic="light"
                    onPress={() => onEdit(item)}
                    disabled={busyId === item.id}
                    accessibilityRole="button"
                    accessibilityLabel={t('parent.leave.edit')}
                    style={styles.actionWrap}
                  >
                    <View style={styles.secondaryBtn}>
                      <Text style={styles.secondaryLabel}>{t('parent.leave.edit')}</Text>
                    </View>
                  </GlassPressable>
                  <GlassPressable
                    haptic="medium"
                    onPress={() => confirmDelete(item)}
                    disabled={busyId === item.id}
                    accessibilityRole="button"
                    accessibilityLabel={t('parent.leave.delete.confirm')}
                    style={styles.actionWrap}
                  >
                    <View style={styles.deleteBtn}>
                      <Text style={styles.deleteLabel}>{t('parent.leave.delete.confirm')}</Text>
                    </View>
                  </GlassPressable>
                </View>
              ) : null}
            </GlassPanel>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: touch.min,
    justifyContent: 'center',
  },
  backLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
  },
  listContent: { gap: spacing.md, flexGrow: 1 },
  header: { gap: spacing.lg, marginBottom: spacing.md },
  title: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  errorBox: {
    backgroundColor: colors.errorMuted,
    borderColor: colors.error,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    alignSelf: 'stretch',
  },
  errorText: {
    color: colors.error,
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
  },
  loader: { marginTop: spacing.xl },
  empty: {
    color: colors.textMuted,
    fontSize: typeScale.input,
    textAlign: 'center',
    marginTop: spacing.xl,
    paddingHorizontal: spacing.md,
  },
  card: { padding: spacing.lg, gap: spacing.sm },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  dates: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: typeScale.input,
    color: colors.text,
    lineHeight: 22,
  },
  badge: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
  },
  badgePending: { backgroundColor: colors.warningMuted },
  badgeApproved: { backgroundColor: colors.successMuted },
  badgeRejected: { backgroundColor: colors.errorMuted },
  badgeLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption,
  },
  reason: {
    fontFamily: fonts.regular,
    fontSize: typeScale.input,
    color: colors.textMuted,
    lineHeight: 22,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  actionWrap: { flex: 1 },
  secondaryBtn: {
    minHeight: touch.comfort,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  secondaryLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.button,
    color: colors.text,
  },
  deleteBtn: {
    minHeight: touch.comfort,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.error,
    backgroundColor: colors.errorMuted,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  deleteLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.button,
    color: colors.error,
  },
});

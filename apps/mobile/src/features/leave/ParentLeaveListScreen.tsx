import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { callConsentedList } from '../../api/http';
import {
  deleteLinkedContactLeaveApplicationMobile,
  listLinkedContactLeaveApplicationsMobile,
  type LeaveApplication,
} from '../../api/leave';
import { queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel } from '../../lib/dates';
import { getSessionToken } from '../../lib/session';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import type { Tone } from '../../theme/tones';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { FileList } from '../../ui/files/FileList';
import { GlassButton } from '../../ui/glass/GlassButton';
import { LeaveTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { StatusPill } from '../../ui/layout/StatusPill';
import { leaveDates } from './leave-dates';

type LeaveList = { frozen: boolean; items: LeaveApplication[] };

const STATUS_TONE: Record<LeaveApplication['status'], Tone> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

type ParentLeaveListScreenProps = {
  studentId: string;
  onBack?: () => void;
  onApply: () => void;
  onEdit: (application: LeaveApplication) => void;
  onCertificates: (application: LeaveApplication) => void;
};

/** The active child's leave applications; pending ones can be edited or withdrawn. */
export function ParentLeaveListScreen({ studentId, onBack, onApply, onEdit, onCertificates }: ParentLeaveListScreenProps) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: parentKeys.leave(studentId),
    queryFn: () => callConsentedList<LeaveApplication>(listLinkedContactLeaveApplicationsMobile),
  });
  const rows = data?.items ?? [];

  function confirmDelete(row: LeaveApplication) {
    Alert.alert(t('parent.leave.delete.title'), t('parent.leave.delete.message'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('parent.leave.delete.confirm'), style: 'destructive', onPress: () => void deleteRow(row) },
    ]);
  }

  async function deleteRow(row: LeaveApplication) {
    const token = await getSessionToken();
    if (!token) return;
    setActionError(null);
    setBusyId(row.id);
    const result = await deleteLinkedContactLeaveApplicationMobile(token, row.id);
    setBusyId(null);
    if (!result.ok) {
      setActionError(result.status === 409 ? t('parent.leave.error.notPending') : t('parent.leave.error.delete'));
      return;
    }
    queryClient.setQueryData<LeaveList>(
      parentKeys.leave(studentId),
      (prev) => prev && { ...prev, items: prev.items.filter((item) => item.id !== row.id) },
    );
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader
        title={t('parent.leave.listTitle')}
        subtitle={child.display_name}
        onBack={onBack}
        backLabel={t('parent.leave.back')}
      />
      {data?.frozen ? null : (
        <GlassButton onPress={onApply} accessibilityLabel={t('parent.leave.newApplication')}>
          {t('parent.leave.newApplication')}
        </GlassButton>
      )}
      {actionError ? <Notice message={actionError} /> : null}
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('parent.leave.error.load')}
        onRetry={refresh}
        frozen={data?.frozen}
        frozenMessage={t('parent.leave.error.frozen')}
        empty={rows.length === 0}
        emptyTitle={t('parent.leave.empty')}
        emptyIcon={LeaveTabIcon}
      >
        <ListGroup inset={false}>
          {rows.map((row) => (
            <ListRow
              key={row.id}
              title={leaveDates(row, t, i18n.language)}
              subtitle={row.reason}
              trailing={<StatusPill label={t(`parent.leave.status.${row.status}`)} tone={STATUS_TONE[row.status]} />}
            >
              {row.certificates.length > 0 ? (
                <View style={styles.certificates}>
                  <FileList files={row.certificates} />
                  <Text style={styles.until}>
                    {t('leave.certificate.until', { date: formatDateLabel(row.certificates_until!, i18n.language) })}
                  </Text>
                </View>
              ) : null}
              {row.can_change_certificates ? (
                <View style={styles.actions}>
                  <GlassButton size="sm" variant="secondary" disabled={busyId === row.id} onPress={() => onCertificates(row)}>
                    {t(row.certificates.length > 0 ? 'leave.certificate.change' : 'leave.certificate.add')}
                  </GlassButton>
                </View>
              ) : null}
              {row.status === 'pending' ? (
                <View style={styles.actions}>
                  <GlassButton size="sm" variant="secondary" disabled={busyId === row.id} onPress={() => onEdit(row)}>
                    {t('parent.leave.edit')}
                  </GlassButton>
                  <GlassButton
                    size="sm"
                    variant="danger"
                    loading={busyId === row.id}
                    onPress={() => confirmDelete(row)}
                  >
                    {t('parent.leave.delete.confirm')}
                  </GlassButton>
                </View>
              ) : null}
            </ListRow>
          ))}
        </ListGroup>
      </AsyncState>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  certificates: { gap: spacing.sm, marginTop: spacing.sm },
  until: { fontSize: typeScale.caption, fontFamily: fonts.regular, color: colors.textMuted },
}));

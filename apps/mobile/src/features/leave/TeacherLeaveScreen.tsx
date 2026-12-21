import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { callConsentedList } from '../../api/http';
import {
  decideTeacherLeaveApplicationMobile,
  listTeacherLeaveApplicationsMobile,
  type LeaveApplication,
} from '../../api/leave';
import { queryClient } from '../../api/query-client';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel } from '../../lib/dates';
import { getSessionToken } from '../../lib/session';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing } from '../../theme/tokens';
import { GlassButton } from '../../ui/glass/GlassButton';
import { LeaveTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';

type LeaveQueue = { frozen: boolean; items: LeaveApplication[] };

/** Class teacher's queue of pending leave applications to approve or reject. */
export function TeacherLeaveScreen({ onBack }: { onBack?: () => void }) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: teacherKeys.leave(),
    queryFn: () => callConsentedList<LeaveApplication>(listTeacherLeaveApplicationsMobile),
  });
  const rows = data?.items ?? [];

  async function decide(row: LeaveApplication, decision: 'approve' | 'reject') {
    const token = await getSessionToken();
    if (!token) return;
    setActionError(null);
    setBusyId(row.id);
    const result = await decideTeacherLeaveApplicationMobile(token, row.id, decision);
    setBusyId(null);
    if (!result.ok) {
      setActionError(t('teacher.leave.error.decide'));
      return;
    }
    queryClient.setQueryData<LeaveQueue>(
      teacherKeys.leave(),
      (prev) => prev && { ...prev, items: prev.items.filter((item) => item.id !== row.id) },
    );
  }

  const dates = (row: LeaveApplication) =>
    `${formatDateLabel(row.start_date, i18n.language)} – ${formatDateLabel(row.end_date, i18n.language)}`;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('teacher.leave.title')} onBack={onBack} backLabel={t('teacher.leave.back')} />
      {actionError ? <Notice message={actionError} /> : null}
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('teacher.leave.error.load')}
        onRetry={refresh}
        frozen={data?.frozen}
        frozenMessage={t('teacher.leave.notClassTeacher')}
        empty={rows.length === 0}
        emptyTitle={t('teacher.leave.empty')}
        emptyIcon={LeaveTabIcon}
      >
        <ListGroup inset={false}>
          {rows.map((row) => (
            <ListRow
              key={row.id}
              title={row.student_display_name}
              subtitle={`${dates(row)}\n${row.reason}`}
              meta={`${row.class_name} · ${row.division_name}`}
            >
              <View style={styles.actions}>
                <GlassButton
                  size="sm"
                  variant="secondary"
                  disabled={busyId === row.id}
                  onPress={() => void decide(row, 'reject')}
                  style={styles.action}
                >
                  {t('teacher.leave.reject')}
                </GlassButton>
                <GlassButton
                  size="sm"
                  loading={busyId === row.id}
                  onPress={() => void decide(row, 'approve')}
                  style={styles.action}
                >
                  {t('teacher.leave.approve')}
                </GlassButton>
              </View>
            </ListRow>
          ))}
        </ListGroup>
      </AsyncState>
    </Screen>
  );
}

const useStyles = createThemedStyles(() => ({
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  action: { flex: 1 },
}));

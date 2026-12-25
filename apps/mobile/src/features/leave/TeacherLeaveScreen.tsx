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
import { getSessionToken } from '../../lib/session';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing } from '../../theme/tokens';
import { FileList } from '../../ui/files/FileList';
import { GlassButton } from '../../ui/glass/GlassButton';
import { LeaveTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { SegmentedControl } from '../../ui/layout/SegmentedControl';
import { StatusPill } from '../../ui/layout/StatusPill';
import { leaveDates } from './leave-dates';

type LeaveQueue = { frozen: boolean; items: LeaveApplication[] };

/** The class teacher's leave applications: to answer, and those of the past weeks with their certificates (F49). */
export function TeacherLeaveScreen({ onBack }: { onBack?: () => void }) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const [status, setStatus] = useState<'pending' | 'recent'>('pending');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: teacherKeys.leave(status),
    queryFn: () => callConsentedList<LeaveApplication>((token) => listTeacherLeaveApplicationsMobile(token, status)),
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
      teacherKeys.leave('pending'),
      (prev) => prev && { ...prev, items: prev.items.filter((item) => item.id !== row.id) },
    );
    void queryClient.invalidateQueries({ queryKey: teacherKeys.leave('recent') });
  }

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('teacher.leave.title')} onBack={onBack} backLabel={t('teacher.leave.back')} />
      <SegmentedControl
        options={(['pending', 'recent'] as const).map((value) => ({ value, label: t(`teacher.leave.tab.${value}`) }))}
        value={status}
        onChange={setStatus}
      />
      {actionError ? <Notice message={actionError} /> : null}
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('teacher.leave.error.load')}
        onRetry={refresh}
        frozen={data?.frozen}
        frozenMessage={t('teacher.leave.notClassTeacher')}
        empty={rows.length === 0}
        emptyTitle={t(status === 'pending' ? 'teacher.leave.empty' : 'teacher.leave.emptyRecent')}
        emptyIcon={LeaveTabIcon}
      >
        <ListGroup inset={false}>
          {rows.map((row) => (
            <ListRow
              key={row.id}
              title={row.student_display_name}
              subtitle={`${leaveDates(row, t, i18n.language)}\n${row.reason}`}
              meta={`${row.class_name} · ${row.division_name}`}
              trailing={
                row.status === 'pending' ? undefined : (
                  <StatusPill
                    label={t(`parent.leave.status.${row.status}`)}
                    tone={row.status === 'approved' ? 'success' : 'danger'}
                  />
                )
              }
            >
              {row.certificates.length > 0 ? (
                <View style={styles.certificates}>
                  <FileList files={row.certificates} />
                </View>
              ) : null}
              {row.status === 'pending' ? (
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
              ) : null}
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
  certificates: { marginTop: spacing.sm },
}));

import { useTranslation } from 'react-i18next';

import type { AttendanceStatus } from '../../api/attendance';
import type { Tone } from '../../theme/tones';
import { GlassButton } from '../../ui/glass/GlassButton';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { StatusPill } from '../../ui/layout/StatusPill';
import { useCoverClass } from './useStaffLeave';

const TONE: Record<AttendanceStatus, Tone> = {
  present: 'success',
  absent: 'danger',
  leave: 'info',
  unmarked: 'neutral',
};

type Props = {
  divisionId: string;
  onBack: () => void;
  onTakeAttendance: (date: string) => void;
};

/** F40 — the children of a class covered today, with today's attendance. */
export function CoverClassScreen({ divisionId, onBack, onTakeAttendance }: Props) {
  const { t } = useTranslation();
  const { data, loading, refreshing, error, refresh } = useCoverClass(divisionId);

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={data?.class_label ?? t('teacher.covers.title')} onBack={onBack} />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('teacher.covers.classError')}
        onRetry={refresh}
        empty={data?.students.length === 0}
        emptyTitle={t('teacher.covers.noStudents')}
      >
        {data ? (
          <>
            <Notice tone="info" message={t('teacher.covers.onlyToday')} />
            {data.register ? (
              <GlassButton onPress={() => onTakeAttendance(data.today)}>{t('teacher.covers.attendance')}</GlassButton>
            ) : null}
            <ListGroup inset={false}>
              {data.students.map((s) => (
                <ListRow
                  key={s.student_id}
                  title={s.name}
                  meta={
                    [
                      s.late_at && t('attendance.lateAt', { time: s.late_at }),
                      s.half_leave && t(`attendance.halfLeave.${s.half_leave}`),
                    ]
                      .filter(Boolean)
                      .join(' · ') || undefined
                  }
                  trailing={<StatusPill tone={TONE[s.status]} label={t(`teacher.attendance.status.${s.status}`)} />}
                />
              ))}
            </ListGroup>
          </>
        ) : null}
      </AsyncState>
    </Screen>
  );
}

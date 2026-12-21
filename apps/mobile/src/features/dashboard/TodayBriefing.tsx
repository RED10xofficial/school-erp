import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { DashboardBriefing } from '../../api/parent';
import { createThemedStyles } from '../../theme/createThemedStyles';
import type { Tone } from '../../theme/tones';
import { type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { IconTile } from '../../ui/layout/IconTile';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Section } from '../../ui/layout/Section';
import { StatusPill } from '../../ui/layout/StatusPill';
import { PersonCheckIcon, TrophyIcon } from './DashboardIcons';

const ATTENDANCE_TONE: Record<DashboardBriefing['today_attendance'], Tone> = {
  present: 'success',
  absent: 'danger',
  leave: 'warning',
  unmarked: 'neutral',
};

type TodayBriefingProps = {
  briefing: DashboardBriefing;
  onOpenAttendance?: () => void;
  onOpenMarks?: () => void;
};

/** "Today's snapshot": attendance mark and latest exam total, each a shortcut to its detail. */
export function TodayBriefing({ briefing, onOpenAttendance, onOpenMarks }: TodayBriefingProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const status = briefing.today_attendance;
  const exam = briefing.latest_exam;

  return (
    <Section title={t('parent.dashboard.greeting')}>
      <ListGroup>
        <ListRow
          title={t('parent.dashboard.attendanceToday')}
          leading={<IconTile Icon={PersonCheckIcon} />}
          trailing={<StatusPill label={t(`parent.dashboard.status.${status}`)} tone={ATTENDANCE_TONE[status]} />}
          onPress={onOpenAttendance}
        />
        <ListRow
          title={t('parent.dashboard.latestExam')}
          subtitle={exam?.label}
          leading={<IconTile Icon={TrophyIcon} />}
          trailing={<Text style={styles.value}>{exam ? exam.total : t('parent.dashboard.placeholderScore')}</Text>}
          onPress={onOpenMarks}
        />
      </ListGroup>
    </Section>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  value: { fontSize: typeScale.title, fontFamily: fonts.semibold, color: colors.text, fontVariant: ['tabular-nums'] },
}));

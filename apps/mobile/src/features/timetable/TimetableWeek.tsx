import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Lesson, Timetable } from '../../api/timetable';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { TimetableTabIcon } from '../../ui/icons/TabIcons';
import { EmptyState } from '../../ui/layout/EmptyState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Section } from '../../ui/layout/Section';
import { SegmentedControl } from '../../ui/layout/SegmentedControl';
import { firstDayToShow, isoWeekday, weekdayName } from './weekdays';

type TimetableWeekProps = {
  timetable: Timetable;
  /** Second line of a lesson: its teacher for parents, its class for teachers. */
  detail: (lesson: Lesson) => string | undefined;
};

/** F34 — one day of the week at a time, opening on today or the next school day. */
export function TimetableWeek({ timetable, detail }: TimetableWeekProps) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const { days, lessons } = timetable;
  const today = isoWeekday(new Date());
  const [chosen, setChosen] = useState<number | null>(null);
  const day = chosen !== null && days.includes(chosen) ? chosen : firstDayToShow(days, today);
  const rows = lessons.filter((lesson) => lesson.day === day);
  const name = weekdayName(day, i18n.language, 'long');

  return (
    <>
      <SegmentedControl
        options={days.map((d) => ({ value: String(d), label: weekdayName(d, i18n.language, 'short') }))}
        value={String(day)}
        onChange={(value) => setChosen(Number(value))}
      />
      <Section title={day === today ? t('timetable.today', { day: name }) : name}>
        {rows.length === 0 ? (
          <EmptyState title={t('timetable.noLessons')} Icon={TimetableTabIcon} />
        ) : (
          <ListGroup inset={false}>
            {rows.map((lesson) => (
              <ListRow
                key={`${lesson.start}-${lesson.subject_name}-${lesson.class_name}-${lesson.division_name}`}
                title={lesson.subject_name}
                subtitle={detail(lesson)}
                leading={
                  <View style={styles.time}>
                    <Text style={styles.start}>{lesson.start}</Text>
                    <Text style={styles.end}>{lesson.end}</Text>
                  </View>
                }
              />
            ))}
          </ListGroup>
        )}
      </Section>
    </>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  time: { minWidth: 52, gap: 2 },
  start: { fontSize: typeScale.body, fontFamily: fonts.semibold, color: colors.primaryAccent },
  end: { fontSize: typeScale.caption, fontFamily: fonts.regular, color: colors.textMuted },
}));

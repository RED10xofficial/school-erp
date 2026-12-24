import { useTranslation } from 'react-i18next';

import type { ExamDates, ExamRow } from '../../api/exams';
import { formatDateLabel } from '../../lib/dates';
import { Notice } from '../../ui/layout/Notice';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Section } from '../../ui/layout/Section';
import { StatusPill } from '../../ui/layout/StatusPill';

type Props = {
  exams: ExamDates | null | undefined;
  error: boolean;
  /** Teachers see the class of each row, and which are theirs. */
  forTeacher?: boolean;
};

/** F37 — dates of the coming exams, above the weekly timetable. Nothing when there are none. */
export function ExamDatesSection({ exams, error, forTeacher = false }: Props) {
  const { t, i18n } = useTranslation();
  if (error) return <Notice message={t('exams.error')} />;

  function pill(row: ExamRow) {
    if (row.date === exams!.today) return <StatusPill label={t('exams.today')} tone="warning" />;
    if (row.date < exams!.today) return <StatusPill label={t('exams.over')} />;
    return row.mine ? <StatusPill label={t('exams.yours')} tone="info" /> : undefined;
  }

  return (exams?.data ?? []).map((exam) => (
    <Section key={exam.exam_id} title={exam.name}>
      <ListGroup inset={false}>
        {exam.rows.map((row) => (
          <ListRow
            key={`${row.class_id}-${row.date}-${row.start}`}
            title={forTeacher ? `${row.subject_name}, ${row.class_name}` : row.subject_name}
            subtitle={`${formatDateLabel(row.date, i18n.language)}, ${row.start}–${row.end}`}
            meta={row.note || undefined}
            trailing={pill(row)}
          />
        ))}
      </ListGroup>
    </Section>
  ));
}

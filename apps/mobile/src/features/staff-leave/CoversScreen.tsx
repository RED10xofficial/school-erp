import { useTranslation } from 'react-i18next';

import type { Cover } from '../../api/staff-leave';
import { formatDateLabel } from '../../lib/dates';
import { CoverTabIcon } from '../../ui/icons/TabIcons';
import { GlassButton } from '../../ui/glass/GlassButton';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';
import { byDate, classesOf } from './covers';
import { useCovers } from './useStaffLeave';

/** F40 — lessons this teacher takes for teachers on leave. A class opens only on the day itself. */
export function CoversScreen({ onOpenClass }: { onOpenClass: (divisionId: string) => void }) {
  const { t, i18n } = useTranslation();
  const { data, loading, refreshing, error, refresh } = useCovers();
  const title = (c: Cover) =>
    c.kind === 'register' ? t('teacher.covers.register') : `${c.start}–${c.end}  ${c.subject_name}`;

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('teacher.covers.title')} />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('teacher.covers.error')}
        onRetry={refresh}
        empty={data?.data.length === 0}
        emptyTitle={t('teacher.covers.empty')}
        emptyIcon={CoverTabIcon}
      >
        {byDate(data?.data ?? []).map(({ date, rows }) => {
          const isToday = date === data?.today;
          const label = formatDateLabel(date, i18n.language);
          return (
            <Section key={date} title={isToday ? t('timetable.today', { day: label }) : label}>
              <ListGroup inset={false}>
                {rows.map((c) => (
                  <ListRow
                    key={c.key}
                    title={title(c)}
                    subtitle={c.class_label}
                    meta={t('teacher.covers.insteadOf', { name: c.absent_name })}
                  />
                ))}
              </ListGroup>
              {isToday
                ? classesOf(rows).map((k) => (
                    <GlassButton key={k.division_id} variant="secondary" onPress={() => onOpenClass(k.division_id)}>
                      {t('teacher.covers.open', { class: k.class_label })}
                    </GlassButton>
                  ))
                : null}
            </Section>
          );
        })}
      </AsyncState>
    </Screen>
  );
}

import { Platform, RefreshControl } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { CalendarEvent } from '../../api/calendar';
import { todayIsoLocal } from '../../lib/dates';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { useAppTheme } from '../../theme/ThemeProvider';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { ParentCalendarSkeleton } from '../../ui/ParentScreenSkeletons';
import { AddToCalendarButton } from './AddToCalendarButton';
import { EventNews } from './EventNews';
import { EventQuestionBox } from './EventQuestionBox';
import { MobileMonthCalendar } from './MobileMonthCalendar';
import { daysEntry } from './phone-calendar';
import { useChildCalendar } from './useChildCalendar';

type ParentCalendarScreenProps = {
  studentId: string;
  onBack?: () => void;
  onAnswer: (event: CalendarEvent) => void;
};

/** School calendar (holidays, events) visible to the active child's family. */
export function ParentCalendarScreen({ studentId, onBack, onAnswer }: ParentCalendarScreenProps) {
  const { t, i18n } = useTranslation();
  const { colors } = useAppTheme();
  const child = useSelectedChild();
  const locale = i18n.language === 'ml' ? 'ml-IN' : 'en-GB';

  const { data: items, loading, refreshing, error, refresh } = useChildCalendar(studentId);

  const header = (
    <ScreenHeader
      title={t('parent.calendar.title')}
      subtitle={child.display_name}
      onBack={onBack}
      backLabel={t('parent.calendar.back')}
    />
  );

  if (loading || error) {
    return (
      <Screen refreshing={refreshing} onRefresh={refresh}>
        {header}
        <AsyncState
          loading={loading}
          error={error}
          errorMessage={t('parent.calendar.error.load')}
          onRetry={refresh}
          skeleton={<ParentCalendarSkeleton />}
        >
          {null}
        </AsyncState>
      </Screen>
    );
  }

  return (
    <MobileMonthCalendar
      header={
        <>
          {header}
          <EventNews studentId={studentId} onAnswer={onAnswer} />
        </>
      }
      renderExtra={(event) => (
        <>
          <EventQuestionBox event={event} onAnswer={onAnswer} />
          {event.cancelled || event.instance_end < todayIsoLocal() ? null : (
            <AddToCalendarButton
              entry={daysEntry(
                { title: event.title, notes: event.body, from: event.instance_start, to: event.instance_end },
                Platform.OS,
              )}
            />
          )}
        </>
      )}
      events={items ?? []}
      locale={locale}
      dayEmptyMessage={t('parent.calendar.dayEmpty')}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.primaryAccent}
          colors={[colors.primaryAccent]}
        />
      }
    />
  );
}

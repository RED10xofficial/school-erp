import { useMemo, type ReactNode } from 'react';
import { SectionList, Text, View, type SectionListProps } from 'react-native';

import { CalendarEventCard } from './CalendarEventCard';
import type { CalendarEvent } from '../../api/calendar';

import { groupEventsByMonth } from './calendar-display';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { createThemedStyles } from '../../theme/createThemedStyles';

type GroupedProps = {
  events: CalendarEvent[];
  locale: string;
  emptyMessage: string;
  renderExtra?: (event: CalendarEvent) => ReactNode;
};

function GroupedEvents({ events, locale, emptyMessage, renderExtra }: GroupedProps) {
  const styles = useStyles();
  const sections = useMemo(() => groupEventsByMonth(events, locale), [events, locale]);

  if (sections.length === 0) {
    return <Text style={styles.empty}>{emptyMessage}</Text>;
  }

  return (
    <View style={styles.grouped}>
      {sections.map((section) => (
        <View key={section.key} style={styles.group}>
          <Text style={styles.sectionTitle}>{section.label}</Text>
          {section.data.map((item) => (
            <CalendarEventCard key={item.id} event={item} locale={locale}>
              {renderExtra?.(item)}
            </CalendarEventCard>
          ))}
        </View>
      ))}
    </View>
  );
}

type CalendarEventsSectionListProps = {
  events: CalendarEvent[];
  locale: string;
  emptyMessage: string;
  listHeaderComponent?: SectionListProps<CalendarEvent>['ListHeaderComponent'];
  refreshControl?: SectionListProps<CalendarEvent>['refreshControl'];
}

export function CalendarEventsGroupedList(props: GroupedProps) {
  return <GroupedEvents {...props} />;
}

export function CalendarEventsSectionList({
  events,
  locale,
  emptyMessage,
  listHeaderComponent,
  refreshControl,
}: CalendarEventsSectionListProps) {
  const styles = useStyles();
  const sections = useMemo(() => groupEventsByMonth(events, locale), [events, locale]);

  if (sections.length === 0) {
    return (
      <View style={styles.emptyWrap}>
        {listHeaderComponent ? <View>{listHeaderComponent as React.ReactElement}</View> : null}
        <Text style={styles.empty}>{emptyMessage}</Text>
      </View>
    );
  }

  return (
    <SectionList
      sections={sections}
      keyExtractor={(item) => item.id}
      refreshControl={refreshControl}
      ListHeaderComponent={listHeaderComponent}
      renderSectionHeader={({ section }) => (
        <Text style={styles.sectionTitle}>{section.label}</Text>
      )}
      renderItem={({ item }) => <CalendarEventCard event={item} locale={locale} />}
      SectionSeparatorComponent={() => <View style={styles.separator} />}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={styles.listContent}
    />
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  grouped: { gap: spacing.sm },
  group: { gap: spacing.sm },
  listContent: { gap: spacing.sm, paddingBottom: spacing.lg },
  sectionTitle: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.input,
    color: colors.text,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  separator: { height: spacing.sm },
  emptyWrap: { gap: spacing.md },
  empty: {
    color: colors.textMuted,
    fontFamily: fonts.regular,
    textAlign: 'center',
    marginTop: spacing.lg,
  },
}));

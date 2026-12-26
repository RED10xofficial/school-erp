import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from '@react-navigation/native';
import type { ComponentType } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { callAuthed } from '../../api/http';
import { getChildTodayMobile, type ChildToday } from '../../api/inbox';
import { parentKeys } from '../../api/query-keys';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import {
  AnnouncementsTabIcon,
  BusTabIcon,
  CalendarTabIcon,
  ChevronRightIcon,
  DiaryTabIcon,
  DocumentsTabIcon,
  FeesTabIcon,
  HomeworkTabIcon,
  MeetingsTabIcon,
} from '../../ui/icons/TabIcons';
import { SkeletonBlock } from '../../ui/SkeletonBlock';
import { dashboardTones } from './dashboard-theme';
import { DashboardCard, DashboardCardTitle } from './DashboardCard';
import { shortDay, todayRows, type TodayTarget } from './today-rows';

const ICONS: Record<TodayTarget, ComponentType<{ color: string; size?: number }>> = {
  Inbox: AnnouncementsTabIcon,
  Diary: DiaryTabIcon,
  Homework: HomeworkTabIcon,
  Bus: BusTabIcon,
  Calendar: CalendarTabIcon,
  Meetings: MeetingsTabIcon,
  Documents: DocumentsTabIcon,
  Fees: FeesTabIcon,
};

type Props = { studentId: string; onOpen: (target: TodayTarget) => void };

/** F48 — what to bring, homework, bus, events, meetings, documents and fees for today and the coming days. */
export function TodayCard({ studentId, onOpen }: Props) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const theme = useAppTheme();
  const tones = dashboardTones(theme);
  const focused = useIsFocused();
  const { data, isError, refetch } = useQuery({
    queryKey: parentKeys.today(studentId),
    queryFn: () => callAuthed<ChildToday>(getChildTodayMobile),
    // The tab stays open in the background; coming back to it loads what is out of date.
    subscribed: focused,
  });
  const rows = data ? todayRows(data, t, i18n.language) : [];

  return (
    <DashboardCard>
      <DashboardCardTitle
        trailing={data ? <Text style={styles.date}>{shortDay(data.today, i18n.language)}</Text> : null}
      >
        {t('parent.today.title')}
      </DashboardCardTitle>
      {!data && !isError ? (
        <View style={styles.loading}>
          <SkeletonBlock height={16} width="70%" />
          <SkeletonBlock height={16} width="50%" />
        </View>
      ) : null}
      {!data && isError ? (
        <GlassPressable onPress={() => void refetch()} accessibilityRole="button" style={styles.row}>
          <Text style={styles.title}>{t('parent.today.error')}</Text>
        </GlassPressable>
      ) : null}
      {data && rows.length === 0 ? <Text style={styles.lines}>{t('parent.today.empty')}</Text> : null}
      {rows.map((row, index) => {
        const Icon = ICONS[row.target];
        return (
          <GlassPressable
            key={row.target}
            style={[styles.row, index > 0 && styles.rule]}
            onPress={() => onOpen(row.target)}
            accessibilityRole="button"
            accessibilityLabel={[row.title, ...row.lines].join(', ')}
          >
            <Icon color={row.urgent ? theme.colors.errorText : tones.accent} size={24} />
            <View style={styles.text}>
              <Text style={[styles.title, row.urgent && styles.urgent]}>{row.title}</Text>
              {row.lines.map((line, i) => (
                <Text key={i} style={styles.lines}>
                  {line}
                </Text>
              ))}
            </View>
            <ChevronRightIcon color={tones.inkSoft} size={18} />
          </GlassPressable>
        );
      })}
    </DashboardCard>
  );
}

const useStyles = createThemedStyles((theme) => {
  const tones = dashboardTones(theme);
  return {
    date: { fontSize: 14, fontFamily: fonts.regular, color: tones.inkSoft },
    loading: { gap: 10 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
    rule: { borderTopWidth: 1, borderTopColor: tones.rule, paddingTop: 12 },
    text: { flex: 1, gap: 2 },
    title: { fontSize: 15, lineHeight: 21, fontFamily: fonts.semibold, color: tones.ink },
    urgent: { color: theme.colors.errorText },
    lines: { fontSize: 14, lineHeight: 20, fontFamily: fonts.regular, color: tones.inkSoft },
  };
});

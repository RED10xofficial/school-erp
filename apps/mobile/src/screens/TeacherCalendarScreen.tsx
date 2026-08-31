import { useCallback, useEffect, useState } from 'react';

import {

  ActivityIndicator,

  Alert,

  FlatList,

  RefreshControl,

  StyleSheet,

  Text,

  TextInput,

  View,

} from 'react-native';

import { useTranslation } from 'react-i18next';

import { useSafeAreaInsets } from 'react-native-safe-area-context';



import { CalendarEventsGroupedList } from '../components/CalendarEventsSectionList';

import { GlassPanel } from '../components/GlassPanel';

import { GlassPressable } from '../components/GlassPressable';

import { GlassPrimaryButton } from '../components/GlassPrimaryButton';

import { GlassSurface } from '../components/GlassSurface';

import { MobileDatePickerField } from '../components/MobileDatePickerField';

import type { CalendarEvent, TeacherCalendarNote } from '../lib/api';

import {

  createTeacherCalendarNoteMobile,

  deleteTeacherCalendarNoteMobile,

  listTeacherCalendarEventsMobile,

  listTeacherCalendarNotesMobile,

} from '../lib/api';

import { formatDateLabel, todayIsoLocal } from '../lib/dates';

import { getSessionToken } from '../lib/session';

import { glassScrollInsets } from '../theme/glassInsets';

import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';

import { fonts } from '../theme/typography';



type TeacherCalendarScreenProps = {
  onBack?: () => void;
};



function OfficialEventsBlock({

  events,

  locale,

}: {

  events: CalendarEvent[];

  locale: string;

}) {

  const { t } = useTranslation();



  return (

    <View style={styles.officialBlock}>

      <Text style={styles.sectionTitle}>{t('teacher.calendar.section.official')}</Text>

      <CalendarEventsGroupedList

        events={events}

        locale={locale}

        emptyMessage={t('teacher.calendar.empty.official')}

      />

    </View>

  );

}



export function TeacherCalendarScreen({ onBack }: TeacherCalendarScreenProps) {

  const { t, i18n } = useTranslation();

  const insets = useSafeAreaInsets();

  const locale = i18n.language === 'ml' ? 'ml-IN' : 'en-GB';

  const [events, setEvents] = useState<CalendarEvent[]>([]);

  const [notes, setNotes] = useState<TeacherCalendarNote[]>([]);

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const [noteDate, setNoteDate] = useState(todayIsoLocal());

  const [noteText, setNoteText] = useState('');

  const [busy, setBusy] = useState(false);



  const load = useCallback(async () => {

    setError(null);

    const token = await getSessionToken();

    if (!token) {

      setError(t('teacher.calendar.error.load'));

      return;

    }

    const [eventsRes, notesRes] = await Promise.all([

      listTeacherCalendarEventsMobile(token),

      listTeacherCalendarNotesMobile(token),

    ]);

    if (!eventsRes.ok || !notesRes.ok) {

      setError(t('teacher.calendar.error.load'));

      return;

    }

    setEvents((eventsRes.body as { data: CalendarEvent[] }).data ?? []);

    setNotes((notesRes.body as { data: TeacherCalendarNote[] }).data ?? []);

  }, [t]);



  useEffect(() => {

    void load().finally(() => setLoading(false));

  }, [load]);



  async function handleRefresh() {

    setRefreshing(true);

    await load();

    setRefreshing(false);

  }



  async function saveNote() {

    const token = await getSessionToken();

    if (!token || !noteText.trim()) return;

    setBusy(true);

    const result = await createTeacherCalendarNoteMobile(token, { date: noteDate, note: noteText.trim() });

    setBusy(false);

    if (!result.ok) {

      setError(t('teacher.calendar.error.note'));

      return;

    }

    setNoteText('');

    await load();

  }



  function confirmDelete(note: TeacherCalendarNote) {

    Alert.alert(t('teacher.calendar.note.delete.title'), t('teacher.calendar.note.delete.message'), [

      { text: t('common.cancel'), style: 'cancel' },

      {

        text: t('teacher.calendar.note.delete.confirm'),

        style: 'destructive',

        onPress: () => void deleteNote(note),

      },

    ]);

  }



  async function deleteNote(note: TeacherCalendarNote) {

    const token = await getSessionToken();

    if (!token) return;

    setBusy(true);

    const result = await deleteTeacherCalendarNoteMobile(token, note.id);

    setBusy(false);

    if (!result.ok) {

      setError(t('teacher.calendar.error.note'));

      return;

    }

    await load();

  }



  return (

    <View style={styles.root}>

      {onBack ? (
        <GlassPressable
          haptic="light"
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('teacher.calendar.back')}
          style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
        >
          <Text style={styles.backLabel}>‹ {t('teacher.calendar.back')}</Text>
        </GlassPressable>
      ) : null}



      {loading ? (

        <ActivityIndicator color={colors.primaryBrand} style={styles.loader} />

      ) : (

        <FlatList

          data={notes}

          keyExtractor={(item) => item.id}

          contentContainerStyle={glassScrollInsets({ tabBar: true, logout: false })}

          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void handleRefresh()}
              tintColor={colors.primaryAccent}
              colors={[colors.primaryAccent]}
            />
          }

          ListHeaderComponent={

            <View style={[styles.header, !onBack && { paddingTop: insets.top + spacing.md }]}>

              <Text style={styles.title}>{t('teacher.calendar.title')}</Text>



              {error ? (
                <GlassPanel style={styles.banner} accessibilityLiveRegion="polite">
                  <Text style={styles.errorText}>{error}</Text>
                </GlassPanel>
              ) : null}



              <OfficialEventsBlock events={events} locale={locale} />



              <Text style={styles.sectionTitle}>{t('teacher.calendar.section.private')}</Text>

              <GlassPanel style={styles.compose}>

                <MobileDatePickerField

                  label={t('teacher.calendar.field.date')}

                  value={noteDate}

                  onChange={setNoteDate}

                  accessibilityLabel={t('teacher.calendar.field.date')}

                />

                <View style={styles.fieldGroup}>

                  <Text style={styles.label}>{t('teacher.calendar.field.note')}</Text>

                  <GlassSurface

                    variant="field"

                    borderRadius={radius.lg}

                    liquid={false}

                    tinted={false}

                    style={styles.noteSurface}

                  >

                    <TextInput

                      style={styles.noteInput}

                      value={noteText}

                      onChangeText={setNoteText}

                      placeholder={t('teacher.calendar.field.note')}

                      placeholderTextColor={colors.fieldPlaceholder}

                      multiline

                      textAlignVertical="top"

                      accessibilityLabel={t('teacher.calendar.field.note')}

                    />

                  </GlassSurface>

                </View>

                <GlassPrimaryButton

                  onPress={() => void saveNote()}

                  disabled={busy || !noteText.trim()}

                  loading={busy}

                >

                  {t('teacher.calendar.action.addNote')}

                </GlassPrimaryButton>

              </GlassPanel>

            </View>

          }

          ListEmptyComponent={

            !loading ? <Text style={styles.emptyInline}>{t('teacher.calendar.empty.notes')}</Text> : null

          }

          renderItem={({ item }) => (

            <GlassPanel style={styles.card}>

              <View style={styles.noteRow}>

                <View style={styles.noteBody}>

                  <Text style={styles.eventMeta}>{formatDateLabel(item.date, locale)}</Text>

                  <Text style={styles.eventBody}>{item.note}</Text>

                </View>

                <GlassPressable

                  haptic="light"

                  onPress={() => confirmDelete(item)}

                  accessibilityRole="button"

                  accessibilityLabel={t('teacher.calendar.note.delete.confirm')}

                >

                  <Text style={styles.delete}>{t('teacher.calendar.note.delete.confirm')}</Text>

                </GlassPressable>

              </View>

            </GlassPanel>

          )}

        />

      )}

    </View>

  );

}



const styles = StyleSheet.create({

  root: { flex: 1 },

  backRow: {

    paddingHorizontal: spacing.md,

    paddingBottom: spacing.sm,

    minHeight: touch.min,

    justifyContent: 'center',

  },

  backLabel: {

    fontSize: typeScale.input,

    fontFamily: fonts.semibold,

    color: colors.primaryBrand,

  },

  header: { gap: spacing.lg, marginBottom: spacing.md },

  title: {

    fontFamily: fonts.semibold,

    fontSize: typeScale.display,

    color: colors.text,

  },

  loader: { marginTop: spacing.lg },

  banner: { padding: spacing.md },
  errorText: {
    color: colors.error,
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    textAlign: 'center',
  },

  officialBlock: { gap: spacing.sm },

  sectionTitle: {

    fontFamily: fonts.semibold,

    fontSize: typeScale.input,

    color: colors.text,

  },

  emptyInline: {

    color: colors.textMuted,

    fontFamily: fonts.regular,

    fontSize: typeScale.input,

    textAlign: 'center',

    marginTop: spacing.md,

  },

  card: { padding: spacing.lg, gap: spacing.sm, marginBottom: spacing.sm },

  eventMeta: { fontFamily: fonts.regular, fontSize: typeScale.caption, color: colors.textMuted },

  eventBody: { fontFamily: fonts.regular, fontSize: typeScale.input, color: colors.text, lineHeight: 22 },

  compose: { padding: spacing.lg, gap: spacing.lg },

  fieldGroup: { gap: spacing.sm },

  label: {

    fontFamily: fonts.semibold,

    color: colors.primaryBrand,

    fontSize: typeScale.link,

  },

  noteSurface: { minHeight: 96 },

  noteInput: {

    flex: 1,

    fontSize: typeScale.input,

    fontFamily: fonts.regular,

    color: colors.text,

    paddingHorizontal: spacing.md,

    paddingVertical: spacing.sm + 4,

    minHeight: 96,

    paddingTop: spacing.md,

  },

  noteRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },

  noteBody: { flex: 1, gap: spacing.sm },

  delete: { color: colors.error, fontFamily: fonts.semibold, fontSize: typeScale.caption },

});


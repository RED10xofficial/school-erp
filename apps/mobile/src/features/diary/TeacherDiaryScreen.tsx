import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  getTeacherDiaryMobile,
  saveDiaryMobile,
  type DiaryEntry,
  type DiaryKind,
  type DiaryPlace,
  type TeacherDiary,
} from '../../api/diary';
import { ApiError, callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel, isoToLocalDate } from '../../lib/dates';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';
import { MobileDatePickerField } from '../../ui/MobileDatePickerField';
import { placeClass } from './TeacherDiaryClassesScreen';

const KNOWN_ERRORS = ['BAD_DATE', 'NO_SCHOOL', 'NOT_ASSIGNED'];

/** F55 — what was done in the lesson, and what the children need to bring. */
export function TeacherDiaryScreen({ place, onBack }: { place: DiaryPlace; onBack: () => void }) {
  const { t } = useTranslation();
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: teacherKeys.diaryPlace(place.id),
    queryFn: () => callAuthed<TeacherDiary>((token) => getTeacherDiaryMobile(token, place.id)),
  });

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader
        title={place.subject_name ?? t('diary.wholeClass')}
        subtitle={placeClass(place)}
        onBack={onBack}
      />
      <AsyncState loading={loading} error={error} errorMessage={t('diary.error.load')} onRetry={refresh}>
        {data ? (
          <>
            <EntrySection
              placeId={place.id}
              kind="taught"
              entries={data.taught}
              firstDate={data.today}
              from={data.first_day}
              to={data.today}
            />
            <EntrySection
              placeId={place.id}
              kind="bring"
              entries={data.bring}
              firstDate={data.next_school_day}
              from={data.tomorrow}
              to={data.last_day}
            />
          </>
        ) : null}
      </AsyncState>
    </Screen>
  );
}

type SectionProps = {
  placeId: string;
  kind: DiaryKind;
  entries: DiaryEntry[];
  /** The day that is chosen at first. */
  firstDate: string;
  from: string;
  to: string;
};

function EntrySection({ placeId, kind, entries, firstDate, from, to }: SectionProps) {
  const { t, i18n } = useTranslation();
  const savedFor = (day: string) => entries.find((e) => e.date === day)?.text ?? '';
  const [date, setDate] = useState(firstDate);
  const [text, setText] = useState(savedFor(firstDate));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const saved = savedFor(date);
  const changed = text.trim() !== saved;
  const removes = changed && !text.trim();

  function pickDate(next: string) {
    // Words already typed stay: often the day is chosen last.
    if (!changed) setText(savedFor(next));
    setDate(next);
    setMessage(null);
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      await callAuthed((token) => saveDiaryMobile(token, placeId, { kind, date, text: text.trim() }));
      await queryClient.invalidateQueries({ queryKey: teacherKeys.diary() });
      setText(text.trim());
      setMessage({ tone: 'success', text: t(removes ? 'diary.removed' : 'diary.saved') });
    } catch (e) {
      const code = e instanceof ApiError && KNOWN_ERRORS.includes(e.code) ? e.code : 'save';
      setMessage({ tone: 'danger', text: t(`diary.error.${code}`) });
    }
    setBusy(false);
  }

  return (
    <Section title={t(`diary.${kind}`)}>
      <MobileDatePickerField
        label={t('diary.day')}
        accessibilityLabel={`${t(`diary.${kind}`)}. ${t('diary.day')}`}
        value={date}
        onChange={pickDate}
        minimumDate={isoToLocalDate(from)}
        maximumDate={isoToLocalDate(to)}
      />
      <TextField
        label={t(`diary.field.${kind}`)}
        hint={t(`diary.hint.${kind}`)}
        value={text}
        onChangeText={(next) => {
          setText(next);
          setMessage(null);
        }}
        maxLength={500}
        multiline
        minHeight={kind === 'taught' ? 100 : 72}
      />
      {changed && !removes && saved ? <Notice tone="info" message={t('diary.replaces', { text: saved })} /> : null}
      {message ? <Notice tone={message.tone} message={message.text} /> : null}
      <GlassButton
        variant={removes ? 'danger' : 'primary'}
        onPress={() => void save()}
        loading={busy}
        disabled={busy || !changed}
        accessibilityLabel={`${t(removes ? 'diary.remove' : 'diary.save')}. ${t(`diary.${kind}`)}`}
      >
        {t(removes ? 'diary.remove' : 'diary.save')}
      </GlassButton>
      {entries.length > 0 ? (
        <ListGroup inset={false}>
          {entries.map((entry) => (
            <ListRow
              key={entry.date}
              title={formatDateLabel(entry.date, i18n.language)}
              subtitle={entry.text}
              subtitleLines={2}
              onPress={() => {
                setDate(entry.date);
                setText(entry.text);
                setMessage(null);
              }}
              accessibilityLabel={`${t('diary.edit')}. ${formatDateLabel(entry.date, i18n.language)}. ${entry.text}`}
            />
          ))}
        </ListGroup>
      ) : null}
    </Section>
  );
}

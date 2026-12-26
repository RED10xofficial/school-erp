import { useState } from 'react';
import { Alert, Switch } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  deleteHomeworkMobile,
  saveHomeworkMobile,
  type HomeworkClass,
  type SavedHomework,
} from '../../api/homework';
import { ApiError, callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { teacherKeys } from '../../api/query-keys';
import { isoToLocalDate, localDateToIso } from '../../lib/dates';
import { useAppTheme } from '../../theme/ThemeProvider';
import { TextField } from '../../ui/form/TextField';
import { AttachmentsField } from '../../ui/files/AttachmentsField';
import { useAttachments } from '../../ui/files/useAttachments';
import { GlassButton } from '../../ui/glass/GlassButton';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { MobileDatePickerField } from '../../ui/MobileDatePickerField';
import { classLabel } from './TeacherHomeworkClassesScreen';

const KNOWN_ERRORS = ['BAD_DUE_DATE', 'NOT_ASSIGNED', 'NOT_FOUND'];

function daysFromNow(days: number): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
}

/** F33 — set homework, or change or remove it. */
export function TeacherHomeworkFormScreen({
  klass,
  homework,
  onDone,
  onRemoved,
}: {
  klass: HomeworkClass;
  homework?: SavedHomework;
  onDone: () => void;
  /** Its own page is gone too, so not back to there. */
  onRemoved: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const [title, setTitle] = useState(homework?.title ?? '');
  const [details, setDetails] = useState(homework?.details ?? '');
  const [dueOn, setDueOn] = useState(homework?.due_on ?? localDateToIso(daysFromNow(1)));
  const [handIn, setHandIn] = useState(homework?.hand_in ?? false);
  const attachments = useAttachments(homework?.files);
  const [busy, setBusy] = useState<'save' | 'remove' | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Old homework keeps its own date selectable.
  const today = daysFromNow(0);
  const original = homework ? isoToLocalDate(homework.due_on) : today;

  async function run(kind: 'save' | 'remove', work: () => Promise<unknown>) {
    setBusy(kind);
    setError(null);
    try {
      await work();
      await queryClient.invalidateQueries({ queryKey: teacherKeys.homework(klass.assignment_id) });
      if (kind === 'remove') onRemoved();
      else onDone();
    } catch (e) {
      const code = e instanceof ApiError && KNOWN_ERRORS.includes(e.code) ? e.code : 'save';
      setError(t(`teacher.homework.error.${code}`));
      setBusy(null);
    }
  }

  function save() {
    if (!title.trim()) {
      setError(t('teacher.homework.error.title'));
      return;
    }
    const input = {
      title: title.trim(),
      details: details.trim(),
      due_on: dueOn,
      file_ids: attachments.files.map((file) => file.id),
      hand_in: handIn,
    };
    void run('save', () =>
      callAuthed((token) => saveHomeworkMobile(token, klass.assignment_id, input, homework?.id)),
    );
  }

  function confirmRemove(id: string) {
    Alert.alert(t('teacher.homework.remove.title'), t('teacher.homework.remove.body'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('teacher.homework.remove.confirm'),
        style: 'destructive',
        onPress: () =>
          void run('remove', () => callAuthed((token) => deleteHomeworkMobile(token, klass.assignment_id, id))),
      },
    ]);
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader
        title={t(homework ? 'teacher.homework.edit' : 'teacher.homework.add')}
        subtitle={`${klass.subject_name}, ${classLabel(klass)}`}
        onBack={onDone}
      />
      <TextField
        label={t('teacher.homework.field.title')}
        value={title}
        onChangeText={(text) => {
          setTitle(text);
          setError(null);
        }}
        maxLength={120}
      />
      <TextField
        label={t('teacher.homework.field.details')}
        value={details}
        onChangeText={setDetails}
        maxLength={2000}
        multiline
        minHeight={120}
      />
      <MobileDatePickerField
        label={t('teacher.homework.field.due')}
        value={dueOn}
        onChange={(iso) => {
          setDueOn(iso);
          setError(null);
        }}
        minimumDate={original < today ? original : today}
        maximumDate={daysFromNow(180)}
      />
      <AttachmentsField attachments={attachments} assignmentId={klass.assignment_id} />
      <ListGroup inset={false}>
        <ListRow
          title={t('teacher.homework.handIn')}
          subtitle={t('teacher.homework.handIn.hint')}
          trailing={
            <Switch
              value={handIn}
              onValueChange={setHandIn}
              trackColor={{ true: colors.primaryAccent }}
              accessibilityLabel={t('teacher.homework.handIn')}
            />
          }
        />
      </ListGroup>
      {error ? <Notice message={error} /> : null}
      <GlassButton onPress={save} loading={busy === 'save'} disabled={busy != null || attachments.adding}>
        {t(homework ? 'teacher.homework.save' : 'teacher.homework.post')}
      </GlassButton>
      {homework ? (
        <GlassButton
          variant="danger"
          onPress={() => confirmRemove(homework.id)}
          loading={busy === 'remove'}
          disabled={busy != null}
        >
          {t('teacher.homework.remove.confirm')}
        </GlassButton>
      ) : null}
    </Screen>
  );
}

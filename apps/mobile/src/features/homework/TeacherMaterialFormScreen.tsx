import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { addMaterialMobile, type HomeworkClass } from '../../api/homework';
import { ApiError, callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { teacherKeys } from '../../api/query-keys';
import { AttachmentsField } from '../../ui/files/AttachmentsField';
import { useAttachments } from '../../ui/files/useAttachments';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { classLabel } from './TeacherHomeworkClassesScreen';

/** F59 — share notes or a worksheet with one class. */
export function TeacherMaterialFormScreen({ klass, onDone }: { klass: HomeworkClass; onDone: () => void }) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const attachments = useAttachments();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function share() {
    if (!title.trim()) {
      setError('teacher.homework.error.title');
      return;
    }
    setBusy(true);
    setError(null);
    const input = { title: title.trim(), note: note.trim(), file_ids: attachments.files.map((file) => file.id) };
    try {
      await callAuthed((token) => addMaterialMobile(token, klass.assignment_id, input));
      await queryClient.invalidateQueries({ queryKey: teacherKeys.materials(klass.assignment_id) });
      onDone();
    } catch (e) {
      const full = e instanceof ApiError && e.code === 'TOO_MANY';
      setError(full ? 'teacher.materials.error.full' : 'teacher.homework.error.save');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader
        title={t('teacher.materials.add')}
        subtitle={`${klass.subject_name}, ${classLabel(klass)}`}
        onBack={onDone}
      />
      <TextField label={t('teacher.homework.field.title')} value={title} onChangeText={setTitle} maxLength={120} />
      <TextField
        label={t('teacher.homework.field.details')}
        value={note}
        onChangeText={setNote}
        maxLength={500}
        multiline
        minHeight={96}
      />
      <AttachmentsField attachments={attachments} assignmentId={klass.assignment_id} />
      <Notice tone="info" message={t('teacher.materials.who')} />
      {error ? <Notice message={t(error)} /> : null}
      <GlassButton
        onPress={() => void share()}
        loading={busy}
        disabled={busy || attachments.adding || attachments.files.length === 0}
      >
        {t('teacher.materials.share')}
      </GlassButton>
    </Screen>
  );
}

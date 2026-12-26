import { FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DatePickerField } from '../components/DatePickerField';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect, FieldSelectItem } from '../components/FieldSelect';
import { Input } from '../components/Input';
import { SidePanel } from '../components/SidePanel';
import { StudentSearchField } from '../components/StudentSearchField';
import { useValidatedForm } from '../hooks/useValidatedForm';
import { DOCUMENT_TYPES, documentError, documentsApi, KEEP_CHOICES, type Audience, type DocumentType } from '../lib/documents-api';
import { rosterApi, type ClassWithDivisions, type StudentAdmin } from '../lib/roster-api';
import { FeePanelFooter } from './FeePanelFooter';

const AUDIENCES = ['all', 'class', 'division', 'student'] as const;

/** F57 — asks one child, a class or everyone for a document. */
export function DocumentAskPanel({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [classes, setClasses] = useState<ClassWithDivisions[]>([]);
  const [students, setStudents] = useState<StudentAdmin[]>([]);
  const [audience, setAudience] = useState<Audience['kind']>('division');
  const [target, setTarget] = useState('');
  const [type, setType] = useState<DocumentType | ''>('');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [dueOn, setDueOn] = useState('');
  const [keep, setKeep] = useState<string>('12');
  const [saving, setSaving] = useState(false);

  const { setFormError } = validation;
  useEffect(() => {
    void Promise.all([rosterApi.listClasses(), rosterApi.listStudents()]).then(([c, s]) => {
      if (c.ok) setClasses(c.body.items);
      if (s.ok) setStudents(s.body.items.filter((row) => row.status === 'active'));
      if (!c.ok || !s.ok) setFormError(t('admin.documents.error.load'));
    });
  }, [setFormError, t]);

  const chosen = (): Audience =>
    audience === 'class'
      ? { kind: 'class', class_id: target }
      : audience === 'division'
        ? { kind: 'division', division_id: target }
        : audience === 'student'
          ? { kind: 'student', student_id: target }
          : { kind: 'all' };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    const required = t('form.validation.required');
    const errors: Record<string, string> = {};
    if (audience !== 'all' && !target) errors.target = required;
    if (!type) errors.type = required;
    if (type === 'other' && !title.trim()) errors.title = required;
    if (Object.keys(errors).length > 0 || !type) return validation.applyFieldErrors(errors);
    setSaving(true);
    const res = await documentsApi.ask({
      audience: chosen(),
      type,
      title: type === 'other' ? title.trim() : '',
      note: note.trim(),
      due_on: dueOn || null,
      keep_months: keep === 'leave' ? null : Number(keep),
    });
    setSaving(false);
    if (res.ok) onSaved();
    else validation.setFormError(t(documentError(res.body.error?.code)));
  }

  return (
    <SidePanel
      title={t('admin.documents.ask')}
      onClose={onClose}
      footer={<FeePanelFooter onClose={onClose} formId="document-ask-form" saving={saving} label={t('admin.documents.ask.send')} />}
    >
      <form id="document-ask-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <FieldSelect
          label={t('admin.documents.field.audience')}
          value={audience}
          onChange={(value) => {
            setAudience(value as Audience['kind']);
            setTarget('');
          }}
        >
          {AUDIENCES.map((kind) => (
            <FieldSelectItem key={kind} value={kind}>
              {t(`admin.documents.audience.${kind}`)}
            </FieldSelectItem>
          ))}
        </FieldSelect>
        {audience === 'class' || audience === 'division' ? (
          <FieldSelect
            key={audience}
            label={t(`admin.documents.field.${audience}`)}
            value={target}
            onChange={setTarget}
            error={validation.fieldError('target')}
            options={
              audience === 'class'
                ? classes.map((c) => ({ value: c.id, label: c.name }))
                : classes.flatMap((c) => c.divisions.map((d) => ({ value: d.id, label: `${c.name} · ${d.name}` })))
            }
          />
        ) : null}
        {audience === 'student' ? (
          <StudentSearchField
            id="document-student"
            label={t('admin.pickups.col.child')}
            students={students}
            classes={classes}
            value={target}
            onChange={setTarget}
            error={validation.fieldError('target')}
          />
        ) : null}
        <FieldSelect
          label={t('admin.documents.col.document')}
          value={type}
          onChange={(value) => setType(value as DocumentType)}
          error={validation.fieldError('type')}
        >
          {DOCUMENT_TYPES.map((value) => (
            <FieldSelectItem key={value} value={value}>
              {t(`documents.type.${value}`)}
            </FieldSelectItem>
          ))}
        </FieldSelect>
        {type === 'other' ? (
          <Input
            label={t('admin.documents.field.title')}
            value={title}
            maxLength={80}
            onChange={(e) => setTitle(e.target.value)}
            error={validation.fieldError('title')}
            required
          />
        ) : null}
        <Input
          label={t('admin.documents.field.note')}
          hint={t('admin.documents.field.noteHint')}
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
        />
        <DatePickerField label={t('admin.documents.field.due')} value={dueOn} onChange={setDueOn} />
        <FieldSelect label={t('admin.documents.field.keep')} value={keep} onChange={setKeep}>
          {KEEP_CHOICES.map((value) => (
            <FieldSelectItem key={value} value={value}>
              {t(`admin.documents.keep.${value}`)}
            </FieldSelectItem>
          ))}
        </FieldSelect>
        <p className="text-sm text-muted-foreground">{t('admin.documents.privacy')}</p>
      </form>
    </SidePanel>
  );
}

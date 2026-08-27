import { FormEvent, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { StudentSearchField } from '../components/StudentSearchField';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { FieldLabel } from '../components/FieldLabel';
import { cn } from '@/lib/utils';
import {
  announcementsApi,
  type AdminAnnouncementSummary,
  type AdminAudience,
} from '../lib/announcements-api';
import type { AnnounceComposePreset } from '../lib/announcements-display';
import { apiErrorMessage, type ClassWithDivisions, type StudentAdmin, type Teacher } from '../lib/roster-api';
import { useValidatedForm } from '../hooks/useValidatedForm';

const AUDIENCES: AdminAudience[] = [
  'school',
  'class',
  'division',
  'student',
  'all_teachers',
  'teacher',
];

type AnnouncementsComposePanelProps = {
  classes: ClassWithDivisions[];
  students: StudentAdmin[];
  teachers: Teacher[];
  inReplyTo: AdminAnnouncementSummary | null;
  preset?: AnnounceComposePreset | null;
  onClose: () => void;
  onPublished: (message: string) => void;
};

export function AnnouncementsComposePanel({
  classes,
  students,
  teachers,
  inReplyTo,
  preset,
  onClose,
  onPublished,
}: AnnouncementsComposePanelProps) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [audience, setAudience] = useState<AdminAudience>(
    inReplyTo?.audience ?? preset?.audience ?? 'school',
  );
  const [classId, setClassId] = useState(inReplyTo?.class_id ?? '');
  const [divisionId, setDivisionId] = useState(inReplyTo?.division_id ?? '');
  const [studentId, setStudentId] = useState(inReplyTo?.student_id ?? '');
  const [teacherId, setTeacherId] = useState(inReplyTo?.teacher_id ?? '');
  const [title, setTitle] = useState(
    inReplyTo ? t('admin.announce.correctionTitle', { title: inReplyTo.title }) : preset?.title ?? '',
  );
  const [body, setBody] = useState(preset?.body ?? '');
  const [submitting, setSubmitting] = useState(false);

  const divisions = useMemo(
    () => classes.find((c) => c.id === classId)?.divisions ?? [],
    [classId, classes],
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    validation.clear();
    const rules = [
      { key: 'title', value: title.trim(), message: t('admin.announce.error.titleRequired') },
      { key: 'body', value: body.trim(), message: t('admin.announce.error.bodyRequired') },
    ];
    if (!inReplyTo) {
      if (audience === 'class' || audience === 'division') {
        rules.push({ key: 'classId', value: classId, message: t('admin.announce.error.classRequired') });
      }
      if (audience === 'division') {
        rules.push({ key: 'divisionId', value: divisionId, message: t('admin.announce.error.divisionRequired') });
      }
      if (audience === 'student') {
        rules.push({ key: 'studentId', value: studentId, message: t('admin.announce.error.studentRequired') });
      }
      if (audience === 'teacher') {
        rules.push({ key: 'teacherId', value: teacherId, message: t('admin.announce.error.teacherRequired') });
      }
    }
    if (!validation.validateFields(rules)) return;

    setSubmitting(true);
    const effectiveAudience = inReplyTo?.audience ?? audience;
    const payload = {
      title: title.trim(),
      body: body.trim(),
      audience: effectiveAudience,
      ...(effectiveAudience === 'class' || effectiveAudience === 'division'
        ? { class_id: inReplyTo?.class_id ?? classId }
        : {}),
      ...(effectiveAudience === 'division' ? { division_id: inReplyTo?.division_id ?? divisionId } : {}),
      ...(effectiveAudience === 'student' ? { student_id: inReplyTo?.student_id ?? studentId } : {}),
      ...(effectiveAudience === 'teacher' ? { teacher_id: inReplyTo?.teacher_id ?? teacherId } : {}),
      ...(inReplyTo ? { in_reply_to: inReplyTo.id } : {}),
    };
    const res = await announcementsApi.create(payload);
    setSubmitting(false);
    if (!res.ok) {
      const fallback =
        res.status === 429
          ? t('admin.announce.error.rateLimit')
          : res.status === 422
            ? t('admin.announce.error.invalidAudience')
            : t('admin.announce.error.publish');
      validation.setFormError(apiErrorMessage(res.body, fallback));
      return;
    }
    onPublished(
      t('admin.announce.success', {
        delivered: String(res.body.delivered_count),
        skipped: String(res.body.skipped_count),
      }),
    );
  }

  const bodyId = 'announce-body';

  return (
    <SidePanel
      title={inReplyTo ? t('admin.announce.correctTitle') : t('admin.announce.composeTitle')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="announce-compose-form" disabled={submitting}>
            {submitting ? t('admin.announce.publishing') : t('admin.announce.publish')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id="announce-compose-form" className="flex flex-col gap-4" noValidate onSubmit={handleSubmit}>
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        {inReplyTo ? (
          <p className="text-sm text-muted-foreground">
            {t('admin.announce.correctionHint', { title: inReplyTo.title })}
          </p>
        ) : (
          <>
            <FieldSelect
              label={t('admin.announce.audience.label')}
              value={audience}
              onChange={(value) => {
                setAudience(value as AdminAudience);
                setClassId('');
                setDivisionId('');
                setStudentId('');
                setTeacherId('');
                validation.clearField('classId');
                validation.clearField('divisionId');
                validation.clearField('studentId');
                validation.clearField('teacherId');
              }}
              options={AUDIENCES.map((value) => ({
                value,
                label: t(`admin.announce.audience.${value}`),
              }))}
            />
            {audience === 'class' || audience === 'division' ? (
              <FieldSelect
                label={t('admin.announce.field.class')}
                value={classId}
                onChange={(value) => {
                  setClassId(value);
                  setDivisionId('');
                  validation.clearField('classId');
                }}
                options={classes.map((c) => ({ value: c.id, label: c.name }))}
                emptyMessage={t('admin.announce.noClasses')}
                error={validation.fieldError('classId')}
                highlighted={validation.isHighlighted('classId')}
                shakeKey={validation.shakeKey('classId')}
              />
            ) : null}
            {audience === 'division' ? (
              <FieldSelect
                label={t('admin.announce.field.division')}
                value={divisionId}
                onChange={(value) => {
                  setDivisionId(value);
                  validation.clearField('divisionId');
                }}
                options={divisions.map((d) => ({ value: d.id, label: d.name }))}
                emptyMessage={t('admin.announce.noDivisions')}
                error={validation.fieldError('divisionId')}
                highlighted={validation.isHighlighted('divisionId')}
                shakeKey={validation.shakeKey('divisionId')}
              />
            ) : null}
            {audience === 'student' ? (
              <StudentSearchField
                id="student"
                label={t('admin.announce.field.student')}
                classes={classes}
                students={students}
                value={studentId}
                onChange={(value) => {
                  setStudentId(value);
                  validation.clearField('studentId');
                }}
                emptyMessage={t('admin.announce.noStudents')}
                error={validation.fieldError('studentId')}
                highlighted={validation.isHighlighted('studentId')}
                shakeKey={validation.shakeKey('studentId')}
              />
            ) : null}
            {audience === 'teacher' ? (
              <FieldSelect
                label={t('admin.announce.field.teacher')}
                value={teacherId}
                onChange={(value) => {
                  setTeacherId(value);
                  validation.clearField('teacherId');
                }}
                options={teachers.map((teacher) => ({
                  value: teacher.id,
                  label: teacher.display_name,
                }))}
                emptyMessage={t('admin.announce.noTeachers')}
                error={validation.fieldError('teacherId')}
                highlighted={validation.isHighlighted('teacherId')}
                shakeKey={validation.shakeKey('teacherId')}
              />
            ) : null}
          </>
        )}
        <Input
          label={t('admin.announce.field.title')}
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            validation.clearField('title');
            validation.clearFormError();
          }}
          error={validation.fieldError('title')}
          highlighted={validation.isHighlighted('title')}
          shakeKey={validation.shakeKey('title')}
          maxLength={200}
          required
        />
        <div className="flex flex-col gap-2">
          <FieldLabel htmlFor={bodyId} label={t('admin.announce.field.body')} required />
          <textarea
            id={bodyId}
            className={cn(
              'min-h-32 w-full rounded-md border border-input bg-background px-3 py-2 text-sm',
              (validation.fieldError('body') || validation.isHighlighted('body')) && 'border-error',
            )}
            value={body}
            onChange={(event) => {
              setBody(event.target.value);
              validation.clearField('body');
              validation.clearFormError();
            }}
            maxLength={8000}
            required
            aria-invalid={Boolean(validation.fieldError('body')) || undefined}
          />
          {validation.fieldError('body') ? (
            <p className="text-sm text-error" role="alert">
              {validation.fieldError('body')}
            </p>
          ) : null}
        </div>
      </form>
    </SidePanel>
  );
}

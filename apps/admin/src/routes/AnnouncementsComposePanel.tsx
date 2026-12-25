import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AttachmentsField } from '../components/AttachmentsField';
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
  type FeeOverduePreview,
} from '../lib/announcements-api';
import type { AnnouncementGroup } from '../lib/announcement-groups-api';
import { formatAnnouncementWhen, type AnnounceComposePreset } from '../lib/announcements-display';
import { apiErrorMessage, type ClassWithDivisions, type StudentAdmin, type Teacher } from '../lib/roster-api';
import type { FileRef } from '../lib/files-api';
import { useValidatedForm } from '../hooks/useValidatedForm';
import { AnnounceOptionsFields, EMPTY_OPTIONS, readOptions } from './AnnounceOptionsFields';
import { AnnouncementGroupField } from './AnnouncementGroupField';

const AUDIENCES: AdminAudience[] = [
  'school',
  'class',
  'division',
  'student',
  'all_teachers',
  'teacher',
  'fee_overdue',
  'custom_group',
];

const MIN_DAYS_MAX = 3650;


type AnnouncementsComposePanelProps = {
  classes: ClassWithDivisions[];
  students: StudentAdmin[];
  teachers: Teacher[];
  groups: AnnouncementGroup[];
  inReplyTo: AdminAnnouncementSummary | null;
  preset?: AnnounceComposePreset | null;
  onClose: () => void;
  onPublished: (message: string) => void;
};

export function AnnouncementsComposePanel({
  classes,
  students,
  teachers,
  groups,
  inReplyTo,
  preset,
  onClose,
  onPublished,
}: AnnouncementsComposePanelProps) {
  const { t, i18n } = useTranslation();
  const validation = useValidatedForm();
  const [audience, setAudience] = useState<AdminAudience>(
    inReplyTo?.audience ?? preset?.audience ?? 'school',
  );
  const [classId, setClassId] = useState(inReplyTo?.class_id ?? '');
  const [divisionId, setDivisionId] = useState(inReplyTo?.division_id ?? '');
  const [studentId, setStudentId] = useState(inReplyTo?.student_id ?? '');
  const [teacherId, setTeacherId] = useState(inReplyTo?.teacher_id ?? '');
  const [groupId, setGroupId] = useState(preset?.groupId ?? '');
  const [title, setTitle] = useState(
    inReplyTo ? t('admin.announce.correctionTitle', { title: inReplyTo.title }) : preset?.title ?? '',
  );
  const [body, setBody] = useState(preset?.body ?? '');
  const [minDays, setMinDays] = useState(String(inReplyTo?.min_days_overdue ?? 1));
  const [preview, setPreview] = useState<FeeOverduePreview | 'loading' | 'error'>('loading');
  const [submitting, setSubmitting] = useState(false);
  const [options, setOptions] = useState(EMPTY_OPTIONS);
  const [files, setFiles] = useState<FileRef[]>([]);
  const [adding, setAdding] = useState(false);

  const isFeeReminder = audience === 'fee_overdue';
  const minDaysValid = /^\d+$/.test(minDays) && Number(minDays) >= 1 && Number(minDays) <= MIN_DAYS_MAX;
  // Other audiences use the unfiltered query, which only tells us whether fees are in use.
  const previewQuery = !isFeeReminder
    ? ''
    : minDaysValid
      ? new URLSearchParams({
          min_days_overdue: minDays,
          ...(classId ? { class_id: classId } : {}),
          ...(divisionId ? { division_id: divisionId } : {}),
        }).toString()
      : null;

  useEffect(() => {
    if (previewQuery === null) return;
    let stale = false;
    setPreview('loading');
    const timer = setTimeout(() => {
      announcementsApi
        .feeOverduePreview(previewQuery)
        .then((res) => {
          if (!stale) setPreview(res.ok ? res.body : 'error');
        })
        .catch(() => {
          if (!stale) setPreview('error');
        });
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [previewQuery]);

  const feesUnused = typeof preview === 'object' && !preview.available;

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
      if (audience === 'custom_group') {
        rules.push({ key: 'groupId', value: groupId, message: t('admin.announce.groups.error.required') });
      }
    }
    if (isFeeReminder) {
      rules.push({
        key: 'minDays',
        value: minDaysValid ? minDays : '',
        message: t('admin.announce.error.minDays', { max: String(MIN_DAYS_MAX) }),
      });
    }
    if (!validation.validateFields(rules)) return;
    const read = readOptions(isFeeReminder ? { ...options, later: false } : options);
    if (!read.ok) return validation.setFormError(t(read.error));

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
      ...(effectiveAudience === 'custom_group' && !inReplyTo ? { group_id: groupId } : {}),
      ...(effectiveAudience === 'fee_overdue'
        ? {
            min_days_overdue: Number(minDays),
            ...(classId ? { class_id: classId } : {}),
            ...(divisionId ? { division_id: divisionId } : {}),
          }
        : {}),
      ...(inReplyTo ? { in_reply_to: inReplyTo.id } : {}),
      file_ids: files.map((file) => file.id),
      ...read.options,
    };
    const res = await announcementsApi.create(payload);
    setSubmitting(false);
    if (!res.ok) {
      if (res.body.error?.code === 'NO_MATCHING_STUDENTS') {
        validation.setFormError(
          t(
            effectiveAudience === 'custom_group'
              ? 'admin.announce.groups.noStudentsLeft'
              : 'admin.announce.feeOverdue.none',
          ),
        );
        return;
      }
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
      t(res.body.scheduled ? 'admin.announce.scheduled.success' : 'admin.announce.success', {
        when: formatAnnouncementWhen(res.body.announcement.published_at, i18n.language),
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
        <div className="flex flex-col gap-3">
        {/* Beside Publish: the form is long, and an error at its top would be out of sight. */}
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <SidePanelFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="announce-compose-form" disabled={submitting || adding}>
            {submitting
              ? t('admin.announce.publishing')
              : t(options.later && !isFeeReminder ? 'admin.announce.schedule' : 'admin.announce.publish')}
          </Button>
        </SidePanelFooter>
        </div>
      }
    >
      <form id="announce-compose-form" className="flex flex-col gap-4" noValidate onSubmit={handleSubmit}>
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
                setGroupId('');
                validation.clearField('classId');
                validation.clearField('divisionId');
                validation.clearField('studentId');
                validation.clearField('teacherId');
                validation.clearField('minDays');
                validation.clearField('groupId');
                validation.clearFormError();
              }}
              options={AUDIENCES.map((value) => ({
                value,
                disabled:
                  (value === 'fee_overdue' && feesUnused) || (value === 'custom_group' && groups.length === 0),
                label: t(`admin.announce.audience.${value}`),
              }))}
            />
            {feesUnused ? (
              <p className="text-sm text-muted-foreground">{t('admin.announce.feeOverdue.unavailable')}</p>
            ) : null}
            {groups.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('admin.announce.groups.unavailable')}</p>
            ) : null}
            {audience === 'custom_group' ? (
              <AnnouncementGroupField
                groups={groups}
                value={groupId}
                onChange={(value) => {
                  setGroupId(value);
                  validation.clearField('groupId');
                  validation.clearFormError();
                }}
                error={validation.fieldError('groupId')}
                highlighted={validation.isHighlighted('groupId')}
                shakeKey={validation.shakeKey('groupId')}
              />
            ) : null}
            {isFeeReminder ? (
              <>
                <FieldSelect
                  label={t('admin.announce.field.class')}
                  value={classId}
                  onChange={(value) => {
                    setClassId(value);
                    setDivisionId('');
                  }}
                  options={classes.map((c) => ({ value: c.id, label: c.name }))}
                  placeholder={t('admin.announce.feeOverdue.allClasses')}
                  emptyMessage={t('admin.announce.noClasses')}
                  required={false}
                />
                {classId ? (
                  <FieldSelect
                    label={t('admin.announce.field.division')}
                    value={divisionId}
                    onChange={setDivisionId}
                    options={divisions.map((d) => ({ value: d.id, label: d.name }))}
                    placeholder={t('admin.announce.feeOverdue.allDivisions')}
                    emptyMessage={t('admin.announce.noDivisions')}
                    required={false}
                  />
                ) : null}
                <Input
                  label={t('admin.announce.field.minDays')}
                  hint={t('admin.announce.feeOverdue.minDaysHint')}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MIN_DAYS_MAX}
                  value={minDays}
                  onChange={(event) => {
                    setMinDays(event.target.value);
                    validation.clearField('minDays');
                    validation.clearFormError();
                  }}
                  error={validation.fieldError('minDays')}
                  highlighted={validation.isHighlighted('minDays')}
                  shakeKey={validation.shakeKey('minDays')}
                  required
                />
              </>
            ) : null}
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
        {isFeeReminder && minDaysValid ? <FeeReminderPreview preview={preview} /> : null}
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
        <AttachmentsField value={files} onChange={setFiles} busy={adding} onBusy={setAdding} />
        <AnnounceOptionsFields
          value={options}
          onChange={(next) => {
            setOptions(next);
            validation.clearFormError();
          }}
          canSchedule={!isFeeReminder}
          fixedGroup={audience === 'custom_group'}
        />
      </form>
    </SidePanel>
  );
}

function FeeReminderPreview({ preview }: { preview: FeeOverduePreview | 'loading' | 'error' }) {
  const { t } = useTranslation();
  const message =
    preview === 'loading'
      ? t('admin.announce.feeOverdue.checking')
      : preview === 'error'
        ? t('admin.announce.feeOverdue.previewError')
        : preview.student_count === 0
          ? t('admin.announce.feeOverdue.none')
          : t('admin.announce.feeOverdue.preview', {
              students: String(preview.student_count),
              contacts: String(preview.deliverable_count),
              skipped: String(preview.skipped_count),
            });
  return (
    <p role="status" className="rounded-md border border-border bg-surface-sunken px-4 py-3 text-sm text-text">
      {message}
    </p>
  );
}

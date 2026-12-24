import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { AppShell } from '../components/AppShell';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { Modal } from '../components/Modal';
import {
  DataTable,
  PageEmpty,
  PageHeader,
  PageLayout,
  TableEmptyRow,
  TableHead,
  TableHeadCell,
} from '../components/PageLayout';
import { TableRowActionsMenu } from '../components/TableRowActionsMenu';
import type { MeUser } from '../lib/auth-api';
import { examTimetableApi, type ExamSitting, type ExamTimetable } from '../lib/exam-plans-api';
import { meetingDate } from '../lib/meetings-api';
import { ExamSittingPanel } from './ExamSittingPanel';

/** F37 — when each subject of one exam takes place, class by class. */
export function ExamTimetablePage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t, i18n } = useTranslation();
  const { examId = '' } = useParams();
  const [timetable, setTimetable] = useState<ExamTimetable | null>(null);
  const [classId, setClassId] = useState('');
  const [error, setError] = useState<'load' | 'NOT_FOUND' | 'save' | null>(null);
  const [editing, setEditing] = useState<{ sitting?: ExamSitting } | null>(null);
  const [removing, setRemoving] = useState<ExamSitting | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const res = await examTimetableApi.get(examId);
    if (!res.ok) {
      setError(res.status === 404 ? 'NOT_FOUND' : 'load');
      return;
    }
    setTimetable(res.body);
    setClassId((current) => current || (res.body.classes[0]?.id ?? ''));
  }, [examId]);

  useEffect(() => {
    void load();
  }, [load]);

  const klass = timetable?.classes.find((k) => k.id === classId);
  const subjectName = (id: string) => klass?.subjects.find((s) => s.id === id)?.name ?? '';

  /** Null when saved, otherwise the error code. */
  async function save(sittings: ExamSitting[]): Promise<string | null> {
    const res = await examTimetableApi.save(examId, classId, sittings);
    if (!res.ok) return res.body.error?.code ?? 'save';
    setTimetable(res.body);
    setError(null);
    return null;
  }

  async function remove(sitting: ExamSitting) {
    if (!klass) return;
    setBusy(true);
    const failed = await save(klass.sittings.filter((s) => s !== sitting));
    setBusy(false);
    setRemoving(null);
    if (failed) setError('save');
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <Link
          to="/admin/exams"
          className="inline-flex w-fit items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t('admin.exams.title')}
        </Link>
        {error ? (
          <ErrorState
            message={t(`admin.examTimetable.error.${error}`)}
            onRetry={error === 'load' ? () => void load() : undefined}
          />
        ) : null}
        {timetable ? (
          <>
            <PageHeader
              title={t('admin.examTimetable.title', { exam: timetable.exam.name })}
              subtitle={t('admin.examTimetable.subtitle')}
              action={
                klass?.subjects.length ? (
                  <Button onClick={() => setEditing({})}>{t('admin.examTimetable.add')}</Button>
                ) : null
              }
            />
            {klass ? (
              <FieldSelect
                label={t('admin.timetable.class')}
                value={classId}
                onChange={setClassId}
                options={timetable.classes.map((k) => ({ value: k.id, label: k.name }))}
                className="sm:w-64"
              />
            ) : (
              <PageEmpty message={t('admin.timetable.noClasses')} />
            )}
            {klass && klass.subjects.length === 0 ? (
              <PageEmpty message={t('admin.timetable.noSubjects')} />
            ) : klass ? (
              <DataTable>
                <TableHead>
                  <tr>
                    <TableHeadCell>{t('admin.examTimetable.date')}</TableHeadCell>
                    <TableHeadCell>{t('admin.timetable.time')}</TableHeadCell>
                    <TableHeadCell>{t('admin.examTimetable.subject')}</TableHeadCell>
                    <TableHeadCell>{t('admin.examTimetable.note')}</TableHeadCell>
                    <TableHeadCell className="text-center">{t('roster.students.actions')}</TableHeadCell>
                  </tr>
                </TableHead>
                <tbody>
                  {klass.sittings.length === 0 ? (
                    <TableEmptyRow colSpan={5} message={t('admin.examTimetable.empty')} />
                  ) : (
                    klass.sittings.map((sitting) => (
                      <tr key={`${sitting.date}${sitting.start}`}>
                        <td className="whitespace-nowrap px-4 py-3 text-text">
                          {meetingDate(sitting.date, i18n.language)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-text tabular-nums">
                          {sitting.start}–{sitting.end}
                        </td>
                        <td className="px-4 py-3 font-medium text-text">{subjectName(sitting.subject_id)}</td>
                        <td className="px-4 py-3 text-text-muted">{sitting.note}</td>
                        <td className="px-4 py-3 text-center">
                          <TableRowActionsMenu
                            triggerLabel={t('roster.table.openActionsFor', { name: subjectName(sitting.subject_id) })}
                            triggerTitle={t('roster.table.openActions')}
                            actions={[
                              {
                                id: 'edit',
                                label: t('admin.examTimetable.edit'),
                                icon: Pencil,
                                onSelect: () => setEditing({ sitting }),
                              },
                              {
                                id: 'remove',
                                label: t('admin.exams.remove'),
                                icon: Trash2,
                                destructive: true,
                                onSelect: () => setRemoving(sitting),
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </DataTable>
            ) : null}
          </>
        ) : error ? null : (
          <Skeleton className="h-64 w-full" />
        )}
      </PageLayout>
      {editing && klass ? (
        <ExamSittingPanel
          sitting={editing.sitting}
          subjects={klass.subjects}
          onClose={() => setEditing(null)}
          onSave={async (next) => {
            const failed = await save([...klass.sittings.filter((s) => s !== editing.sitting), next]);
            if (!failed) setEditing(null);
            return failed;
          }}
        />
      ) : null}
      {removing && klass ? (
        <Modal title={t('admin.examTimetable.remove.title')} onClose={() => setRemoving(null)}>
          <div className="flex flex-col gap-4 text-sm text-text">
            <p>
              {klass.name}, {subjectName(removing.subject_id)}, {meetingDate(removing.date, i18n.language)}
            </p>
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="ghost" onClick={() => setRemoving(null)}>
                {t('common.cancel')}
              </Button>
              <Button variant="destructive" disabled={busy} onClick={() => void remove(removing)}>
                {t('admin.exams.remove')}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </AppShell>
  );
}

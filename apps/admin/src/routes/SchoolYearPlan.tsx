import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { DataTable, PageEmpty, TableHead, TableHeadCell } from '../components/PageLayout';
import { LEAVE, schoolYearApi, yearError, type Choices, type SchoolYearDraft } from '../lib/school-year-api';
import { RowSelect } from './RowSelect';
import { SchoolYearClassPanel } from './SchoolYearClassPanel';
import { SchoolYearPreviewPanel } from './SchoolYearPreviewPanel';

export const NOBODY = 'nobody';

/** One row per class: where its children go, and who is its class teacher. Nothing changes yet. */
export function SchoolYearPlan({ year, onStarted }: { year: SchoolYearDraft; onStarted: () => void }) {
  const { t } = useTranslation();
  const [choices, setChoices] = useState<Choices>(year.choices);
  const [open, setOpen] = useState<string | 'preview' | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const { divisions, students, teachers } = year;

  const change = (patch: Partial<Choices>) => {
    setChoices((prev) => ({ ...prev, ...patch }));
    setMessage(null);
  };
  const targets = (own: string) => [
    { value: own, label: t('admin.schoolYear.stay') },
    { value: LEAVE, label: t('admin.schoolYear.leave') },
    ...divisions.filter((d) => d.id !== own).map((d) => ({ value: d.id, label: d.label })),
  ];
  const teacherOptions = [
    ...teachers.map((x) => ({ value: x.id, label: x.name })),
    { value: NOBODY, label: t('admin.schoolYear.noTeacher') },
  ];

  async function save() {
    setSaving(true);
    const res = await schoolYearApi.save(year.to_year, choices);
    setSaving(false);
    setMessage(
      res.ok
        ? { error: false, text: t('admin.schoolYear.saved') }
        : { error: true, text: t(yearError(res.body.error?.code)) },
    );
    return res.ok;
  }

  if (divisions.length === 0) return <PageEmpty message={t('admin.schoolYear.empty')} />;
  const shown = divisions.find((d) => d.id === open);

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
        {(['draft', 'timing', 'classes', 'details'] as const).map((key) => (
          <li key={key}>{t(`admin.schoolYear.hint.${key}`)}</li>
        ))}
      </ul>
      <DataTable>
        <TableHead>
          <tr>
            <TableHeadCell>{t('admin.schoolYear.class')}</TableHeadCell>
            <TableHeadCell>{t('admin.schoolYear.children')}</TableHeadCell>
            <TableHeadCell>{t('admin.schoolYear.goesTo')}</TableHeadCell>
            <TableHeadCell>{t('admin.schoolYear.classTeacher')}</TableHeadCell>
            <TableHeadCell>
              <span className="sr-only">{t('admin.schoolYear.details')}</span>
            </TableHeadCell>
          </tr>
        </TableHead>
        <tbody>
          {divisions.map((d) => {
            const children = students.filter((s) => s.division_id === d.id);
            const exceptions = children.filter((s) => choices.students[s.id]).length;
            const teacher = choices.class_teachers[d.id] === undefined ? d.class_teacher_id : choices.class_teachers[d.id]!;
            return (
              <tr key={d.id}>
                <td className="min-w-28 px-4 py-3 font-medium text-text">{d.label}</td>
                <td className="px-4 py-3">
                  {children.length}
                  {exceptions > 0 ? (
                    <div className="text-sm text-muted-foreground">{t('admin.schoolYear.exceptions', { count: exceptions })}</div>
                  ) : null}
                </td>
                <td className="px-4 py-3">
                  {children.length === 0 ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <RowSelect
                      label={`${d.label}: ${t('admin.schoolYear.goesTo')}`}
                      value={choices.classes[d.id] ?? null}
                      placeholder={t('admin.schoolYear.choose')}
                      options={targets(d.id)}
                      onChange={(target) => change({ classes: { ...choices.classes, [d.id]: target } })}
                    />
                  )}
                </td>
                <td className="px-4 py-3">
                  <RowSelect
                    label={`${d.label}: ${t('admin.schoolYear.classTeacher')}`}
                    value={teacher ?? NOBODY}
                    options={teacherOptions}
                    onChange={(id) =>
                      change({ class_teachers: { ...choices.class_teachers, [d.id]: id === NOBODY ? null : id } })
                    }
                  />
                </td>
                <td className="px-4 py-3 text-right">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="whitespace-nowrap"
                    aria-label={`${d.label}: ${t('admin.schoolYear.open')}`}
                    onClick={() => setOpen(d.id)}
                  >
                    {t('admin.schoolYear.details')}
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </DataTable>
      {message?.error ? <ErrorState message={message.text} /> : null}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {message && !message.error ? (
          <p className="text-sm text-success" role="status">
            {message.text}
          </p>
        ) : null}
        <Button variant="secondary" disabled={saving} onClick={() => void save()}>
          {t('admin.schoolYear.save')}
        </Button>
        <Button
          disabled={saving}
          onClick={async () => {
            if (await save()) setOpen('preview');
          }}
        >
          {t('admin.schoolYear.check')}
        </Button>
      </div>
      {shown ? (
        <SchoolYearClassPanel
          division={shown}
          year={year}
          choices={choices}
          targets={targets(shown.id)}
          teacherOptions={teacherOptions}
          onChange={change}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {open === 'preview' ? <SchoolYearPreviewPanel year={year} onClose={() => setOpen(null)} onStarted={onStarted} /> : null}
    </div>
  );
}

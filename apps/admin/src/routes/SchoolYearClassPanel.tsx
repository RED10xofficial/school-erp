import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import type { Choices, SchoolYearDraft, YearDivision } from '../lib/school-year-api';
import { RowSelect } from './RowSelect';
import { NOBODY } from './SchoolYearPlan';

const LIKE_CLASS = 'like-class';
type Option = { value: string; label: string };

/** The children who do something else than their class, and next year's subject teachers. */
export function SchoolYearClassPanel({
  division,
  year,
  choices,
  targets,
  teacherOptions,
  onChange,
  onClose,
}: {
  division: YearDivision;
  year: SchoolYearDraft;
  choices: Choices;
  targets: Option[];
  teacherOptions: Option[];
  onChange: (patch: Partial<Choices>) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const children = year.students.filter((s) => s.division_id === division.id);
  const teaching = year.teaching.filter((a) => a.division_id === division.id);
  const classTarget = targets.find((x) => x.value === choices.classes[division.id])?.label;

  function setChild(id: string, target: string) {
    const students = { ...choices.students };
    if (target === LIKE_CLASS) delete students[id];
    else students[id] = target;
    onChange({ students });
  }

  return (
    <SidePanel
      title={division.label}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button onClick={onClose}>{t('admin.schoolYear.panelDone')}</Button>
        </SidePanelFooter>
      }
    >
      <div className="flex flex-col gap-8">
        <section className="flex flex-col gap-3">
          <h3 className="font-semibold text-text">{t('admin.schoolYear.children')}</h3>
          <p className="text-sm text-muted-foreground">{t('admin.schoolYear.childrenHint')}</p>
          {children.length === 0 ? <p className="text-sm text-muted-foreground">{t('admin.schoolYear.noChildren')}</p> : null}
          {children.map((s) => (
            <div key={s.id} className="flex flex-col gap-2">
              <span className="text-sm text-text">
                {s.name} <span className="text-muted-foreground">({s.admission_no})</span>
              </span>
              <RowSelect
                label={s.name}
                value={choices.students[s.id] ?? LIKE_CLASS}
                options={[
                  {
                    value: LIKE_CLASS,
                    label: classTarget ? t('admin.schoolYear.likeClass', { target: classTarget }) : t('admin.schoolYear.likeClassOpen'),
                  },
                  ...targets,
                ]}
                onChange={(target) => setChild(s.id, target)}
              />
            </div>
          ))}
        </section>
        <section className="flex flex-col gap-3">
          <h3 className="font-semibold text-text">{t('admin.schoolYear.subjects')}</h3>
          <p className="text-sm text-muted-foreground">{t('admin.schoolYear.subjectsHint')}</p>
          {teaching.length === 0 ? <p className="text-sm text-muted-foreground">{t('admin.schoolYear.noSubjects')}</p> : null}
          {teaching.map((a) => {
            const chosen = choices.subject_teachers[a.id];
            return (
              <div key={a.id} className="flex flex-col gap-2">
                <span className="text-sm text-text">{a.subject_name}</span>
                <RowSelect
                  label={a.subject_name}
                  value={(chosen === undefined ? a.teacher_id : chosen) ?? NOBODY}
                  options={teacherOptions}
                  onChange={(id) =>
                    onChange({ subject_teachers: { ...choices.subject_teachers, [a.id]: id === NOBODY ? null : id } })
                  }
                />
              </div>
            );
          })}
        </section>
      </div>
    </SidePanel>
  );
}

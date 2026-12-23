import { useTranslation } from 'react-i18next';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { DataTable, TableHead, TableHeadCell } from '../components/PageLayout';
import { weekdayName, type DivisionTimetable } from '../lib/timetable-api';

const FREE = 'free';

export type Lessons = Record<string, string>;
export const slotKey = (day: number, periodId: string) => `${day}:${periodId}`;

type TimetableGridProps = {
  timetable: DivisionTimetable;
  lessons: Lessons;
  disabled: boolean;
  onChange: (key: string, subjectId: string | null) => void;
};

/** One row per period, one column per school day; each cell chooses a subject. */
export function TimetableGrid({ timetable, lessons, disabled, onChange }: TimetableGridProps) {
  const { t, i18n } = useTranslation();
  const { days, periods, subjects, busy } = timetable;

  return (
    <DataTable>
      <TableHead>
        <tr>
          <TableHeadCell>{t('admin.timetable.time')}</TableHeadCell>
          {days.map((day) => (
            <TableHeadCell key={day}>{weekdayName(day, i18n.language)}</TableHeadCell>
          ))}
        </tr>
      </TableHead>
      <tbody>
        {periods.map((period, index) => (
          <tr key={period.id}>
            <th scope="row" className="whitespace-nowrap px-4 py-3 text-left align-top font-medium text-text">
              {t('admin.timetable.period', { number: index + 1 })}
              <div className="text-sm font-normal text-muted-foreground">
                {period.start}–{period.end}
              </div>
            </th>
            {days.map((day) => {
              const key = slotKey(day, period.id);
              const subject = subjects.find((s) => s.id === lessons[key]);
              const clash = busy.filter(
                (b) => b.day === day && b.period_id === period.id && b.subject_id === subject?.id,
              );
              const problem = clash.length > 0 || subject?.teachers.length === 0;
              return (
                <td key={day} className="min-w-44 px-2 py-3 align-top">
                  <Select
                    disabled={disabled}
                    value={subject?.id ?? FREE}
                    onValueChange={(value) => onChange(key, value === FREE ? null : value)}
                  >
                    <SelectTrigger
                      aria-label={t('admin.timetable.cell', {
                        day: weekdayName(day, i18n.language),
                        number: index + 1,
                      })}
                      aria-describedby={subject ? `note-${key}` : undefined}
                      className={cn(!subject && 'text-muted-foreground', problem && 'border-warning')}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={FREE}>{t('admin.timetable.free')}</SelectItem>
                      {subjects.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {subject ? (
                    <div id={`note-${key}`} className="mt-1 px-1 text-sm text-muted-foreground">
                      {subject.teachers.join(', ')}
                      {subject.teachers.length === 0 ? (
                        <p className="text-warning">{t('admin.timetable.noTeacher')}</p>
                      ) : null}
                      {clash.map((b) => (
                        <p key={`${b.teacher_name}-${b.class_label}`} className="text-warning">
                          {t('admin.timetable.clash', { teacher: b.teacher_name, class: b.class_label })}
                        </p>
                      ))}
                    </div>
                  ) : null}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}

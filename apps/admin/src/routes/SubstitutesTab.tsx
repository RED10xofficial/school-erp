import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { DatePickerField } from '../components/DatePickerField';
import { ErrorState } from '../components/ErrorState';
import { DataTable, PageEmpty, TableHead, TableHeadCell } from '../components/PageLayout';
import { meetingDate } from '../lib/meetings-api';
import { saveError, staffLeaveApi, type CoverItem, type CoverPlan } from '../lib/staff-leave-api';

const NOBODY = 'nobody';

/** One day at a time: every lesson of the teachers on leave, and who takes it. A choice is saved at once. */
export function SubstitutesTab() {
  const { t, i18n } = useTranslation();
  const [plan, setPlan] = useState<CoverPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  /** A slow answer for another day must not replace the day on screen. */
  const wanted = useRef<string | undefined>(undefined);

  const load = useCallback(
    async (date?: string) => {
      wanted.current = date;
      const res = await staffLeaveApi.plan(date);
      if (wanted.current !== date) return;
      if (res.ok) setPlan(res.body);
      setError(res.ok ? null : t('admin.staffLeave.error.load'));
    },
    [t],
  );

  useEffect(() => void load(), [load]);

  async function choose(item: CoverItem, teacherId: string | null) {
    if (!plan) return;
    const { date } = plan;
    setSaving(item.key);
    setError(null);
    const res = await staffLeaveApi.pick(date, item.key, teacherId);
    setSaving(null);
    if (wanted.current !== undefined && wanted.current !== date) return;
    if (res.ok) return setPlan(res.body);
    // Somebody else changed the day meanwhile: show how it is now, together with the reason.
    await load(date);
    setError(t(saveError(res.body.error?.code)));
  }

  function changeDate(date: string) {
    setError(null);
    void load(date);
  }

  if (!plan) {
    return error ? (
      <ErrorState message={error} onRetry={() => void load(wanted.current)} />
    ) : (
      <Skeleton className="h-64 w-full" />
    );
  }

  const open = plan.items.filter((i) => !i.substitute_id).length;
  const closed = plan.date < plan.today || plan.date > plan.last_date;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <DatePickerField
          id="cover-date"
          className="sm:w-64"
          label={t('admin.staffLeave.day')}
          value={plan.date}
          onChange={changeDate}
        />
        {plan.items.length > 0 ? (
          <p role="status" className={cn('text-sm', open > 0 ? 'text-warning' : 'text-muted-foreground')}>
            {open > 0 ? t('admin.staffLeave.open', { count: open }) : t('admin.staffLeave.allCovered')}
          </p>
        ) : null}
      </div>
      {error ? <ErrorState message={error} /> : null}
      {plan.away.length > 0 ? (
        <p className="text-sm text-text">
          <span className="font-medium">{t('admin.staffLeave.away')}</span>{' '}
          {plan.away
            .map((a) =>
              a.end > plan.date
                ? t('admin.staffLeave.awayUntil', { name: a.name, date: meetingDate(a.end, i18n.language) })
                : a.name,
            )
            .join('; ')}
        </p>
      ) : null}
      {plan.items.length === 0 ? (
        <PageEmpty
          message={t(
            !plan.school_day
              ? 'admin.staffLeave.closedDay'
              : plan.away.length > 0
                ? 'admin.staffLeave.noLessons'
                : 'admin.staffLeave.nobodyAway',
          )}
        />
      ) : (
        <DataTable>
          <TableHead>
            <tr>
              <TableHeadCell>{t('admin.timetable.time')}</TableHeadCell>
              <TableHeadCell>{t('admin.timetable.class')}</TableHeadCell>
              <TableHeadCell>{t('admin.staffLeave.lesson')}</TableHeadCell>
              <TableHeadCell>{t('admin.staffLeave.substitute')}</TableHeadCell>
            </tr>
          </TableHead>
          <tbody>
            {plan.items.map((item) => (
              <tr key={item.key}>
                <td className="px-4 py-3 align-top whitespace-nowrap text-text">
                  {item.kind === 'register' ? '—' : `${item.start}–${item.end}`}
                </td>
                <td className="px-4 py-3 align-top font-medium whitespace-nowrap text-text">{item.class_label}</td>
                <td className="min-w-36 px-4 py-3 align-top">
                  <div className="text-text">
                    {item.kind === 'register' ? t('admin.staffLeave.register') : item.subject_name}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {t('admin.staffLeave.insteadOf', { name: item.absent_name })}
                  </div>
                </td>
                <td className="min-w-64 px-4 py-2 align-top">
                  <SubstituteSelect
                    item={item}
                    closed={closed}
                    disabled={saving !== null}
                    onChange={(id) => void choose(item, id)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      {plan.items.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          {closed
            ? plan.date < plan.today
              ? t('admin.staffLeave.past')
              : t('admin.staffLeave.tooFar', { date: meetingDate(plan.last_date, i18n.language) })
            : t('admin.staffLeave.told')}
        </p>
      ) : null}
    </div>
  );
}

function SubstituteSelect({
  item,
  closed,
  disabled,
  onChange,
}: {
  item: CoverItem;
  closed: boolean;
  disabled: boolean;
  onChange: (teacherId: string | null) => void;
}) {
  const { t } = useTranslation();
  if (closed) return <p className="py-1 text-text">{item.substitute_name ?? t('admin.staffLeave.nobody')}</p>;
  // A teacher who now has a lesson of their own is not offered, but stays visible as the current choice.
  const current =
    item.substitute_id && !item.options.some((o) => o.teacher_id === item.substitute_id)
      ? { teacher_id: item.substitute_id, name: item.substitute_name ?? '' }
      : null;
  return (
    <>
      <Select
        disabled={disabled}
        value={item.substitute_id ?? NOBODY}
        onValueChange={(value) => onChange(value === NOBODY ? null : value)}
      >
        <SelectTrigger
          aria-label={t('admin.staffLeave.chooseFor', {
            class: item.class_label,
            lesson: item.kind === 'register' ? t('admin.staffLeave.register') : `${item.subject_name}, ${item.start}`,
          })}
          className={cn((!item.substitute_id || item.clash) && 'border-warning')}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NOBODY}>{t('admin.staffLeave.nobody')}</SelectItem>
          {current ? <SelectItem value={current.teacher_id}>{current.name}</SelectItem> : null}
          {item.options.map((o) => (
            <SelectItem key={o.teacher_id} value={o.teacher_id}>
              {t(o.teaches_class ? 'admin.staffLeave.optionKnows' : 'admin.staffLeave.option', {
                name: o.name,
                count: o.lessons,
              })}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {item.clash ? <p className="mt-1 px-1 text-sm text-warning">{t('admin.staffLeave.clash')}</p> : null}
      {item.options.length === 0 && !item.substitute_id ? (
        <p className="mt-1 px-1 text-sm text-warning">{t('admin.staffLeave.nobodyFree')}</p>
      ) : null}
    </>
  );
}

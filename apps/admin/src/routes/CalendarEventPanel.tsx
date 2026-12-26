import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '../components/Button';
import { FieldSelect } from '../components/FieldSelect';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { cn } from '@/lib/utils';
import {
  dayLabel,
  defaultAnswerBy,
  eventColor,
  eventsForDate,
  expandCalendarEvents,
} from '../lib/calendar-display';
import type {
  CalendarEvent,
  CalendarEventKind,
  CalendarEventScope,
  CalendarHolidayType,
  CalendarRecurrence,
  CreateCalendarEventInput,
} from '../lib/calendar-api';
import type { ClassWithDivisions } from '../lib/roster-api';
import { CalendarEventCancelPanel } from './CalendarEventCancelPanel';
import { CalendarEventChangePanel } from './CalendarEventChangePanel';
import { CalendarEventStatus } from './CalendarEventStatus';
import { CalendarQuestionFields } from './CalendarQuestionFields';
import { CalendarRepliesPanel } from './CalendarRepliesPanel';

export type CalendarEventDraft = CreateCalendarEventInput & {
  kind: CalendarEventKind;
  holiday_type: CalendarHolidayType | null;
  recurrence: CalendarRecurrence;
  recurrence_until: string | null;
};

type CalendarEventPanelProps = {
  seedDate: string;
  existing: CalendarEvent | null;
  events: CalendarEvent[];
  classes: ClassWithDivisions[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSelectEvent: (event: CalendarEvent | null) => void;
  onPublish: (draft: CalendarEventDraft) => Promise<void>;
  onChanged: (event: CalendarEvent) => void;
  onDelete?: (event: CalendarEvent) => Promise<void>;
};

const EMPTY_DRAFT = (date: string): CalendarEventDraft => ({
  title: '',
  body: '',
  start_date: date,
  end_date: date,
  scope: 'school',
  publish: true,
  kind: 'event',
  holiday_type: null,
  recurrence: 'none',
  recurrence_until: null,
  question: null,
});

function DayEventSummary({
  seedDate,
  events,
  locale,
  selectedId,
  onSelectEvent,
  onAddNew,
}: {
  seedDate: string;
  events: CalendarEvent[];
  locale: string;
  selectedId: string | null;
  onSelectEvent: (event: CalendarEvent) => void;
  onAddNew: () => void;
}) {
  const { t } = useTranslation();
  const dayInstances = useMemo(() => {
    const expanded = expandCalendarEvents(events, seedDate, seedDate);
    const seen = new Set<string>();
    return eventsForDate(expanded, seedDate).filter((row) => {
      if (seen.has(row.id)) return false;
      seen.add(row.id);
      return true;
    });
  }, [events, seedDate]);

  return (
    <section className="rounded-md border border-border bg-muted/30 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm font-medium">
          {t('admin.calendar.panel.onDay', { date: dayLabel(seedDate, locale) })}
        </p>
        {selectedId ? (
          <button
            type="button"
            className="text-xs font-medium text-primary hover:underline"
            onClick={onAddNew}
          >
            {t('admin.calendar.panel.addNew')}
          </button>
        ) : null}
      </div>
      {dayInstances.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('admin.calendar.panel.noEvents')}</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {dayInstances.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className={cn(
                  'rounded-md px-2 py-1 text-xs font-medium hover:brightness-95',
                  selectedId === row.id && 'ring-2 ring-primary ring-offset-1',
                  row.cancelled && 'line-through opacity-60',
                )}
                style={{ backgroundColor: `${eventColor(row.kind, row.holiday_type)}40` }}
                onClick={() => onSelectEvent(row)}
              >
                {row.title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function CalendarEventPanel({
  seedDate,
  existing,
  events,
  classes,
  busy,
  error,
  onClose,
  onSelectEvent,
  onPublish,
  onChanged,
  onDelete,
}: CalendarEventPanelProps) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'ml' ? 'ml-IN' : 'en-GB';
  const [view, setView] = useState<'event' | 'change' | 'cancel' | 'replies'>('event');
  const [draft, setDraft] = useState<CalendarEventDraft>(() => EMPTY_DRAFT(seedDate));

  useEffect(() => {
    if (existing) {
      setDraft({
        title: existing.title,
        body: existing.body,
        start_date: existing.start_date,
        end_date: existing.end_date,
        scope: existing.scope,
        class_id: existing.class_id ?? undefined,
        division_id: existing.division_id ?? undefined,
        publish: true,
        kind: existing.kind ?? 'event',
        holiday_type: existing.holiday_type ?? null,
        recurrence: existing.recurrence ?? 'none',
        recurrence_until: existing.recurrence_until ?? null,
      });
      return;
    }
    setDraft(EMPTY_DRAFT(seedDate));
  }, [existing, seedDate]);

  const divisions = useMemo(
    () => classes.find((row) => row.id === draft.class_id)?.divisions ?? [],
    [classes, draft.class_id],
  );

  const classOptions = useMemo(
    () => classes.map((row) => ({ value: row.id, label: row.name })),
    [classes],
  );

  const divisionOptions = useMemo(
    () => divisions.map((row) => ({ value: row.id, label: row.name })),
    [divisions],
  );

  const isHoliday = draft.kind === 'holiday';
  const readOnly = Boolean(existing);
  const formId = 'calendar-event-form';
  const mayAsk = !isHoliday && draft.recurrence === 'none';

  if (existing && view !== 'event') {
    const props = {
      event: existing,
      onClose,
      onBack: () => setView('event'),
      onSaved: (event: CalendarEvent) => {
        onChanged(event);
        setView('event');
      },
    };
    if (view === 'replies') return <CalendarRepliesPanel {...props} />;
    if (view === 'cancel') return <CalendarEventCancelPanel {...props} />;
    return <CalendarEventChangePanel {...props} classes={classes} />;
  }

  return (
    <SidePanel
      title={existing ? t('admin.calendar.dialog.view') : t('admin.calendar.dialog.create')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3">
          {error ? <ErrorState message={error} /> : null}
          <SidePanelFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              {t(existing ? 'common.close' : 'roster.cancel')}
            </Button>
            {existing && onDelete && !(existing.cancelled && existing.question) ? (
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => void onDelete(existing)}
              >
                {t('admin.calendar.action.delete')}
              </Button>
            ) : null}
            {!readOnly ? (
              <Button type="submit" form={formId} disabled={busy}>
                {t('admin.calendar.action.publish')}
              </Button>
            ) : null}
          </SidePanelFooter>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <DayEventSummary
          seedDate={seedDate}
          events={events}
          locale={locale}
          selectedId={existing?.id ?? null}
          onSelectEvent={onSelectEvent}
          onAddNew={() => onSelectEvent(null)}
        />

        {existing ? <CalendarEventStatus event={existing} classes={classes} onOpen={setView} /> : null}

        <form
          id={formId}
          className="grid gap-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!readOnly) void onPublish({ ...draft, question: mayAsk ? draft.question : null });
          }}
        >
          <FieldSelect
            label={t('admin.calendar.field.kind')}
            value={draft.kind}
            disabled={readOnly}
            onChange={(kind) =>
              setDraft((prev) => ({
                ...prev,
                kind: kind as CalendarEventKind,
                holiday_type: kind === 'holiday' ? prev.holiday_type ?? 'school' : null,
              }))
            }
            options={[
              { value: 'event', label: t('admin.calendar.kind.event') },
              { value: 'holiday', label: t('admin.calendar.kind.holiday') },
            ]}
          />

          {isHoliday ? (
            <FieldSelect
              label={t('admin.calendar.field.holidayType')}
              value={draft.holiday_type ?? 'school'}
              disabled={readOnly}
              onChange={(holiday_type) =>
                setDraft((prev) => ({
                  ...prev,
                  holiday_type: holiday_type as CalendarHolidayType,
                }))
              }
              options={[
                { value: 'government', label: t('admin.calendar.holiday.government') },
                { value: 'school', label: t('admin.calendar.holiday.school') },
                { value: 'special', label: t('admin.calendar.holiday.special') },
              ]}
            />
          ) : null}

          <Input
            label={t('admin.calendar.field.title')}
            value={draft.title}
            onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
            disabled={readOnly}
            required={!readOnly}
          />

          <label className="grid gap-1 text-sm">
            <span>{t('admin.calendar.field.body')}</span>
            <textarea
              className="min-h-20 rounded-md border border-input bg-background px-3 py-2 disabled:opacity-70"
              value={draft.body}
              disabled={readOnly}
              onChange={(e) => setDraft((prev) => ({ ...prev, body: e.target.value }))}
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={t('admin.calendar.field.startDate')}
              type="date"
              value={draft.start_date}
              disabled={readOnly}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  start_date: e.target.value,
                  end_date: prev.end_date < e.target.value ? e.target.value : prev.end_date,
                  // The suggested last day follows the event until the office picks its own.
                  question:
                    prev.question?.answer_by === defaultAnswerBy(prev.start_date)
                      ? { ...prev.question, answer_by: defaultAnswerBy(e.target.value) }
                      : prev.question,
                }))
              }
              required={!readOnly}
            />
            <Input
              label={t('admin.calendar.field.endDate')}
              type="date"
              value={draft.end_date}
              disabled={readOnly}
              onChange={(e) => setDraft((prev) => ({ ...prev, end_date: e.target.value }))}
              required={!readOnly}
            />
          </div>

          <FieldSelect
            label={t('admin.calendar.field.recurrence')}
            value={draft.recurrence}
            disabled={readOnly}
            onChange={(recurrence) =>
              setDraft((prev) => ({
                ...prev,
                recurrence: recurrence as CalendarRecurrence,
                recurrence_until: recurrence === 'none' ? null : prev.recurrence_until,
              }))
            }
            options={[
              { value: 'none', label: t('admin.calendar.recurrence.none') },
              { value: 'weekly', label: t('admin.calendar.recurrence.weekly') },
              { value: 'monthly', label: t('admin.calendar.recurrence.monthly') },
              { value: 'yearly', label: t('admin.calendar.recurrence.yearly') },
            ]}
          />

          {draft.recurrence !== 'none' ? (
            <Input
              label={t('admin.calendar.field.recurrenceUntil')}
              type="date"
              value={draft.recurrence_until ?? ''}
              disabled={readOnly}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  recurrence_until: e.target.value || null,
                }))
              }
            />
          ) : null}

          <FieldSelect
            label={t('admin.calendar.field.scope')}
            value={draft.scope}
            disabled={readOnly}
            onChange={(scope) =>
              setDraft((prev) => ({
                ...prev,
                scope: scope as CalendarEventScope,
                question: prev.question ? { ...prev.question, class_ids: null } : null,
                class_id: undefined,
                division_id: undefined,
              }))
            }
            options={[
              { value: 'school', label: t('admin.calendar.scope.school') },
              { value: 'class', label: t('admin.calendar.scope.class') },
              { value: 'division', label: t('admin.calendar.scope.division') },
            ]}
          />

          {draft.scope !== 'school' ? (
            <FieldSelect
              label={t('admin.calendar.field.class')}
              value={draft.class_id ?? ''}
              disabled={readOnly}
              required={!readOnly}
              onChange={(class_id) =>
                setDraft((prev) => ({
                  ...prev,
                  class_id: class_id || undefined,
                  division_id: undefined,
                }))
              }
              options={classOptions}
            />
          ) : null}

          {draft.scope === 'division' ? (
            <FieldSelect
              label={t('admin.calendar.field.division')}
              value={draft.division_id ?? ''}
              disabled={readOnly}
              required={!readOnly}
              onChange={(division_id) =>
                setDraft((prev) => ({ ...prev, division_id: division_id || undefined }))
              }
              options={divisionOptions}
            />
          ) : null}

          {!readOnly && !isHoliday && draft.recurrence !== 'weekly' ? (
            <p className="text-sm text-muted-foreground">{t('admin.calendar.reminderHint')}</p>
          ) : null}

          {!readOnly && mayAsk ? (
            <CalendarQuestionFields
              value={draft.question ?? null}
              startDate={draft.start_date}
              wholeSchool={draft.scope === 'school'}
              classes={classes}
              onChange={(question) => setDraft((prev) => ({ ...prev, question }))}
            />
          ) : null}
        </form>
      </div>
    </SidePanel>
  );
}

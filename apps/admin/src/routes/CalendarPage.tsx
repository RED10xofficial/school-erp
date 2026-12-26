import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppShell } from '../components/AppShell';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { PageHeader, PageLayout, PageSurface } from '../components/PageLayout';
import type { MeUser } from '../lib/auth-api';
import { calendarApi, eventError, type CalendarEvent } from '../lib/calendar-api';
import { rosterApi, type ClassWithDivisions } from '../lib/roster-api';
import { AdminCalendarGrid, CalendarGridSkeleton } from './AdminCalendarGrid';
import { CalendarHolidaysPanel } from './CalendarHolidaysPanel';
import { CalendarEventPanel, type CalendarEventDraft } from './CalendarEventPanel';

type CalendarPageProps = { user: MeUser; onLogout: () => void };

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function CalendarPage({ user, onLogout }: CalendarPageProps) {
  const { t } = useTranslation();
  const [items, setItems] = useState<CalendarEvent[]>([]);
  const [classes, setClasses] = useState<ClassWithDivisions[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [holidaysOpen, setHolidaysOpen] = useState(false);
  const [seedDate, setSeedDate] = useState(todayIso);
  const [selected, setSelected] = useState<CalendarEvent | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await calendarApi.list();
    if (!res.ok) {
      setError(t('admin.calendar.error.load'));
      setLoading(false);
      return;
    }
    setItems(res.body.data);
    setLoading(false);
  }, [t]);

  useEffect(() => {
    void load();
    void rosterApi.listClasses().then((res) => {
      if (res.ok) setClasses(res.body.items);
    });
  }, [load]);

  function openCreate(date: string) {
    setError(null);
    setSuccess(null);
    setSelected(null);
    setSeedDate(date);
    setPanelOpen(true);
  }

  function openEdit(event: CalendarEvent) {
    setError(null);
    setSuccess(null);
    setSelected(event);
    setSeedDate(event.start_date);
    setPanelOpen(true);
  }

  async function handlePublish(draft: CalendarEventDraft) {
    setBusy(true);
    setError(null);
    setSuccess(null);
    const res = await calendarApi.create(draft);
    setBusy(false);
    if (!res.ok) {
      setError(t(eventError(res.body.error?.code, 'create')));
      return;
    }
    setItems((prev) => [res.body.event, ...prev.filter((row) => row.id !== res.body.event.id)]);
    setPanelOpen(false);
    setSuccess(t('admin.calendar.success.created'));
  }

  /** After moving, asking or cancelling: the panel stays open and shows the new state. */
  function handleChanged(event: CalendarEvent) {
    setError(null);
    setItems((prev) => prev.map((row) => (row.id === event.id ? event : row)));
    setSelected(event);
    setSeedDate(event.start_date);
  }

  async function handleDelete(event: CalendarEvent) {
    setBusy(true);
    setError(null);
    const res = await calendarApi.remove(event.id);
    setBusy(false);
    if (!res.ok) {
      setError(t(eventError(res.code, 'delete')));
      return;
    }
    setItems((prev) => prev.filter((row) => row.id !== event.id));
    setPanelOpen(false);
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('admin.calendar.title')}
          subtitle={t('admin.calendar.subtitleGrid')}
          action={
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setSuccess(null);
                setHolidaysOpen(true);
              }}
            >
              {t('admin.calendar.holidays.open')}
            </Button>
          }
        />
        {error && !panelOpen ? <ErrorState message={error} onRetry={() => void load()} /> : null}
        {success ? (
          <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {success}
          </p>
        ) : null}

        <PageSurface className="p-2 sm:p-4">
          {loading ? (
            <div role="status" aria-busy="true" aria-label={t('admin.calendar.loading')}>
              <CalendarGridSkeleton />
            </div>
          ) : (
            <AdminCalendarGrid
              events={items}
              onDateClick={openCreate}
              onEventClick={openEdit}
            />
          )}
        </PageSurface>

        {holidaysOpen ? (
          <CalendarHolidaysPanel
            onClose={() => setHolidaysOpen(false)}
            onAdded={(events) => {
              setItems((prev) => [...events, ...prev]);
              setHolidaysOpen(false);
              setSuccess(t('admin.calendar.holidays.done', { count: events.length }));
            }}
          />
        ) : null}

        {panelOpen ? (
          <CalendarEventPanel
            seedDate={seedDate}
            existing={selected}
            events={items}
            classes={classes}
            busy={busy}
            error={error}
            onClose={() => setPanelOpen(false)}
            onSelectEvent={setSelected}
            onPublish={handlePublish}
            onChanged={handleChanged}
            onDelete={selected ? handleDelete : undefined}
          />
        ) : null}
      </PageLayout>
    </AppShell>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { ErrorState } from '../components/ErrorState';
import { PageHeader, PageLayout, PageSurface } from '../components/PageLayout';
import type { MeUser } from '../lib/auth-api';
import { busApi, type BusRoute } from '../lib/bus-api';
import { emergencyApi, type Emergency } from '../lib/emergency-api';
import { rosterApi, type ClassWithDivisions } from '../lib/roster-api';
import { EmergencyCompose } from './EmergencyCompose';
import { EmergencyMessageCard } from './EmergencyMessageCard';
import { EmergencyReportPanel } from './EmergencyReportPanel';
import { QuietHoursForm } from './QuietHoursForm';

const TABS = ['message', 'quiet'] as const;

/** F45 — urgent messages to families and teachers, and the hours when ordinary alerts wait. */
export function EmergencyPage({ user, onLogout }: { user: MeUser; onLogout: () => Promise<void> }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<(typeof TABS)[number]>('message');
  const [messages, setMessages] = useState<Emergency[]>([]);
  const [classes, setClasses] = useState<ClassWithDivisions[]>([]);
  const [routes, setRoutes] = useState<BusRoute[]>([]);
  const [failed, setFailed] = useState(false);
  const [noHoliday, setNoHoliday] = useState(false);
  const [report, setReport] = useState<Emergency | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    // Each on its own: a message to the whole school must be possible when one of them fails.
    const [list, klasses, buses] = await Promise.all([
      emergencyApi.list(),
      rosterApi.listClasses().catch(() => null),
      busApi.routes().catch(() => null),
    ]);
    if (list.ok) setMessages(list.body.data);
    if (klasses?.ok) setClasses(klasses.body.items);
    if (buses?.ok) setRoutes(buses.body.data);
    setFailed(!list.ok || !klasses?.ok || !buses?.ok);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function audienceLabel({ audience }: Emergency): string {
    if (audience.type === 'bus_route') {
      return routes.find((r) => r.id === audience.route_id)?.name ?? t('admin.emergency.audience.bus_route');
    }
    if (audience.type === 'school') return t('admin.emergency.audience.school');
    const names = classes.filter((c) => audience.class_ids.includes(c.id)).map((c) => c.name);
    return names.join(', ') || t('admin.emergency.audience.classes');
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader title={t('admin.emergency.title')} subtitle={t('admin.emergency.subtitle')} />
        <PageSurface className="p-1">
          <div role="tablist" aria-label={t('admin.emergency.title')} className="flex gap-1">
            {TABS.map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                id={`emergency-tab-${value}`}
                aria-selected={tab === value}
                aria-controls={`emergency-panel-${value}`}
                onClick={() => setTab(value)}
                className={
                  tab === value
                    ? 'rounded-md bg-primary-muted px-4 py-2 text-sm font-medium text-primary'
                    : 'rounded-md px-4 py-2 text-sm text-muted-foreground transition-colors duration-[var(--duration-fast)] hover:bg-surface-sunken hover:text-text'
                }
              >
                {t(`admin.emergency.tab.${value}`)}
              </button>
            ))}
          </div>
        </PageSurface>

        <div
          role="tabpanel"
          id={`emergency-panel-${tab}`}
          aria-labelledby={`emergency-tab-${tab}`}
          className="flex flex-col gap-6"
        >
          {tab === 'quiet' ? (
            <QuietHoursForm />
          ) : (
            <>
              {failed ? <ErrorState message={t('admin.emergency.error.load')} onRetry={() => void load()} /> : null}
              {noHoliday ? <ErrorState message={t('admin.emergency.error.holiday')} /> : null}
              <EmergencyCompose
                classes={classes}
                routes={routes}
                onSent={(message, holidayMissing) => {
                  setNoHoliday(holidayMissing);
                  setMessages((prev) => [message, ...prev.filter((m) => m.id !== message.id)]);
                }}
              />
              {messages.length > 0 ? (
                <h2 className="text-base font-medium text-text">{t('admin.emergency.list')}</h2>
              ) : null}
              {messages.map((message) => (
                <EmergencyMessageCard
                  key={`${message.id}-${message.version}`}
                  message={message}
                  audienceLabel={audienceLabel(message)}
                  onChanged={(next) => setMessages((prev) => prev.map((m) => (m.id === next.id ? next : m)))}
                  onStale={() => void load()}
                  onReport={() => setReport(message)}
                />
              ))}
            </>
          )}
        </div>
      </PageLayout>
      {report ? <EmergencyReportPanel message={report} onClose={() => setReport(null)} /> : null}
    </AppShell>
  );
}

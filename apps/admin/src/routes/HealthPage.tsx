import { useTranslation } from 'react-i18next';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AppShell } from '../components/AppShell';
import { PageHeader, PageLayout } from '../components/PageLayout';
import type { MeUser } from '../lib/auth-api';
import { HealthAlertsTab } from './HealthAlertsTab';
import { MedicinesTab } from './MedicinesTab';
import { SickRoomTab } from './SickRoomTab';

const TABS = [
  { value: 'medicines', Content: MedicinesTab },
  { value: 'visits', Content: SickRoomTab },
  { value: 'alerts', Content: HealthAlertsTab },
] as const;

/** F39 — medicines to give today, sick-room visits, and children with an allergy or condition. */
export function HealthPage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t } = useTranslation();
  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader title={t('admin.health.title')} subtitle={t('admin.health.subtitle')} />
        <Tabs defaultValue="medicines">
          <TabsList>
            {TABS.map(({ value }) => (
              <TabsTrigger key={value} value={value}>
                {t(`admin.health.tab.${value}`)}
              </TabsTrigger>
            ))}
          </TabsList>
          {TABS.map(({ value, Content }) => (
            <TabsContent key={value} value={value}>
              <Content />
            </TabsContent>
          ))}
        </Tabs>
      </PageLayout>
    </AppShell>
  );
}

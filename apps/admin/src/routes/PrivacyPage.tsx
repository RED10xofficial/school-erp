import { useTranslation } from 'react-i18next';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AppShell } from '../components/AppShell';
import { PageHeader, PageLayout } from '../components/PageLayout';
import type { MeUser } from '../lib/auth-api';
import { ConsentsTab } from './ConsentsTab';
import { DataRequestsTab } from './DataRequestsTab';
import { PrivacySettingsTab } from './PrivacySettingsTab';

const TABS = [
  { value: 'requests', Content: DataRequestsTab },
  { value: 'consents', Content: ConsentsTab },
  { value: 'settings', Content: PrivacySettingsTab },
] as const;

/** Privacy: parents' data requests (F30), consents (F28), and contact and retention settings (F29). */
export function PrivacyPage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t } = useTranslation();
  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader title={t('admin.privacy.title')} subtitle={t('admin.privacy.pageSubtitle')} />
        <Tabs defaultValue="requests">
          <TabsList>
            {TABS.map(({ value }) => (
              <TabsTrigger key={value} value={value}>
                {t(`admin.privacy.tab.${value}`)}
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

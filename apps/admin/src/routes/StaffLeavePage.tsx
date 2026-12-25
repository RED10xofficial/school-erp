import { useTranslation } from 'react-i18next';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AppShell } from '../components/AppShell';
import { PageHeader, PageLayout } from '../components/PageLayout';
import type { MeUser } from '../lib/auth-api';
import { StaffLeaveTab } from './StaffLeaveTab';
import { SubstitutesTab } from './SubstitutesTab';

const TABS = [
  { value: 'substitutes', Content: SubstitutesTab },
  { value: 'leave', Content: StaffLeaveTab },
] as const;

/** F40 — teachers' leave, and who takes their lessons. */
export function StaffLeavePage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t } = useTranslation();
  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader title={t('admin.staffLeave.title')} subtitle={t('admin.staffLeave.subtitle')} />
        <Tabs defaultValue="substitutes">
          <TabsList>
            {TABS.map(({ value }) => (
              <TabsTrigger key={value} value={value}>
                {t(`admin.staffLeave.tab.${value}`)}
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

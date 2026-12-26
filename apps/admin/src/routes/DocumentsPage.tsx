import { useTranslation } from 'react-i18next';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AppShell } from '../components/AppShell';
import { PageHeader, PageLayout } from '../components/PageLayout';
import type { MeUser } from '../lib/auth-api';
import { DocumentRequestsTab } from './DocumentRequestsTab';
import { HandbookTab } from './HandbookTab';

const TABS = [
  { value: 'requests', Content: DocumentRequestsTab },
  { value: 'handbook', Content: HandbookTab },
] as const;

/** F57 — documents of each child, and the school's own papers for families. */
export function DocumentsPage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t } = useTranslation();
  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader title={t('admin.documents.title')} subtitle={t('admin.documents.subtitle')} />
        <Tabs defaultValue="requests">
          <TabsList>
            {TABS.map(({ value }) => (
              <TabsTrigger key={value} value={value}>
                {t(`admin.documents.tab.${value}`)}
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

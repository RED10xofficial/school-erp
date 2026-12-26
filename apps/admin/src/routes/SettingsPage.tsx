import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { PageHeader, PageLayout } from '../components/PageLayout';
import type { MeUser } from '../lib/auth-api';
import { AiConnectionForm } from './AiConnectionForm';

export function SettingsPage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t } = useTranslation();
  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader title={t('shell.page.settings')} subtitle={t('admin.settings.subtitle')} />
        <AiConnectionForm />
      </PageLayout>
    </AppShell>
  );
}

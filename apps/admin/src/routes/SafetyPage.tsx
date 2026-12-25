import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AppShell } from '../components/AppShell';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { PageHeader, PageLayout } from '../components/PageLayout';
import type { MeUser } from '../lib/auth-api';
import { reportCardsApi, type ReportSettings } from '../lib/exam-plans-api';
import { CasesTab } from './CasesTab';
import { ChatAccessTab, type ChosenChat } from './ChatAccessTab';
import { ReportSettingsPanel } from './ReportSettingsPanel';

/** F46 — concerns from parents, reported chat messages, and the chats the principal opened. */
export function SafetyPage({ user, onLogout }: { user: MeUser; onLogout: () => Promise<void> }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState('cases');
  const [chat, setChat] = useState<ChosenChat | null>(null);
  const [settings, setSettings] = useState<ReportSettings | null>(null);
  const [failed, setFailed] = useState(false);
  const [choosing, setChoosing] = useState(false);

  const load = useCallback(async () => {
    const res = await reportCardsApi.settings();
    setFailed(!res.ok);
    if (res.ok) setSettings(res.body);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const isPrincipal = settings?.is_principal ?? false;

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader title={t('admin.safety.title')} subtitle={t('admin.safety.subtitle')} />
        {failed ? <ErrorState message={t('admin.safety.error.load')} onRetry={() => void load()} /> : null}
        {settings && settings.principal_user_id === null ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-warning-muted p-4 text-sm text-warning">
            <p className="min-w-0 flex-1">{t('admin.safety.noPrincipal')}</p>
            <Button variant="secondary" size="sm" onClick={() => setChoosing(true)}>
              {t('admin.safety.choosePrincipal')}
            </Button>
          </div>
        ) : null}
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="cases">{t('admin.safety.tab.cases')}</TabsTrigger>
            <TabsTrigger value="chats">{t('admin.safety.tab.chats')}</TabsTrigger>
          </TabsList>
          {/* Loaded again when a principal is chosen: it changes what this account may read. */}
          <TabsContent value="cases">
            <CasesTab
              key={settings?.principal_user_id ?? 'none'}
              canOpenChat={isPrincipal}
              onOpenChat={(next) => {
                setChat(next);
                setTab('chats');
              }}
            />
          </TabsContent>
          <TabsContent value="chats">
            <ChatAccessTab key={settings?.principal_user_id ?? 'none'} chosen={chat} onClearChosen={() => setChat(null)} />
          </TabsContent>
        </Tabs>
      </PageLayout>
      {choosing && settings ? (
        <ReportSettingsPanel
          settings={settings}
          onClose={() => setChoosing(false)}
          onSaved={(next) => {
            setSettings(next);
            setChoosing(false);
          }}
        />
      ) : null}
    </AppShell>
  );
}

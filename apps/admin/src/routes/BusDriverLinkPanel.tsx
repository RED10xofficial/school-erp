import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import type { BusRoute } from '../lib/bus-api';
import { busLiveApi } from '../lib/bus-trip-api';

/** F44 — the private link a driver opens on the phone. Shown once: only its hash is kept. */
export function BusDriverLinkPanel({ route, onClose }: { route: BusRoute; onClose: () => void }) {
  const { t } = useTranslation();
  const [link, setLink] = useState<string | null>(null);
  const [exists, setExists] = useState(Boolean(route.driver_link_at));
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function create() {
    if (exists && !window.confirm(t('admin.bus.link.replaceConfirm'))) return;
    setBusy(true);
    const res = await busLiveApi.createLink(route.id);
    setBusy(false);
    setError(!res.ok);
    if (!res.ok) return;
    setCopied(false);
    setExists(true);
    setLink(`${window.location.origin}/driver#${res.body.key}`);
  }

  async function remove() {
    if (!window.confirm(t('admin.bus.link.removeConfirm'))) return;
    setBusy(true);
    const res = await busLiveApi.removeLink(route.id);
    setBusy(false);
    setError(!res.ok);
    if (!res.ok) return;
    setExists(false);
    setLink(null);
  }

  return (
    <SidePanel
      title={t('admin.bus.link.title', { name: route.name })}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          {exists ? (
            <Button variant="ghost" disabled={busy} onClick={() => void remove()}>
              {t('admin.bus.link.remove')}
            </Button>
          ) : null}
          <Button variant={link ? 'secondary' : 'default'} disabled={busy} onClick={() => void create()}>
            {t(exists ? 'admin.bus.link.replace' : 'admin.bus.link.create')}
          </Button>
        </SidePanelFooter>
      }
    >
      <div className="space-y-4 text-sm text-text">
        {error ? <ErrorState message={t('admin.bus.error.save')} /> : null}
        <p>{t('admin.bus.link.how')}</p>
        <p className="text-text-muted">{t('admin.bus.link.private')}</p>
        {link ? (
          <>
            <Input label={t('admin.bus.link.label')} value={link} readOnly onFocus={(e) => e.target.select()} />
            <Button
              onClick={() =>
                void navigator.clipboard.writeText(link).then(
                  () => setCopied(true),
                  () => setCopied(false),
                )
              }
            >
              {t(copied ? 'admin.bus.link.copied' : 'admin.bus.link.copy')}
            </Button>
            <p className="text-text-muted">{t('admin.bus.link.once')}</p>
          </>
        ) : exists ? (
          <p>{t('admin.bus.link.exists')}</p>
        ) : null}
      </div>
    </SidePanel>
  );
}

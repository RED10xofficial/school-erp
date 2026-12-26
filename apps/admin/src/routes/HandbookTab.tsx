import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FileButton } from '../components/FileButton';
import { FileList } from '../components/FileList';
import { Input } from '../components/Input';
import { PageSurface } from '../components/PageLayout';
import { documentError, documentsApi, type HandbookItem } from '../lib/documents-api';
import { FILE_ACCEPT, uploadFile, type FileRef } from '../lib/files-api';
import { formatStudentDate } from './student-detail-parts';

/** F57 — the handbook, rules and other papers every family can read. */
export function HandbookTab() {
  const { t } = useTranslation();
  const [items, setItems] = useState<HandbookItem[] | null>(null);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<FileRef | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await documentsApi.handbook();
    if (res.ok) setItems(res.body.data);
    else setError('admin.documents.error.load');
  }, []);
  useEffect(() => void load(), [load]);

  async function pick(picked: File) {
    setBusy(true);
    setError(null);
    const res = await uploadFile(picked);
    if (res.ok) setFile(res.file);
    else setError(res.error);
    setBusy(false);
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!file || !title.trim()) return;
    setBusy(true);
    setError(null);
    const res = await documentsApi.addToHandbook(title.trim(), file.id);
    if (res.ok) {
      setTitle('');
      setFile(null);
    } else setError(documentError(res.body.error?.code));
    await load();
    setBusy(false);
  }

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    const res = await documentsApi.removeFromHandbook(id);
    if (!res.ok) setError(documentError(res.body.error?.code));
    setRemoving(null);
    await load();
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t('admin.handbook.hint')}</p>
      {error ? <ErrorState message={t(error)} /> : null}
      <PageSurface className="p-5">
        <form onSubmit={(e) => void add(e)} className="flex flex-col items-start gap-4">
          <Input
            className="w-full max-w-md"
            label={t('admin.handbook.name')}
            value={title}
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          {file ? (
            <FileList files={[file]} onRemove={() => setFile(null)} />
          ) : (
            <FileButton
              label={t(busy ? 'files.adding' : 'files.add')}
              accept={FILE_ACCEPT}
              disabled={busy}
              onPick={(picked) => void pick(picked)}
            />
          )}
          <Button type="submit" disabled={busy || !file || !title.trim()}>
            {t('admin.handbook.add')}
          </Button>
        </form>
      </PageSurface>
      {items?.length === 0 ? <p className="text-sm text-muted-foreground">{t('admin.handbook.empty')}</p> : null}
      {items && items.length > 0 ? (
        <PageSurface>
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-text">{item.title}</p>
                  <FileList files={[item.file]} />
                  <p className="text-muted-foreground">{formatStudentDate(item.added_at)}</p>
                </div>
                {removing === item.id ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span role="alert">{t('admin.handbook.confirm')}</span>
                    <Button size="sm" variant="ghost" onClick={() => setRemoving(null)}>
                      {t('common.cancel')}
                    </Button>
                    <Button size="sm" variant="destructive" disabled={busy} onClick={() => void remove(item.id)}>
                      {t('admin.collect.remove')}
                    </Button>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label={t('files.remove', { name: item.title })}
                    onClick={() => setRemoving(item.id)}
                  >
                    {t('admin.collect.remove')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </PageSurface>
      ) : null}
    </div>
  );
}

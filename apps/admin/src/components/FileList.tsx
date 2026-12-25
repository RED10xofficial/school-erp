import { FileText, Image, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fileSize, loadFile, type FileRef } from '../lib/files-api';

/** Long enough for the new tab to read it. */
const RELEASE_MS = 60_000;

/** F47 — files of a message. A click opens one in a new tab. */
export function FileList({ files, onRemove }: { files: FileRef[] | undefined; onRemove?: (id: string) => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  if (!files?.length) return null;

  async function open(file: FileRef) {
    // Opened now, as browsers refuse a new tab once the click is over.
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    setBusy(file.id);
    setFailed(false);
    const url = await loadFile(file);
    setBusy(null);
    if (!url) {
      tab?.close();
      return setFailed(true);
    }
    if (tab) tab.location.href = url;
    else {
      // The browser blocks new tabs for this site: save the file instead.
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), RELEASE_MS);
  }

  return (
    <div className="flex flex-col gap-1">
      <ul className="flex flex-col gap-1" aria-label={t('files.label')}>
        {files.map((file) => {
          const Icon = file.type === 'application/pdf' ? FileText : Image;
          return (
            <li key={file.id} className="flex items-center gap-1">
              <button
                type="button"
                disabled={busy === file.id}
                onClick={() => void open(file)}
                className="flex min-h-9 min-w-0 items-center gap-2 rounded-md text-left text-sm text-primary hover:underline disabled:opacity-60"
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{file.name}</span>
                <span className="shrink-0 text-muted-foreground">{fileSize(file.size)}</span>
              </button>
              {onRemove ? (
                <button
                  type="button"
                  onClick={() => onRemove(file.id)}
                  aria-label={t('files.remove', { name: file.name })}
                  className="flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-surface-sunken"
                >
                  <X className="size-4" aria-hidden />
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {failed ? (
        <p className="text-sm text-error" role="alert">
          {t('files.error.open')}
        </p>
      ) : null}
    </div>
  );
}

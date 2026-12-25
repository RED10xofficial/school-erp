import { UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { loadFile, type FileRef } from '../lib/files-api';

/** F53 — a photo to know a face by. A click makes it large. */
export function PersonPhoto({ photo, name }: { photo: FileRef; name: string }) {
  const { t } = useTranslation();
  const [url, setUrl] = useState<string | null>(null);
  const [large, setLarge] = useState(false);

  useEffect(() => {
    let current = true;
    let made: string | null = null;
    void loadFile(photo).then((next) => {
      made = next;
      if (current) setUrl(next);
      else if (next) URL.revokeObjectURL(next);
    });
    return () => {
      current = false;
      if (made) URL.revokeObjectURL(made);
    };
    // The file never changes; a refresh of the list gives a new object for the same photo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo.id]);

  if (!url) {
    return (
      <div className="flex size-24 shrink-0 items-center justify-center rounded-md bg-surface-sunken text-muted-foreground">
        <UserRound className="size-8" aria-hidden />
      </div>
    );
  }
  return (
    <button
      type="button"
      aria-expanded={large}
      aria-label={t('admin.collect.photoOf', { name })}
      onClick={() => setLarge((now) => !now)}
      className={large ? 'w-full' : 'shrink-0'}
    >
      <img src={url} alt="" className={large ? 'max-h-96 w-full rounded-md object-contain' : 'size-24 rounded-md object-cover'} />
    </button>
  );
}

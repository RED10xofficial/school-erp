import { type Dispatch, type SetStateAction, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FILE_ACCEPT, MAX_FILES, uploadFile, type FileRef } from '../lib/files-api';
import { FileButton } from './FileButton';
import { FileList } from './FileList';

type AttachmentsFieldProps = {
  value: FileRef[];
  onChange: Dispatch<SetStateAction<FileRef[]>>;
  /** The form cannot be sent while a file is being added. */
  busy: boolean;
  onBusy: (busy: boolean) => void;
  /** The reminder about photos of children; not for papers of a family. */
  photoNote?: boolean;
};

/** F47 — PDFs and photos of an announcement. A file is stored when chosen and sent with the form. */
export function AttachmentsField({ value, onChange, busy, onBusy, photoNote = true }: AttachmentsFieldProps) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);

  async function add(picked: File) {
    setError(null);
    onBusy(true);
    const res = await uploadFile(picked);
    onBusy(false);
    if (res.ok) onChange((files) => [...files, res.file]);
    else setError(res.error);
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="pb-2 text-sm font-medium text-text">{t('files.label')}</legend>
      <FileList files={value} onRemove={(id) => onChange((files) => files.filter((file) => file.id !== id))} />
      {value.length < MAX_FILES ? (
        <div>
          <FileButton
            label={t(busy ? 'files.adding' : 'files.add')}
            accept={FILE_ACCEPT}
            disabled={busy}
            onPick={(file) => void add(file)}
          />
        </div>
      ) : null}
      {error ? (
        <p className="text-sm text-error" role="alert">
          {t(error)}
        </p>
      ) : null}
      <p className="text-sm text-muted-foreground">{t('files.hint', { count: MAX_FILES })}</p>
      {photoNote ? <p className="text-sm text-muted-foreground">{t('admin.files.photoConsent')}</p> : null}
    </fieldset>
  );
}

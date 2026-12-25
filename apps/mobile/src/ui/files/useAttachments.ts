import { useState } from 'react';
import { Alert, Platform } from 'react-native';
import { useTranslation } from 'react-i18next';

import { MAX_FILES, uploadFileMobile, type FileRef } from '../../api/files';
import { pickFile, type FileSource } from '../../lib/pick-file';

/** F47 — the files of something that is being written. A file is stored when chosen, and sent with the text. */
export function useAttachments(initial: FileRef[] = []) {
  const { t } = useTranslation();
  const [files, setFiles] = useState(initial);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(source: FileSource) {
    setAdding(true);
    setError(null);
    try {
      const picked = await pickFile(source);
      if (picked && 'error' in picked) setError(picked.error);
      else if (picked) {
        const result = await uploadFileMobile(picked.file.name, picked.file.bytes);
        if (result.ok) setFiles((now) => [...now, result.file]);
        else setError(result.error);
      }
    } catch {
      setError('files.error.add');
    }
    setAdding(false);
  }

  /** Android shows at most three buttons; there, tapping outside closes the question. */
  const choose = () =>
    Alert.alert(
      t('files.add'),
      t('files.hint', { count: MAX_FILES }),
      [
        { text: t('files.source.camera'), onPress: () => void add('camera') },
        { text: t('files.source.photo'), onPress: () => void add('photo') },
        { text: t('files.source.pdf'), onPress: () => void add('pdf') },
        ...(Platform.OS === 'ios' ? [{ text: t('common.cancel'), style: 'cancel' as const }] : []),
      ],
      { cancelable: true },
    );

  return {
    files,
    adding,
    error,
    full: files.length >= MAX_FILES,
    choose,
    remove: (id: string) => setFiles((now) => now.filter((file) => file.id !== id)),
    clear: () => setFiles([]),
  };
}

export type Attachments = ReturnType<typeof useAttachments>;

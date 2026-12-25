import { Directory, File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { downloadFileMobile, type FileRef } from '../api/files';

/**
 * F47 — the file last opened, for the photo viewer and the share sheet. One at a time and never
 * kept: it is cleared when a photo is closed, when another file is opened and when the app starts.
 */
const folder = () => new Directory(Paths.cache, 'opened-files');

export function clearOpenedFiles(): void {
  try {
    if (folder().exists) folder().delete();
  } catch {
    // Tried again at the next chance.
  }
}

export async function fetchToOpen(file: FileRef): Promise<string> {
  return saveToOpen(file.name, await downloadFileMobile(file.id));
}

export function saveToOpen(name: string, bytes: Uint8Array): string {
  clearOpenedFiles();
  folder().create({ intermediates: true, idempotent: true });
  const local = new File(folder(), name);
  local.create();
  local.write(bytes);
  return local.uri;
}

/** The phone's own sheet: open in another app, save or send. */
export const shareFile = (uri: string, file: FileRef) =>
  shareAsync(uri, { mimeType: file.type, UTI: file.type === 'application/pdf' ? 'com.adobe.pdf' : 'public.image' });

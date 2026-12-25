import { getDocumentAsync } from 'expo-document-picker';
import { shareAsync } from 'expo-sharing';

import { saveToOpen } from './opened-files';
import { fileName } from './share-pdf';
import { readAndDiscard } from './pick-file';

const EXCEL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** The phone's own sheet: open the file in Excel or Google Sheets, save it or send it. */
export async function shareSpreadsheet(bytes: Uint8Array, nameParts: string[]): Promise<void> {
  const uri = saveToOpen(fileName(nameParts, 'xlsx'), bytes);
  await shareAsync(uri, { mimeType: EXCEL, UTI: 'org.openxmlformats.spreadsheetml.sheet' });
}

/** Any file can be chosen, as some apps do not say that a file is from Excel; the server looks at it. */
export async function pickSpreadsheet(): Promise<Uint8Array<ArrayBuffer> | null> {
  const asset = (await getDocumentAsync({ type: '*/*' })).assets?.[0];
  return asset ? readAndDiscard(asset.uri) : null;
}

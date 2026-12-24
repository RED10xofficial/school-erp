import { Directory, File, Paths } from 'expo-file-system';
import { printToFileAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';

/** A4 in points. */
const PAGE = { width: 595, height: 842 };
const MARGIN = 45;

/** Letters of any script, digits and spaces; the rest can break a file name. */
export function pdfName(parts: string[]): string {
  const name = parts
    .join(' ')
    .replace(/[^\p{L}\p{M}\p{N} -]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${name.slice(0, 80) || 'report'}.pdf`;
}

/** Turns the page into a PDF and lets the parent open, save or send it. */
export async function shareReportCard(html: string, nameParts: string[]): Promise<void> {
  const { uri } = await printToFileAsync({
    html,
    ...PAGE,
    margins: { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN },
  });
  // One folder, emptied each time, so old cards do not pile up on the phone.
  const folder = new Directory(Paths.cache, 'report-cards');
  if (folder.exists) folder.delete();
  folder.create();
  const pdf = new File(folder, pdfName(nameParts));
  await new File(uri).move(pdf);
  await shareAsync(pdf.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
}

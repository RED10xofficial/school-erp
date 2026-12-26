import type { ImportKind, ImportRow } from './import-api';

/** F27 — reads the office's spreadsheet export and writes the template and sign-in files. */

type Column = { key: string; required: boolean };

/** Column headings in the file are the keys written as words, e.g. guardian2_email → "Guardian 2 email". */
export const IMPORT_COLUMNS: Record<ImportKind, Column[]> = {
  students: [
    { key: 'student_name', required: true },
    { key: 'admission_no', required: true },
    { key: 'class', required: true },
    { key: 'division', required: true },
    { key: 'guardian_name', required: true },
    { key: 'guardian_email', required: true },
    { key: 'guardian_phone', required: false },
    { key: 'guardian2_name', required: false },
    { key: 'guardian2_email', required: false },
    { key: 'guardian2_phone', required: false },
  ],
  teachers: [
    { key: 'teacher_name', required: true },
    { key: 'email', required: true },
  ],
};

export const IMPORT_ROWS_MAX = 200;
const CELL_MAX = 200;

export function columnHeading(key: string): string {
  const words = key.replace(/_/g, ' ').replace(/(\d)/, ' $1');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function headingKey(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .replace(/_(\d)/, '$1');
}

export type ImportFileError =
  | { code: 'excelFile' | 'encoding' | 'empty' | 'tooManyRows' }
  | { code: 'missingColumns'; columns: string[] }
  | { code: 'cellTooLong'; row: number };

export type ParsedImportFile =
  { ok: true; rows: ImportRow[]; ignoredColumns: string[] } | { ok: false; error: ImportFileError };

/** Splits CSV text (RFC 4180 quoting) into records. */
function splitRecords(text: string, delimiter: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (text[i + 1] === '"') {
        value += '"';
        i += 1;
      } else quoted = false;
    } else if (ch === '"' && value === '') quoted = true;
    else if (ch === delimiter) {
      record.push(value);
      value = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      record.push(value);
      records.push(record);
      record = [];
      value = '';
    } else value += ch;
  }
  if (value !== '' || record.length > 0) records.push([...record, value]);
  return records;
}

/** Excel saves CSV with commas, semicolons or tabs depending on the computer's region. */
function detectDelimiter(text: string): string {
  const heading = text.split(/[\r\n]/, 1)[0] ?? '';
  const count = (d: string) => heading.split(d).length;
  return [',', ';', '\t'].reduce((best, d) => (count(d) > count(best) ? d : best));
}

export function parseImportFile(bytes: Uint8Array, kind: ImportKind): ParsedImportFile {
  const fail = (error: ImportFileError): ParsedImportFile => ({ ok: false, error });
  // .xlsx is a zip ("PK"); old .xls starts with D0 CF.
  if ((bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) {
    return fail({ code: 'excelFile' });
  }
  let text: string;
  try {
    const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
    text = new TextDecoder(utf16 ? 'utf-16le' : 'utf-8', { fatal: true }).decode(bytes);
  } catch {
    return fail({ code: 'encoding' });
  }

  const [heading, ...records] = splitRecords(text, detectDelimiter(text));
  const columns = IMPORT_COLUMNS[kind];
  const keys = (heading ?? []).map(headingKey);
  const missing = columns.filter((c) => c.required && !keys.includes(c.key));
  if (missing.length > 0) {
    return fail({ code: 'missingColumns', columns: missing.map((c) => columnHeading(c.key)) });
  }

  const rows: ImportRow[] = [];
  for (const [i, record] of records.entries()) {
    if (record.every((value) => value.trim() === '')) continue;
    // The heading is row 1, so this is the row number the office sees in the spreadsheet.
    const row: ImportRow = { row: i + 2 };
    for (const { key } of columns) {
      const value = (record[keys.indexOf(key)] ?? '').trim();
      if (value.length > CELL_MAX) return fail({ code: 'cellTooLong', row: row.row });
      row[key] = value;
    }
    rows.push(row);
  }
  if (rows.length === 0) return fail({ code: 'empty' });
  if (rows.length > IMPORT_ROWS_MAX) return fail({ code: 'tooManyRows' });
  const known = new Set(columns.map((c) => c.key));
  const ignoredColumns = (heading ?? []).filter((h, i) => h.trim() && !known.has(keys[i]!));
  return { ok: true, rows, ignoredColumns };
}

/** Builds a CSV that Excel opens correctly, including Malayalam names. */
export function toCsv(records: string[][]): string {
  const cell = (value: string) => {
    // A leading = + - @ would run as a formula when the file is opened in Excel.
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[",;\r\n\t]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return `\uFEFF${records.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}

export const downloadCsv = (filename: string, records: string[][]): void =>
  downloadBlob(filename, new Blob([toCsv(records)], { type: 'text/csv;charset=utf-8' }));

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

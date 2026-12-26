/**
 * F54 — reads and writes simple Excel files (.xlsx): sheets of plain cells. An .xlsx file is a
 * zip of XML files. Files come from outside, so every size is limited and nothing is trusted.
 */

/** A date is `YYYY-MM-DD`; Excel shows it in the way of the computer. */
export type XlsxCell = string | number | { date: string } | null;
/** `row` is the number shown in Excel. Cells are text, as stored; an empty cell is ''. */
export type XlsxRow = { row: number; cells: string[] };

const MAX_UNPACKED = 4 * 1024 * 1024;
const MAX_ROW = 2000;
const MAX_COLUMNS = 50;

const enc = new TextEncoder();

// --- Writing ---

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Stored, not compressed: a class list is only a few kilobytes. */
function zip(files: [name: string, text: string][]): Uint8Array {
  const parts: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const [name, text] of files) {
    const [path, data] = [enc.encode(name), enc.encode(text)];
    // Version, flags, method 0, time, date (1 January 1980), checksum, two sizes, name length.
    const common = new DataView(new ArrayBuffer(26));
    common.setUint16(0, 20, true);
    common.setUint16(8, 0x21, true);
    common.setUint32(10, crc32(data), true);
    common.setUint32(14, data.length, true);
    common.setUint32(18, data.length, true);
    common.setUint16(22, path.length, true);
    const shared = new Uint8Array(common.buffer);
    const local = new Uint8Array(30);
    new DataView(local.buffer).setUint32(0, 0x04034b50, true);
    local.set(shared, 4);
    const central = new Uint8Array(46);
    const view = new DataView(central.buffer);
    view.setUint32(0, 0x02014b50, true);
    view.setUint16(4, 20, true);
    central.set(shared, 6);
    view.setUint32(42, offset, true);
    parts.push(local, path, data);
    directory.push(central, path);
    offset += local.length + path.length + data.length;
  }
  const size = directory.reduce((sum, p) => sum + p.length, 0);
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, files.length, true);
  view.setUint16(10, files.length, true);
  view.setUint32(12, size, true);
  view.setUint32(16, offset, true);
  return join([...parts, ...directory, end]);
}

function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
/** Control characters are not allowed in XML at all. */
const escapeXml = (text: string) =>
  // eslint-disable-next-line no-control-regex
  text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => ESCAPES[c]!);

const column = (i: number) => String.fromCharCode(65 + i);
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';

type XlsxLayout = { widths: number[]; boldRows: number[] };
/** `boldRows` count from 1. At most 26 columns. Text is never read as a formula. */
export type XlsxSheet = XlsxLayout & { name: string; rows: XlsxCell[][] };

/** Days since 30 December 1899, as Excel counts them. */
const excelDay = (iso: string) => Date.parse(iso) / 86_400_000 + 25_569;

function sheetXml({ rows, ...options }: XlsxSheet): string {
  const cells = rows.map((row, r) => {
    const style = options.boldRows.includes(r + 1) ? ' s="1"' : '';
    const tds = row.map((value, i) => {
      const at = `r="${column(i)}${r + 1}"${style}`;
      if (value === null || value === '') return '';
      if (typeof value === 'number') return `<c ${at}><v>${value}</v></c>`;
      if (typeof value === 'object') return `<c r="${column(i)}${r + 1}" s="2"><v>${excelDay(value.date)}</v></c>`;
      return `<c ${at} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
    });
    return `<row r="${r + 1}">${tds.join('')}</row>`;
  });
  const widths = options.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`);
  return `${HEAD}<worksheet xmlns="${MAIN}"><cols>${widths.join('')}</cols><sheetData>${cells.join('')}</sheetData></worksheet>`;
}

export const writeXlsx = (rows: XlsxCell[][], layout: XlsxLayout): Uint8Array => writeWorkbook([{ name: 'Marks', rows, ...layout }]);

/** Sheet names: at most 31 characters, without the characters []:*?/ and backslash. */
export function writeWorkbook(sheets: XlsxSheet[]): Uint8Array {
  const each = (make: (sheet: XlsxSheet, n: number) => string) => sheets.map((sheet, i) => make(sheet, i + 1)).join('');
  const font = (extra: string) => `<font>${extra}<sz val="11"/><name val="Calibri"/></font>`;
  return zip([
    [
      '[Content_Types].xml',
      `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${each((_, n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    ],
    [
      '_rels/.rels',
      `${HEAD}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      'xl/workbook.xml',
      `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${OFFICE}"><sheets>${each((s, n) => `<sheet name="${escapeXml(s.name)}" sheetId="${n}" r:id="rId${n}"/>`)}</sheets></workbook>`,
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">${each((_, n) => `<Relationship Id="rId${n}" Type="${OFFICE}/worksheet" Target="worksheets/sheet${n}.xml"/>`)}<Relationship Id="rId${sheets.length + 1}" Type="${OFFICE}/styles" Target="styles.xml"/></Relationships>`,
    ],
    [
      'xl/styles.xml',
      `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="2">${font('')}${font('<b/>')}</fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ],
    ...sheets.map((sheet, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheet)]),
  ]);
}

// --- Reading ---

type ZipEntry = { method: number; start: number; size: number };

function zipEntries(bytes: Uint8Array): Map<string, ZipEntry> | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  const lowest = Math.max(0, end - 0xffff);
  while (end >= lowest && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < lowest) return null;
  const entries = new Map<string, ZipEntry>();
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n -= 1) {
    if (view.getUint32(at, true) !== 0x02014b50) return null;
    const [name, extra, comment] = [28, 30, 32].map((o) => view.getUint16(at + o, true)) as [number, number, number];
    const header = view.getUint32(at + 42, true);
    if (view.getUint32(header, true) !== 0x04034b50) return null;
    entries.set(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + name)), {
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      start: header + 30 + view.getUint16(header + 26, true) + view.getUint16(header + 28, true),
    });
    at += 46 + name + extra + comment;
  }
  return entries;
}

/** Null when the file is not there or unpacks to more than the limit. */
async function unpack(bytes: Uint8Array, entry: ZipEntry | undefined): Promise<string | null> {
  if (!entry) return null;
  const data = bytes.slice(entry.start, entry.start + entry.size);
  if (entry.method === 0) return data.length > MAX_UNPACKED ? null : new TextDecoder().decode(data);
  if (entry.method !== 8) return null;
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = (await reader.read()) as { done: boolean; value?: Uint8Array };
    if (done || !value) break;
    size += value.length;
    if (size > MAX_UNPACKED) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  return new TextDecoder().decode(join(parts));
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescapeXml = (text: string) =>
  text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,4});/gi, (whole, name: string) => {
    if (!name.startsWith('#')) return ENTITIES[name] ?? whole;
    const point = name[1]!.toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
  });

type Tag = { name: string; closing: boolean; empty: boolean; attr: (key: string) => string | undefined };

/** Goes through the tags once, in order; `text` is what stands before the tag. */
function* walk(xml: string): Generator<{ text: string; tag: Tag }> {
  const pattern = /<([^<>]*)>/g;
  let last = 0;
  for (let m = pattern.exec(xml); m; m = pattern.exec(xml)) {
    const inner = m[1]!;
    const closing = inner.startsWith('/');
    // Some programs write <x:row> for <row>.
    const name = (/^\/?([^\s/]*)/.exec(inner)?.[1] ?? '').replace(/^.*:/, '');
    const attr = (key: string) => {
      const found = inner.split(` ${key}="`)[1];
      return found === undefined ? undefined : unescapeXml(found.slice(0, found.indexOf('"')));
    };
    yield { text: xml.slice(last, m.index), tag: { name, closing, empty: inner.endsWith('/'), attr } };
    last = pattern.lastIndex;
  }
}

function sharedStrings(xml: string): string[] {
  const out: string[] = [];
  let current = '';
  let phonetic = false;
  for (const { text, tag } of walk(xml)) {
    if (tag.name === 'rPh') phonetic = !tag.closing && !tag.empty;
    else if (tag.name === 't' && tag.closing && !phonetic) current += unescapeXml(text);
    else if (tag.name === 'si') {
      if (tag.closing || tag.empty) out.push(current);
      current = '';
    }
  }
  return out;
}

/** 'C12' → 2; null when there is no letter. */
function columnIndex(ref: string): number | null {
  const letters = /^[A-Z]{1,3}/.exec(ref)?.[0];
  return letters ? [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 : null;
}

function sheetRows(xml: string, strings: string[]): XlsxRow[] {
  const rows: XlsxRow[] = [];
  let row: XlsxRow = { row: 0, cells: [] };
  let next = 0;
  let at = 0;
  let type = '';
  let value = '';
  for (const { text, tag } of walk(xml)) {
    if (tag.name === 'row') {
      if (tag.closing) {
        if (row.cells.some((c) => c.trim())) rows.push(row);
        continue;
      }
      row = { row: Number(tag.attr('r')) || row.row + 1, cells: [] };
      next = 0;
      if (row.row > MAX_ROW) break;
    } else if (tag.name === 'c') {
      if (!tag.closing) {
        at = columnIndex(tag.attr('r') ?? '') ?? next;
        next = at + 1;
        type = tag.attr('t') ?? 'n';
        value = '';
      }
      if ((tag.closing || tag.empty) && at < MAX_COLUMNS) {
        while (row.cells.length < at) row.cells.push('');
        row.cells[at] = type === 's' ? (strings[Number(value)] ?? '') : value;
      }
    } else if (tag.closing && (tag.name === 'v' || tag.name === 't')) value += unescapeXml(text);
  }
  return rows;
}

/** The filled rows of the first visible sheet, or null when this is not a readable .xlsx file. */
export async function readXlsx(bytes: Uint8Array): Promise<XlsxRow[] | null> {
  try {
    const entries = zipEntries(bytes);
    if (!entries) return null;
    const [workbook, links] = await Promise.all([
      unpack(bytes, entries.get('xl/workbook.xml')),
      unpack(bytes, entries.get('xl/_rels/workbook.xml.rels')),
    ]);
    if (!workbook || !links) return null;
    const sheet = [...walk(workbook)].find(({ tag }) => tag.name === 'sheet' && !tag.closing && !/hidden/i.test(tag.attr('state') ?? ''));
    const link = [...walk(links)].find(({ tag }) => tag.name === 'Relationship' && tag.attr('Id') === sheet?.tag.attr('r:id'));
    const target = link?.tag.attr('Target');
    if (!target) return null;
    const stringsEntry = entries.get('xl/sharedStrings.xml');
    const [xml, strings] = await Promise.all([
      unpack(bytes, entries.get(target.startsWith('/') ? target.slice(1) : `xl/${target}`)),
      stringsEntry ? unpack(bytes, stringsEntry) : '',
    ]);
    return xml === null || strings === null ? null : sheetRows(xml, sharedStrings(strings));
  } catch {
    // A damaged file: offsets outside it, or data that does not unpack.
    return null;
  }
}

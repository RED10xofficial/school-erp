import { describe, expect, it } from 'vitest';
import { columnHeading, IMPORT_COLUMNS, parseImportFile, toCsv } from './import-file';

const bytes = (text: string) => new TextEncoder().encode(text);
const HEAD = 'Student name,Admission no,Class,Division,Guardian name,Guardian email';

describe('parseImportFile', () => {
  it('reads quoted cells, Malayalam, blank lines and a byte-order mark, keeping sheet row numbers', () => {
    const parsed = parseImportFile(
      bytes(
        `\uFEFF${HEAD}\r\n"Jose, Anu",A1,Class 5,A,"Mary ""M"" Jose",m@x.com\r\n,,,,,\r\nഅനു,A2,Class 5,A,Mary,m@x.com`
      ),
      'students'
    );
    if (!parsed.ok) throw new Error(parsed.error.code);
    expect(parsed.rows.map((r) => r.row)).toEqual([2, 4]);
    expect(parsed.rows[0]).toMatchObject({
      student_name: 'Jose, Anu',
      guardian_name: 'Mary "M" Jose',
    });
    expect(parsed.rows[1]).toMatchObject({ student_name: 'അനു', guardian_phone: '' });
  });

  it('accepts semicolon and tab files, any column order, and reports columns it ignored', () => {
    for (const d of [';', '\t']) {
      const parsed = parseImportFile(
        bytes(`EMAIL${d}Teacher Name${d}Salary\na@x.com${d}Anil${d}5`),
        'teachers'
      );
      expect(parsed).toEqual({
        ok: true,
        rows: [{ row: 2, teacher_name: 'Anil', email: 'a@x.com' }],
        ignoredColumns: ['Salary'],
      });
    }
  });

  it('reads back every heading the template writes', () => {
    const keys = IMPORT_COLUMNS.students.map((c) => c.key);
    expect(columnHeading('guardian2_name')).toBe('Guardian 2 name');
    const parsed = parseImportFile(bytes(toCsv([keys.map(columnHeading), keys])), 'students');
    if (!parsed.ok) throw new Error(parsed.error.code);
    expect(parsed.rows[0]).toEqual({ row: 2, ...Object.fromEntries(keys.map((k) => [k, k])) });
    expect(parsed.ignoredColumns).toEqual([]);
  });

  it('explains files it cannot use', () => {
    const code = (b: Uint8Array) => {
      const parsed = parseImportFile(b, 'students');
      return parsed.ok ? 'ok' : parsed.error.code;
    };
    expect(code(Uint8Array.from([0x50, 0x4b, 3, 4]))).toBe('excelFile');
    expect(code(Uint8Array.from([0x41, 0xe9, 0x41]))).toBe('encoding');
    expect(code(bytes(''))).toBe('missingColumns');
    expect(code(bytes(`${HEAD}\n`))).toBe('empty');
    expect(code(bytes(`${HEAD}\n${'a,b,c,d,e,f\n'.repeat(201)}`))).toBe('tooManyRows');
    expect(code(bytes(`${HEAD}\n${'a'.repeat(201)},b,c,d,e,f`))).toBe('cellTooLong');
    expect(parseImportFile(bytes('Student name,Class\nA,B'), 'students')).toEqual({
      ok: false,
      error: {
        code: 'missingColumns',
        columns: ['Admission no', 'Division', 'Guardian name', 'Guardian email'],
      },
    });
  });
});

describe('toCsv', () => {
  it('quotes cells and stops names from running as formulas', () => {
    expect(toCsv([['=HYPERLINK(1)', 'a,b', 'x"y,']])).toBe(
      `\uFEFF'=HYPERLINK(1),"a,b","x""y,"\r\n`
    );
  });
});

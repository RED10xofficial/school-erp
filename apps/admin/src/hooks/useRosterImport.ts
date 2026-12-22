import { useEffect, useRef, useState } from 'react';
import { generateSecurePassword } from '../lib/generate-password';
import {
  IMPORT_BATCH,
  importApi,
  type ImportCheckRow,
  type ImportKind,
  type ImportResultRow,
  type ImportRow,
} from '../lib/import-api';
import { downloadCsv, parseImportFile, type ImportFileError } from '../lib/import-file';

export type CheckedFile = {
  name: string;
  rows: ImportRow[];
  checks: Map<number, ImportCheckRow>;
  newEmails: Set<string>;
  ignoredColumns: string[];
};

/** Accounts linked to a row, as {name, email}, in file order. */
function rowAccounts(kind: ImportKind, row: ImportRow) {
  const pairs =
    kind === 'teachers'
      ? [['teacher_name', 'email']]
      : [
          ['guardian_name', 'guardian_email'],
          ['guardian2_name', 'guardian2_email'],
        ];
  return pairs
    .map(([name, email]) => ({
      name: String(row[name!]),
      email: String(row[email!]).toLowerCase(),
    }))
    .filter((account) => account.email);
}

/** Starts with a letter or digit, so spreadsheets never read the password as a formula. */
function newPassword(): string {
  let password = generateSecurePassword();
  while (!/^[a-z0-9]/i.test(password)) password = generateSecurePassword();
  return password;
}

/** F27 — check a file, then save it in small batches that can be continued after a failure. */
export function useRosterImport(kind: ImportKind) {
  const [file, setFile] = useState<CheckedFile | null>(null);
  const [fileError, setFileError] = useState<ImportFileError | null>(null);
  const [phase, setPhase] = useState<'idle' | 'checking' | 'saving'>('idle');
  const [requestFailed, setRequestFailed] = useState(false);
  const [results, setResults] = useState<Map<number, ImportResultRow['status']>>(new Map());
  const [liveEmails, setLiveEmails] = useState<Set<string>>(new Set());
  const [downloaded, setDownloaded] = useState(false);
  // One password per email for as long as the page is open: if a reply is lost after the server
  // saved the row, trying again still leaves the office with the password that works.
  const passwords = useRef(new Map<string, string>());

  const unsaved = phase === 'saving' || (liveEmails.size > 0 && !downloaded);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  function reset() {
    setFile(null);
    setFileError(null);
    setRequestFailed(false);
    setResults(new Map());
    setLiveEmails(new Set());
    setDownloaded(false);
  }

  async function chooseFile(picked: File) {
    reset();
    setPhase('checking');
    const parsed = parseImportFile(new Uint8Array(await picked.arrayBuffer()), kind);
    if (!parsed.ok) {
      setFileError(parsed.error);
    } else {
      const res = await importApi.check(kind, parsed.rows);
      if (res?.ok) {
        setFile({
          name: picked.name,
          rows: parsed.rows,
          checks: new Map(res.body.rows.map((r) => [r.row, r])),
          newEmails: new Set(res.body.new_emails),
          ignoredColumns: parsed.ignoredColumns,
        });
      } else setRequestFailed(true);
    }
    setPhase('idle');
  }

  const readyRows = file ? file.rows.filter((r) => file.checks.get(r.row)?.status === 'ready') : [];
  const isDone = (row: ImportRow) => {
    const status = results.get(row.row);
    return status === 'created' || status === 'exists';
  };
  const pendingRows = readyRows.filter((r) => !isDone(r));

  /** Saves every ready row not saved yet; also used to continue after a failure. */
  async function save() {
    if (!file) return;
    setPhase('saving');
    setRequestFailed(false);
    for (let i = 0; i < pendingRows.length; i += IMPORT_BATCH) {
      const batch = pendingRows.slice(i, i + IMPORT_BATCH);
      const batchPasswords: Record<string, string> = {};
      for (const { email } of batch.flatMap((row) => rowAccounts(kind, row))) {
        if (!file.newEmails.has(email)) continue;
        if (!passwords.current.has(email)) passwords.current.set(email, newPassword());
        batchPasswords[email] = passwords.current.get(email)!;
      }
      const res = await importApi.save(kind, batch, batchPasswords);
      if (!res?.ok) {
        setRequestFailed(true);
        break;
      }
      const saved = res.body.rows;
      const live = saved.flatMap((r) => r.new_emails);
      for (const r of saved) {
        // Ready at the check but already there now: an earlier try saved it and its reply was lost.
        const row = r.status === 'exists' ? batch.find((b) => b.row === r.row) : undefined;
        if (row)
          live.push(
            ...rowAccounts(kind, row)
              .map((a) => a.email)
              .filter((e) => file.newEmails.has(e))
          );
      }
      setResults((prev) => new Map([...prev, ...saved.map((r) => [r.row, r.status] as const)]));
      if (live.length > 0) {
        setLiveEmails((prev) => new Set([...prev, ...live]));
        setDownloaded(false);
      }
    }
    setPhase('idle');
  }

  /** headings: name, email, password, and (for students) the children. */
  function downloadSignIns(headings: string[]) {
    if (!file) return;
    const people = new Map<string, { name: string; children: string[] }>();
    for (const row of file.rows) {
      for (const { name, email } of rowAccounts(kind, row)) {
        if (!liveEmails.has(email)) continue;
        const person = people.get(email) ?? { name, children: [] };
        if (kind === 'students' && isDone(row)) person.children.push(String(row.student_name));
        people.set(email, person);
      }
    }
    downloadCsv(`classsync-sign-in-${kind}.csv`, [
      headings,
      ...[...people].map(([email, { name, children }]) => [
        name,
        email,
        passwords.current.get(email) ?? '',
        ...(kind === 'students' ? [children.join(', ')] : []),
      ]),
    ]);
    setDownloaded(true);
  }

  return {
    file,
    fileError,
    phase,
    requestFailed,
    results,
    readyCount: readyRows.length,
    pendingCount: pendingRows.length,
    newAccountCount: liveEmails.size,
    downloaded,
    unsaved,
    chooseFile,
    save,
    reset,
    downloadSignIns,
  };
}

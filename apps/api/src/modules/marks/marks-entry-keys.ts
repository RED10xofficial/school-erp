export type MarksEntryRecord = {
  student_id: string;
  assignment_id: string;
  score: number | null;
  feedback: string | null;
  status: 'draft' | 'published';
  published_at: string | null;
  updated_at: string;
  defined_exam_id?: string | null;
};

const P = { entry: 'marks:entry:' };

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

export async function putMarksEntryJson(kv: KVNamespace, key: string, value: MarksEntryRecord): Promise<void> {
  await kv.put(key, JSON.stringify(value));
}

/** undefined scope = F9 legacy key; null = ad-hoc; string = defined exam id */
export function marksEntryKey(
  assignmentId: string,
  studentId: string,
  definedExamId?: string | null,
): string {
  if (definedExamId === undefined) {
    return `${P.entry}${assignmentId}:${studentId}`;
  }
  const segment = definedExamId === null ? 'adhoc' : definedExamId;
  return `${P.entry}${assignmentId}:${segment}:${studentId}`;
}

export async function getMarksEntryForScope(
  kv: KVNamespace,
  assignmentId: string,
  studentId: string,
  definedExamId: string | null | undefined,
): Promise<MarksEntryRecord | null> {
  return getJson<MarksEntryRecord>(kv, marksEntryKey(assignmentId, studentId, definedExamId));
}

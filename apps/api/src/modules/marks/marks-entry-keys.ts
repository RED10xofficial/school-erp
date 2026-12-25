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
  const { status, score, published_at } = value;
  await kv.put(key, JSON.stringify(value), { metadata: { status, score, published_at } });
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

/** One mark without its feedback, as kept on the key itself. */
type MarkMeta = Pick<MarksEntryRecord, 'status' | 'score' | 'published_at'>;
export type AssignmentMark = MarkMeta & {
  student_id: string;
  /** undefined = F9 legacy key; null = ad-hoc; string = defined exam id */
  exam_id: string | null | undefined;
};

/**
 * All marks of these children in one class and subject: exams and marks outside an exam together,
 * drafts included. What is needed is on the keys, so a class with many exams takes one list and
 * not a read for each mark.
 */
export async function listAssignmentMarks(
  kv: KVNamespace,
  assignmentId: string,
  studentIds: string[],
  openExamIds: string[],
): Promise<AssignmentMark[]> {
  const wanted = new Map<string, Pick<AssignmentMark, 'student_id' | 'exam_id'>>();
  for (const exam_id of [undefined, null, ...openExamIds]) {
    for (const student_id of studentIds) {
      wanted.set(marksEntryKey(assignmentId, student_id, exam_id), { student_id, exam_id });
    }
  }
  const out: AssignmentMark[] = [];
  let cursor: string | undefined;
  do {
    const page = await kv.list<MarkMeta>({ prefix: `${P.entry}${assignmentId}:`, cursor });
    await Promise.all(
      page.keys.map(async ({ name, metadata }) => {
        const whose = wanted.get(name);
        if (!whose) return;
        // Marks saved before this was kept on the key have to be read.
        const mark = metadata ?? (await getJson<MarksEntryRecord>(kv, name));
        if (!mark) return;
        const { status, score, published_at } = mark;
        out.push({ ...whose, status, score, published_at });
      }),
    );
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out;
}

export type PublishedMark = AssignmentMark & { published_at: string };

/** What parents may see, the newest first. */
export function publishedMarks(marks: AssignmentMark[]): PublishedMark[] {
  return marks
    .filter((mark): mark is PublishedMark => mark.status === 'published' && mark.published_at !== null)
    .sort((a, b) => b.published_at.localeCompare(a.published_at));
}

/** The newest published mark of each child. Its score is null for a child who was absent. */
export function newestByStudent(marks: AssignmentMark[]): Map<string, PublishedMark> {
  const newest = new Map<string, PublishedMark>();
  for (const mark of publishedMarks(marks)) {
    if (!newest.has(mark.student_id)) newest.set(mark.student_id, mark);
  }
  return newest;
}

export async function getMarksEntryForScope(
  kv: KVNamespace,
  assignmentId: string,
  studentId: string,
  definedExamId: string | null | undefined,
): Promise<MarksEntryRecord | null> {
  return getJson<MarksEntryRecord>(kv, marksEntryKey(assignmentId, studentId, definedExamId));
}

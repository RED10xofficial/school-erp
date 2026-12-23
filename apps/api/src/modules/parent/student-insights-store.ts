export type StudentActivityRecord = {
  id: string;
  title: string;
  subtitle: string;
  icon: 'sports' | 'arts' | 'music' | 'other';
};

export type StudentInsightsRecord = {
  study_hours_today: number;
  study_hours_date: string;
  activities: StudentActivityRecord[];
};

const P = { insights: 'student:insights:' };

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function putJson(kv: KVNamespace, key: string, value: unknown): Promise<void> {
  await kv.put(key, JSON.stringify(value));
}

function insightsKey(studentId: string) {
  return `${P.insights}${studentId}`;
}

function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

export async function getStudentInsights(
  kv: KVNamespace,
  studentId: string,
): Promise<StudentInsightsRecord> {
  const row = await getJson<StudentInsightsRecord>(kv, insightsKey(studentId));
  const today = todayUtc();
  if (!row) {
    return { study_hours_today: 0, study_hours_date: today, activities: [] };
  }
  if (row.study_hours_date !== today) {
    return { ...row, study_hours_today: 0, study_hours_date: today };
  }
  return row;
}

export async function upsertStudentInsights(
  kv: KVNamespace,
  studentId: string,
  input: {
    study_hours_today?: number;
    activities?: StudentActivityRecord[];
  },
): Promise<StudentInsightsRecord> {
  const current = await getStudentInsights(kv, studentId);
  const next: StudentInsightsRecord = {
    study_hours_today: input.study_hours_today ?? current.study_hours_today,
    study_hours_date: todayUtc(),
    activities: input.activities ?? current.activities,
  };
  await putJson(kv, insightsKey(studentId), next);
  return next;
}

export async function appendStudyHours(
  kv: KVNamespace,
  studentId: string,
  hours: number,
): Promise<StudentInsightsRecord> {
  const current = await getStudentInsights(kv, studentId);
  return upsertStudentInsights(kv, studentId, {
    study_hours_today: Math.round((current.study_hours_today + hours) * 10) / 10,
  });
}

/** F31 — study hours and activities. */
export async function eraseStudentInsights(kv: KVNamespace, studentId: string): Promise<void> {
  await kv.delete(insightsKey(studentId));
}

import {
  getStudent,
  listStudentsInDivision,
  listTeachingAssignments,
  type StudentRecord,
  type TeachingAssignmentRecord,
} from '../roster/roster-store';
import type { DashboardRank } from './dashboard-builder';

export type { DashboardRank };

const P = { entry: 'marks:entry:' };

type MarksEntry = {
  score: number | null;
  status: string;
};

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

function isActiveAssignment(row: TeachingAssignmentRecord, onDate = new Date().toISOString().slice(0, 10)) {
  if (row.ends_on != null && row.ends_on < onDate) return false;
  return true;
}

function studentInAssignment(student: StudentRecord, assignment: TeachingAssignmentRecord) {
  return student.class_id === assignment.class_id && student.division_id === assignment.division_id;
}

async function averagePublishedMarks(
  kv: KVNamespace,
  student: StudentRecord,
  studentId: string,
): Promise<number | null> {
  const assignments = (await listTeachingAssignments(kv)).filter(
    (a) => isActiveAssignment(a) && studentInAssignment(student, a),
  );
  let total = 0;
  let count = 0;
  for (const a of assignments) {
    const entry = await getJson<MarksEntry>(kv, `${P.entry}${a.id}:${studentId}`);
    if (entry?.status === 'published' && entry.score != null) {
      total += entry.score;
      count += 1;
    }
  }
  return count > 0 ? total / count : null;
}

function tierFromRank(rank: number, total: number): string | null {
  if (total <= 0) return null;
  const topPct = Math.round((rank / total) * 100);
  if (topPct <= 20) return 'Top 20%';
  if (topPct <= 40) return 'Top 40%';
  return null;
}

export async function computeClassRank(
  kv: KVNamespace,
  studentId: string,
): Promise<DashboardRank> {
  const student = await getStudent(kv, studentId);
  if (!student) {
    return { rank: null, rank_label: '—', tier: null, trend: null };
  }

  const classmates = (await listStudentsInDivision(kv, student.division_id)).filter(
    (s) => s.class_id === student.class_id && !s.frozen && s.status === 'active',
  );

  const scored: Array<{ id: string; avg: number }> = [];
  for (const peer of classmates) {
    const avg = await averagePublishedMarks(kv, student, peer.id);
    if (avg != null) scored.push({ id: peer.id, avg });
  }

  if (scored.length === 0) {
    return { rank: null, rank_label: '—', tier: null, trend: null };
  }

  scored.sort((a, b) => b.avg - a.avg);
  const rankIndex = scored.findIndex((row) => row.id === studentId);
  if (rankIndex < 0) {
    return { rank: null, rank_label: '—', tier: null, trend: null };
  }

  const rank = rankIndex + 1;
  const tier = tierFromRank(rank, scored.length);
  return {
    rank,
    rank_label: `#${rank} in Class`,
    tier,
    trend: tier === 'Top 20%' ? 'up' : null,
  };
}

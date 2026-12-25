import {
  getStudent,
  listStudentsInDivision,
  listTeachingAssignments,
  type StudentRecord,
  type TeachingAssignmentRecord,
} from '../roster/roster-store';
import { listOpenExamIds } from '../marks/defined-exam-store';
import { listAssignmentMarks, newestByStudent, type PublishedMark } from '../marks/marks-entry-keys';
import type { DashboardRank } from './dashboard-builder';

export type { DashboardRank };

function isActiveAssignment(row: TeachingAssignmentRecord, onDate = new Date().toISOString().slice(0, 10)) {
  if (row.ends_on != null && row.ends_on < onDate) return false;
  return true;
}

function studentInAssignment(student: StudentRecord, assignment: TeachingAssignmentRecord) {
  return student.class_id === assignment.class_id && student.division_id === assignment.division_id;
}

function averageScore(entries: Array<PublishedMark | undefined>): number | null {
  let total = 0;
  let count = 0;
  for (const entry of entries) {
    if (entry && entry.score !== null) {
      total += entry.score;
      count += 1;
    }
  }
  return count > 0 ? total / count : null;
}

/** Only broad, encouraging bands are shown. Below the top 40% nothing comparative is said. */
function bandFromPosition(position: number, total: number): string | null {
  if (total <= 0) return null;
  const topPct = Math.round((position / total) * 100);
  if (topPct <= 20) return 'Top 20%';
  if (topPct <= 40) return 'Top 40%';
  return null;
}

const NO_BAND: DashboardRank = { rank: null, rank_label: '—', tier: null, trend: null };

/**
 * Class band for the parent home card.
 *
 * Policy (catalogue §12.7, "Not building"): parents never see an exact class rank or any
 * other child's marks — only a broad band for their own child. `rank` is therefore always null.
 */
export async function computeClassRank(
  kv: KVNamespace,
  studentId: string,
): Promise<DashboardRank> {
  const student = await getStudent(kv, studentId);
  if (!student) return NO_BAND;

  const [classmatesAll, assignmentsAll] = await Promise.all([
    listStudentsInDivision(kv, student.division_id),
    listTeachingAssignments(kv),
  ]);
  const classmates = classmatesAll.filter(
    (s) => s.class_id === student.class_id && !s.frozen && s.status === 'active',
  );
  const assignments = assignmentsAll.filter(
    (a) => isActiveAssignment(a) && studentInAssignment(student, a),
  );

  const openExamIds = await listOpenExamIds(kv);
  const peerIds = classmates.map((peer) => peer.id);
  const newest = await Promise.all(
    assignments.map(async (a) => newestByStudent(await listAssignmentMarks(kv, a.id, peerIds, openExamIds))),
  );
  const averages = peerIds.map((id) => ({ id, avg: averageScore(newest.map((marks) => marks.get(id))) }));
  const scored = averages.filter((row): row is { id: string; avg: number } => row.avg != null);
  if (scored.length === 0) return NO_BAND;

  scored.sort((a, b) => b.avg - a.avg);
  const index = scored.findIndex((row) => row.id === studentId);
  if (index < 0) return NO_BAND;

  const band = bandFromPosition(index + 1, scored.length);
  return { rank: null, rank_label: 'Class band', tier: band, trend: null };
}

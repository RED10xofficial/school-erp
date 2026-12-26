import { getClass, getDivision, getStudent, type StudentRecord } from '../roster/roster-store';
import type { FeeStudent } from './fees-book';

/** Student name + class label for fee rows, reading each student once. */
export async function studentLabels(kv: KVNamespace, studentIds: string[]): Promise<Map<string, FeeStudent>> {
  const out = new Map<string, FeeStudent>();
  const unique = [...new Set(studentIds)];
  const students = await Promise.all(unique.map((id) => getStudent(kv, id)));
  for (const student of students.filter((s): s is StudentRecord => s != null)) {
    const [klass, division] = await Promise.all([
      getClass(kv, student.class_id),
      getDivision(kv, student.division_id),
    ]);
    out.set(student.id, {
      name: student.name,
      admission_no: student.admission_no,
      class_label: [klass?.name, division?.name].filter(Boolean).join(' · '),
    });
  }
  return out;
}

export async function feeStudent(kv: KVNamespace, studentId: string): Promise<FeeStudent | null> {
  return (await studentLabels(kv, [studentId])).get(studentId) ?? null;
}

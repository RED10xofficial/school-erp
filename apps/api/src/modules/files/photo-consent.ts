/** F47 — before a teacher shares a photo with a class: whose guardian has not allowed photos (F28). */
import { consentsFor } from '../consent/consent-store';
import { ownAssignment } from '../homework/homework-store';
import { findClassTeacherForTeacher, findTeacherByUserId, listStudentsInDivision } from '../roster/roster-store';

/** For a class and subject they teach or, without one, the class they are class teacher of. */
export async function classPhotoConsent(kv: KVNamespace, userId: string, assignmentId: string | null) {
  const teacher = await findTeacherByUserId(kv, userId);
  if (!teacher) return null;
  const klass = assignmentId
    ? await ownAssignment(kv, userId, assignmentId)
    : await findClassTeacherForTeacher(kv, teacher.id);
  if (!klass) return null;
  const students = (await listStudentsInDivision(kv, klass.division_id)).filter((s) => s.status === 'active');
  const allowed = await Promise.all(
    students.map(async (s) => (await consentsFor(kv, s.id)).states.photos.status === 'accepted'),
  );
  return { students: students.length, not_allowed: students.filter((_, i) => !allowed[i]).map((s) => s.name) };
}

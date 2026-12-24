/** F39 — what the guardian, the office and the class teacher each see, and clean-up for F29 and F31. */
import { addDays } from '../../lib/dated-keys';
import { todayIst } from '../fees/fees-store';
import type { ErasedPart, OpBudget } from '../retention/expire';
import {
  findLinkedContactByUserId,
  findTeacherByUserId,
  getClass,
  getDivision,
  getLinkedContact,
  getStudent,
  linkedContactStudentView,
  listClassTeachers,
  listStudentsInDivision,
} from '../roster/roster-store';
import {
  childMedicines,
  dosesToday,
  eraseMedicines,
  MAX_DAYS,
  MAX_START_AHEAD,
  medicinesToday,
  medicineState,
  permissionHolds,
  purgeMedicines,
  type Dose,
  type Medicine,
} from './medicine-store';
import { childrenWithAlert, deleteProfile, getProfile, hasAlert } from './profile-store';
import { childVisits, eraseVisits, HISTORY_DAYS, purgeVisits, visitsSince, type Visit } from './visit-store';

// --- Guardian ---

export async function parentAccess(
  kv: KVNamespace,
  userId: string,
  studentId: string,
): Promise<{ ok: true; contactId: string } | { ok: false; code: 'NOT_LINKED' | 'FROZEN' | 'NOT_FOUND' }> {
  const view = await linkedContactStudentView(kv, userId, studentId);
  if (!view.ok) return { ok: false, code: view.code };
  const contact = await findLinkedContactByUserId(kv, userId);
  return contact ? { ok: true, contactId: contact.id } : { ok: false, code: 'NOT_LINKED' };
}

const doseView = ({ id, date, time, note }: Dose) => ({ id, date, time, note });
const visitView = ({ id, date, time, problem, action, outcome }: Visit) => ({
  id,
  date,
  time,
  problem,
  action,
  outcome,
});

function medicineView(m: Medicine) {
  const { id, name, dose, when, note, start, end, stopped_on } = m;
  const doses = [...m.doses].sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  return { id, name, dose, when, note, start, end, stopped_on, state: medicineState(m), doses: doses.map(doseView) };
}

async function childHealth(kv: KVNamespace, studentId: string) {
  const [profile, medicines, visits] = await Promise.all([
    getProfile(kv, studentId),
    childMedicines(kv, studentId),
    childVisits(kv, studentId),
  ]);
  return { profile, medicines, visits: visits.map(visitView) };
}

export async function parentHealth(kv: KVNamespace, studentId: string, contactId: string) {
  const { profile, medicines, visits } = await childHealth(kv, studentId);
  const today = todayIst();
  return {
    today,
    last_start: addDays(today, MAX_START_AHEAD),
    max_days: MAX_DAYS,
    profile,
    medicines: medicines.map((m) => {
      const view = medicineView(m);
      return { ...view, can_stop: m.contact_id === contactId && (view.state === 'now' || view.state === 'later') };
    }),
    visits,
  };
}

// --- Office ---

async function childLabel(kv: KVNamespace, studentId: string) {
  const student = await getStudent(kv, studentId);
  const [klass, division] = student
    ? await Promise.all([getClass(kv, student.class_id), getDivision(kv, student.division_id)])
    : [null, null];
  return {
    student_id: studentId,
    student_name: student?.name ?? '',
    admission_no: student?.admission_no ?? '',
    class_label: `${klass?.name ?? ''} ${division?.name ?? ''}`.trim(),
    active: student?.status === 'active',
  };
}

/** Medicines to give today. The child's allergies are next to them. */
export async function adminMedicinesToday(kv: KVNamespace) {
  const rows = await Promise.all(
    (await medicinesToday(kv)).map(async (m) => {
      const [child, guardian, allowed, profile] = await Promise.all([
        childLabel(kv, m.student_id),
        getLinkedContact(kv, m.contact_id),
        permissionHolds(kv, m),
        getProfile(kv, m.student_id),
      ]);
      return {
        ...child,
        ...medicineView(m),
        given_today: dosesToday(m).map(doseView),
        guardian_name: guardian?.display_name ?? '',
        guardian_phone: guardian?.phone ?? '',
        /** False when the guardian has since lost access to the child. */
        allowed,
        allergies: profile.allergies,
      };
    }),
  );
  return rows.filter((r) => r.active).sort((a, b) => a.student_name.localeCompare(b.student_name));
}

export async function adminVisits(kv: KVNamespace) {
  const today = todayIst();
  const visits = await visitsSince(kv, addDays(today, -HISTORY_DAYS));
  return Promise.all(
    visits.map(async (v) => ({ ...(await childLabel(kv, v.student_id)), ...visitView(v), today: v.date === today })),
  );
}

export async function adminAlerts(kv: KVNamespace) {
  const rows = await Promise.all(
    (await childrenWithAlert(kv)).map(async (studentId) => {
      const [child, profile] = await Promise.all([childLabel(kv, studentId), getProfile(kv, studentId)]);
      return { ...child, ...profile };
    }),
  );
  return rows
    .filter((r) => r.active)
    .sort((a, b) => a.class_label.localeCompare(b.class_label, 'en', { numeric: true }) || a.student_name.localeCompare(b.student_name));
}

export async function adminChildHealth(kv: KVNamespace, studentId: string) {
  if (!(await getStudent(kv, studentId))) return null;
  const { profile, medicines, visits } = await childHealth(kv, studentId);
  return {
    profile,
    medicines: await Promise.all(
      medicines.map(async (m) => ({
        ...medicineView(m),
        guardian_name: (await getLinkedContact(kv, m.contact_id))?.display_name ?? '',
      })),
    ),
    visits,
  };
}

// --- Class teacher ---

/** Children of every class the user is class teacher of, whom the teacher should know about. Null when the user is not a class teacher. */
export async function classHealth(kv: KVNamespace, userId: string) {
  const teacher = await findTeacherByUserId(kv, userId);
  const classes = teacher ? (await listClassTeachers(kv)).filter((c) => c.teacher_id === teacher.id) : [];
  if (classes.length === 0) return null;
  const today = todayIst();
  const [students, medicines, visits] = await Promise.all([
    Promise.all(classes.map((c) => listStudentsInDivision(kv, c.division_id))).then((lists) => lists.flat()),
    medicinesToday(kv),
    visitsSince(kv, today),
  ]);
  const rows = await Promise.all(
    students.map(async (s) => {
      const profile = await getProfile(kv, s.id);
      const mine = medicines.filter((m) => m.student_id === s.id);
      return {
        student_id: s.id,
        student_name: s.name,
        alert: hasAlert(profile),
        contacts: profile.contacts,
        allergies: profile.allergies,
        conditions: profile.conditions,
        instructions: profile.instructions,
        medicines: mine.map((m) => ({
          id: m.id,
          name: m.name,
          dose: m.dose,
          when: m.when,
          given_today: dosesToday(m).map((d) => d.time),
        })),
        visits: visits.filter((v) => v.student_id === s.id).map(visitView),
      };
    }),
  );
  return rows
    .filter((r) => r.alert || r.contacts.length > 0 || r.medicines.length > 0 || r.visits.length > 0)
    .sort((a, b) => Number(b.alert) - Number(a.alert) || a.student_name.localeCompare(b.student_name));
}

// --- Retention (F29) and erasure (F31) ---

const both = (a: ErasedPart, b: ErasedPart): ErasedPart => ({
  deleted: a.deleted + b.deleted,
  complete: a.complete && b.complete,
});

/** Medicines whose last day, and visits whose day, is before the cutoff. */
export async function purgeHealth(kv: KVNamespace, cutoff: string, budget: OpBudget): Promise<ErasedPart> {
  return both(await purgeMedicines(kv, cutoff, budget), await purgeVisits(kv, cutoff, budget));
}

export async function eraseStudentHealth(kv: KVNamespace, studentId: string, budget: OpBudget): Promise<ErasedPart> {
  if (!budget.take(1)) return { deleted: 0, complete: false };
  await deleteProfile(kv, studentId);
  return both(await eraseMedicines(kv, studentId, budget), await eraseVisits(kv, studentId, budget));
}

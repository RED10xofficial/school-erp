import { revokeAllSessionsForUser } from '../auth/session-store';
import { deleteForFamily } from '../emergency/emergency-store';
import { dropJoinCode } from '../join/join-code-store';
import { deletePushUser } from '../push/device-store';
import { withKeyLock } from '../../lib/key-lock';
import {
  createAuthUser,
  deleteAuthUser,
  findUserById,
  removeUserRole,
  updateAuthUserProfile,
} from '../auth/user-store';
import { placementInYear, placementOn, type PastPlacement } from './placements';

export type AccountStatus = 'active' | 'inactive';
export type LinkStatus = 'active' | 'revoked' | 'frozen';
export type StudentStatus = 'active' | 'inactive';

export type TeacherRecord = {
  id: string;
  user_id: string;
  display_name: string;
  email: string;
  status: AccountStatus;
};

export type AdminRecord = {
  id: string;
  user_id: string;
  display_name: string;
  email: string;
  status: AccountStatus;
};

export type LinkedContactRecord = {
  id: string;
  user_id: string;
  display_name: string;
  email: string;
  phone: string | null;
  status: AccountStatus;
};

export type StudentRecord = {
  id: string;
  name: string;
  admission_no: string;
  class_id: string;
  division_id: string;
  status: StudentStatus;
  frozen: boolean;
  admitted_on: string;
  /** F41 — earlier classes, oldest first. Use placements.ts to look up older records. */
  past_classes?: PastPlacement[];
};

export type StudentLinkRecord = {
  id: string;
  student_id: string;
  linked_contact_id: string;
  is_primary_guardian: boolean;
  status: LinkStatus;
  /** Pays this child's fees (one per student). Missing on older records = false. */
  is_fee_payer?: boolean;
  /** May collect the child from school. Missing on older records = false. */
  can_pickup?: boolean;
  /** Custody restriction: keeps the link on record but blocks all app access to the child. */
  is_restricted?: boolean;
};

export type GuardianFlags = { is_fee_payer: boolean; can_pickup: boolean; is_restricted: boolean };

/** Flags with defaults filled in for records written before the flags existed. */
export function guardianFlags(link: StudentLinkRecord): GuardianFlags {
  return {
    is_fee_payer: link.is_fee_payer ?? false,
    can_pickup: link.can_pickup ?? false,
    is_restricted: link.is_restricted ?? false,
  };
}

export type ClassKind = 'standard' | 'special';

export type ClassRecord = { id: string; name: string; grade: string; kind: ClassKind };
export type DivisionRecord = { id: string; class_id: string; name: string };
export type SubjectRecord = { id: string; name: string };
export type ClassTeacherRecord = {
  id: string;
  teacher_id: string;
  class_id: string;
  division_id: string;
};
export type TeachingAssignmentRecord = {
  id: string;
  teacher_id: string;
  class_id: string;
  division_id: string;
  subject_id: string;
  starts_on: string;
  ends_on: string | null;
};

// ponytail: KV roster store — ceiling until D1 + Drizzle transaction per F4-spike.md
const P = {
  teacher: 'roster:teacher:',
  teacherUser: 'roster:teacher_user:',
  admin: 'roster:admin:',
  adminUser: 'roster:admin_user:',
  lc: 'roster:lc:',
  lcUser: 'roster:lc_user:',
  student: 'roster:student:',
  link: 'roster:link:',
  studentLinks: 'roster:student_links:',
  class: 'roster:class:',
  division: 'roster:division:',
  subject: 'roster:subject:',
  classTeacher: 'roster:class_teacher:',
  teaching: 'roster:teaching:',
  listTeachers: 'roster:list:teachers',
  listAdmins: 'roster:list:admins',
  listLc: 'roster:list:lc',
  listStudents: 'roster:list:students',
  listClasses: 'roster:list:classes',
  listSubjects: 'roster:list:subjects',
  listClassTeachers: 'roster:list:class_teachers',
  listTeaching: 'roster:list:teaching',
  contactStudents: 'roster:contact_students:',
};

function id() {
  return crypto.randomUUID();
}

async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

async function putJson(kv: KVNamespace, key: string, value: unknown): Promise<void> {
  await kv.put(key, JSON.stringify(value));
}

/** Reads many records at once (in parallel) and drops missing ones, keeping order. */
async function getMany<T>(kv: KVNamespace, keys: string[]): Promise<T[]> {
  const rows = await Promise.all(keys.map((key) => getJson<T>(kv, key)));
  return rows.filter((row): row is Awaited<T> & T => row != null);
}

async function listByIds<T>(kv: KVNamespace, listKey: string, prefix: string): Promise<T[]> {
  const ids = (await getJson<string[]>(kv, listKey)) ?? [];
  return getMany<T>(kv, ids.map((id) => `${prefix}${id}`));
}

async function appendId(kv: KVNamespace, listKey: string, entityId: string): Promise<void> {
  const ids = (await getJson<string[]>(kv, listKey)) ?? [];
  if (!ids.includes(entityId)) {
    ids.push(entityId);
    await putJson(kv, listKey, ids);
  }
}

async function studentLinkIds(kv: KVNamespace, studentId: string): Promise<string[]> {
  return (await getJson<string[]>(kv, `${P.studentLinks}${studentId}`)) ?? [];
}

async function setStudentLinkIds(kv: KVNamespace, studentId: string, linkIds: string[]): Promise<void> {
  await putJson(kv, `${P.studentLinks}${studentId}`, linkIds);
}

/** Dev demo parent's roster row. Returns null when the demo account does not exist (non-dev). */
export async function ensureSeedLinkedContact(kv: KVNamespace): Promise<LinkedContactRecord | null> {
  const user = await findUserById(kv, 'usr_seed_parent');
  if (!user) return null;
  const existing = await getJson<LinkedContactRecord>(kv, `${P.lcUser}${user.id}`);
  if (existing) return existing;
  const lc: LinkedContactRecord = {
    id: 'lc_seed_parent',
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    phone: null,
    status: 'active',
  };
  await putJson(kv, `${P.lc}${lc.id}`, lc);
  await putJson(kv, `${P.lcUser}${user.id}`, lc);
  await appendId(kv, P.listLc, lc.id);
  return lc;
}

export async function findLinkedContactByUserId(
  kv: KVNamespace,
  userId: string,
): Promise<LinkedContactRecord | null> {
  await ensureSeedLinkedContact(kv);
  return getJson<LinkedContactRecord>(kv, `${P.lcUser}${userId}`);
}

export async function listTeachers(kv: KVNamespace): Promise<TeacherRecord[]> {
  return listByIds<TeacherRecord>(kv, P.listTeachers, P.teacher);
}

export async function createTeacher(
  kv: KVNamespace,
  input: { email: string; display_name: string; password: string },
): Promise<TeacherRecord> {
  const user = await createAuthUser(kv, {
    email: input.email,
    display_name: input.display_name,
    password: input.password,
    roles: ['Teacher'],
  });
  const teacher: TeacherRecord = {
    id: `tch_${id().slice(0, 8)}`,
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    status: 'active',
  };
  await putJson(kv, `${P.teacher}${teacher.id}`, teacher);
  await putJson(kv, `${P.teacherUser}${user.id}`, teacher.id);
  await appendId(kv, P.listTeachers, teacher.id);
  return teacher;
}

export async function getTeacher(kv: KVNamespace, teacherId: string): Promise<TeacherRecord | null> {
  return getJson<TeacherRecord>(kv, `${P.teacher}${teacherId}`);
}

export async function findTeacherByUserId(
  kv: KVNamespace,
  userId: string,
): Promise<TeacherRecord | null> {
  const indexed = await getJson<string>(kv, `${P.teacherUser}${userId}`);
  if (indexed) {
    const teacher = await getTeacher(kv, indexed);
    if (teacher?.user_id === userId) return teacher;
  }
  // Older records predate the index: scan once, then backfill so the next lookup is one read.
  const match = (await listTeachers(kv)).find((t) => t.user_id === userId) ?? null;
  if (match) await putJson(kv, `${P.teacherUser}${userId}`, match.id);
  return match;
}

export async function findClassTeacherForTeacher(
  kv: KVNamespace,
  teacherId: string,
): Promise<ClassTeacherRecord | null> {
  const rows = await listClassTeachers(kv);
  return rows.find((row) => row.teacher_id === teacherId) ?? null;
}

export async function findClassTeacherForDivision(
  kv: KVNamespace,
  classId: string,
  divisionId: string,
): Promise<ClassTeacherRecord | null> {
  const rows = await listClassTeachers(kv);
  return (
    rows.find((row) => row.class_id === classId && row.division_id === divisionId) ?? null
  );
}

/**
 * Children in a class now, or on the day `on` (F41). `includeLeft` adds those who have left, for
 * looking at old registers.
 */
export async function listStudentsInDivision(
  kv: KVNamespace,
  divisionId: string,
  { includeLeft = false, on }: { includeLeft?: boolean; on?: string } = {},
): Promise<StudentRecord[]> {
  const students = await listAllStudents(kv);
  return students.filter(
    (s) =>
      (on ? placementOn(s, on) : s).division_id === divisionId && (includeLeft || s.status === 'active'),
  );
}

/** Children of a class in a school year, with those who left at the end of it (F41). */
export async function listStudentsInDivisionForYear(
  kv: KVNamespace,
  divisionId: string,
  year: string,
): Promise<StudentRecord[]> {
  return (await listAllStudents(kv)).filter((s) => placementInYear(s, year)?.division_id === divisionId);
}

/** Ids only, for work that reads the children in parts. */
export const allStudentIds = async (kv: KVNamespace) => (await getJson<string[]>(kv, P.listStudents)) ?? [];

/** Every student record, including frozen and inactive ones. */
export async function listAllStudents(kv: KVNamespace): Promise<StudentRecord[]> {
  return listByIds<StudentRecord>(kv, P.listStudents, P.student);
}

export async function getStudent(kv: KVNamespace, studentId: string): Promise<StudentRecord | null> {
  return getJson<StudentRecord>(kv, `${P.student}${studentId}`);
}

export async function updateTeacher(
  kv: KVNamespace,
  teacherId: string,
  patch: { display_name?: string; email?: string },
): Promise<TeacherRecord | null> {
  const teacher = await getTeacher(kv, teacherId);
  if (!teacher) return null;
  if (patch.display_name !== undefined || patch.email !== undefined) {
    await updateAuthUserProfile(kv, teacher.user_id, patch);
    const user = await findUserById(kv, teacher.user_id);
    if (user) {
      teacher.display_name = user.display_name;
      teacher.email = user.email;
    }
  }
  await putJson(kv, `${P.teacher}${teacherId}`, teacher);
  return teacher;
}

export async function deactivateTeacher(
  kv: KVNamespace,
  teacherId: string,
): Promise<TeacherRecord | null> {
  const teacher = await getTeacher(kv, teacherId);
  if (!teacher) return null;
  teacher.status = 'inactive';
  await putJson(kv, `${P.teacher}${teacherId}`, teacher);
  // Staff exit: the account loses Teacher access at once (any Parent role is kept).
  await removeUserRole(kv, teacher.user_id, 'Teacher');
  return teacher;
}

/** Dev demo admin's roster row. Returns null when the demo account does not exist (non-dev). */
export async function ensureSeedAdmin(kv: KVNamespace): Promise<AdminRecord | null> {
  const user = await findUserById(kv, 'usr_seed_admin');
  if (!user) return null;
  const existing = await getJson<AdminRecord>(kv, `${P.adminUser}${user.id}`);
  if (existing) return existing;
  const admin: AdminRecord = {
    id: 'adm_seed_admin',
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    status: 'active',
  };
  await putJson(kv, `${P.admin}${admin.id}`, admin);
  await putJson(kv, `${P.adminUser}${user.id}`, admin);
  await appendId(kv, P.listAdmins, admin.id);
  return admin;
}

export async function listAdmins(kv: KVNamespace): Promise<AdminRecord[]> {
  await ensureSeedAdmin(kv);
  return listByIds<AdminRecord>(kv, P.listAdmins, P.admin);
}

export async function createAdmin(
  kv: KVNamespace,
  input: { email: string; display_name: string; password: string },
): Promise<AdminRecord> {
  const user = await createAuthUser(kv, {
    email: input.email,
    display_name: input.display_name,
    password: input.password,
    roles: ['Admin'],
  });
  const admin: AdminRecord = {
    id: `adm_${id().slice(0, 8)}`,
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    status: 'active',
  };
  await putJson(kv, `${P.admin}${admin.id}`, admin);
  await putJson(kv, `${P.adminUser}${user.id}`, admin);
  await appendId(kv, P.listAdmins, admin.id);
  return admin;
}

export async function getAdmin(kv: KVNamespace, adminId: string): Promise<AdminRecord | null> {
  return getJson<AdminRecord>(kv, `${P.admin}${adminId}`);
}

export async function deactivateAdmin(
  kv: KVNamespace,
  adminId: string,
): Promise<AdminRecord | null> {
  const admin = await getAdmin(kv, adminId);
  if (!admin) return null;
  admin.status = 'inactive';
  await putJson(kv, `${P.admin}${adminId}`, admin);
  await putJson(kv, `${P.adminUser}${admin.user_id}`, admin);
  await removeUserRole(kv, admin.user_id, 'Admin');
  return admin;
}

export async function listLinkedContacts(kv: KVNamespace): Promise<LinkedContactRecord[]> {
  return listByIds<LinkedContactRecord>(kv, P.listLc, P.lc);
}

export async function createLinkedContact(
  kv: KVNamespace,
  input: { email: string; display_name: string; password: string; phone?: string },
): Promise<LinkedContactRecord> {
  const user = await createAuthUser(kv, {
    email: input.email,
    display_name: input.display_name,
    password: input.password,
    roles: ['LinkedContact'],
    phone: input.phone ?? null,
  });
  const lc: LinkedContactRecord = {
    id: `lc_${id().slice(0, 8)}`,
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    phone: user.phone,
    status: 'active',
  };
  await putJson(kv, `${P.lc}${lc.id}`, lc);
  await putJson(kv, `${P.lcUser}${user.id}`, lc);
  await putJson(kv, `${P.contactStudents}${lc.id}`, []);
  await appendId(kv, P.listLc, lc.id);
  return lc;
}

export async function getLinkedContact(
  kv: KVNamespace,
  linkedContactId: string,
): Promise<LinkedContactRecord | null> {
  return getJson<LinkedContactRecord>(kv, `${P.lc}${linkedContactId}`);
}

export async function updateLinkedContact(
  kv: KVNamespace,
  linkedContactId: string,
  patch: { display_name?: string; email?: string; phone?: string },
): Promise<LinkedContactRecord | null> {
  const lc = await getLinkedContact(kv, linkedContactId);
  if (!lc) return null;
  await updateAuthUserProfile(kv, lc.user_id, patch);
  const user = await findUserById(kv, lc.user_id);
  if (user) {
    lc.display_name = user.display_name;
    lc.email = user.email;
    if (patch.phone !== undefined) lc.phone = patch.phone;
  }
  await putJson(kv, `${P.lc}${linkedContactId}`, lc);
  await putJson(kv, `${P.lcUser}${lc.user_id}`, lc);
  return lc;
}

export async function deactivateLinkedContact(
  kv: KVNamespace,
  linkedContactId: string,
): Promise<LinkedContactRecord | null> {
  const lc = await getLinkedContact(kv, linkedContactId);
  if (!lc) return null;
  lc.status = 'inactive';
  await putJson(kv, `${P.lc}${linkedContactId}`, lc);
  await putJson(kv, `${P.lcUser}${lc.user_id}`, lc);
  // A removed parent must lose access to every linked child immediately.
  await removeUserRole(kv, lc.user_id, 'LinkedContact');
  return lc;
}

export async function createClass(
  kv: KVNamespace,
  input: { name: string; grade?: string; kind?: ClassKind },
): Promise<ClassRecord> {
  const kind = input.kind ?? 'standard';
  const grade = input.grade?.trim() ?? '';
  const klass: ClassRecord = {
    id: `cls_${id().slice(0, 8)}`,
    name: input.name.trim(),
    grade,
    kind,
  };
  await putJson(kv, `${P.class}${klass.id}`, klass);
  await appendId(kv, P.listClasses, klass.id);
  return klass;
}

export async function getClass(kv: KVNamespace, classId: string): Promise<ClassRecord | null> {
  return getJson<ClassRecord>(kv, `${P.class}${classId}`);
}

export async function createDivision(
  kv: KVNamespace,
  classId: string,
  name: string,
): Promise<DivisionRecord | null> {
  if (!(await getClass(kv, classId))) return null;
  const division: DivisionRecord = { id: `div_${id().slice(0, 8)}`, class_id: classId, name };
  await putJson(kv, `${P.division}${division.id}`, division);
  return division;
}

export async function listClassesWithDivisions(kv: KVNamespace) {
  const [classes, allDivisions] = await Promise.all([
    listByIds<ClassRecord>(kv, P.listClasses, P.class),
    listAllDivisions(kv),
  ]);
  return classes.map((raw) => ({
    ...raw,
    kind: raw.kind ?? 'standard',
    divisions: allDivisions.filter((d) => d.class_id === raw.id),
  }));
}

async function listAllDivisions(kv: KVNamespace): Promise<DivisionRecord[]> {
  const keys: string[] = [];
  let cursor: string | undefined;
  // kv.list returns at most 1000 keys per page; follow the cursor so no division is dropped.
  do {
    const page = await kv.list({ prefix: P.division, cursor });
    keys.push(...page.keys.map((k) => k.name));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return getMany<DivisionRecord>(kv, keys);
}

export async function getDivision(kv: KVNamespace, divisionId: string): Promise<DivisionRecord | null> {
  return getJson<DivisionRecord>(kv, `${P.division}${divisionId}`);
}

export async function createSubject(kv: KVNamespace, name: string): Promise<SubjectRecord> {
  const subject: SubjectRecord = { id: `sub_${id().slice(0, 8)}`, name };
  await putJson(kv, `${P.subject}${subject.id}`, subject);
  await appendId(kv, P.listSubjects, subject.id);
  return subject;
}

export async function listSubjects(kv: KVNamespace): Promise<SubjectRecord[]> {
  return listByIds<SubjectRecord>(kv, P.listSubjects, P.subject);
}

export async function getSubject(kv: KVNamespace, subjectId: string): Promise<SubjectRecord | null> {
  return getJson<SubjectRecord>(kv, `${P.subject}${subjectId}`);
}

export async function updateSubject(
  kv: KVNamespace,
  subjectId: string,
  name: string,
): Promise<SubjectRecord | null> {
  const subject = await getSubject(kv, subjectId);
  if (!subject) return null;
  const updated: SubjectRecord = { ...subject, name: name.trim() };
  await putJson(kv, `${P.subject}${subjectId}`, updated);
  return updated;
}

export async function deleteSubject(
  kv: KVNamespace,
  subjectId: string,
): Promise<'ok' | 'not_found' | 'in_use'> {
  const subject = await getSubject(kv, subjectId);
  if (!subject) return 'not_found';
  const assignments = await listTeachingAssignments(kv);
  if (assignments.some((row) => row.subject_id === subjectId)) return 'in_use';
  await kv.delete(`${P.subject}${subjectId}`);
  const ids = (await getJson<string[]>(kv, P.listSubjects)) ?? [];
  await putJson(
    kv,
    P.listSubjects,
    ids.filter((id) => id !== subjectId),
  );
  return 'ok';
}

type PrimaryGuardianInput =
  | { linked_contact_id: string }
  | { create_linked_contact: { email: string; display_name: string; password: string; phone?: string } };

export async function createStudent(
  kv: KVNamespace,
  input: {
    name: string;
    admission_no: string;
    class_id: string;
    division_id: string;
    primary_guardian?: PrimaryGuardianInput;
    /** Dev only: also link the demo parent account so the mobile demo shows the child. */
    linkDemoParent?: boolean;
  },
): Promise<{ student: StudentRecord; link: StudentLinkRecord; primary: LinkedContactRecord }> {
  if (!input.primary_guardian) {
    throw new Error('PRIMARY_REQUIRED');
  }
  let primaryLc: LinkedContactRecord;
  if ('linked_contact_id' in input.primary_guardian) {
    const lc = await getLinkedContact(kv, input.primary_guardian.linked_contact_id);
    if (!lc) throw new Error('LC_NOT_FOUND');
    primaryLc = lc;
  } else {
    primaryLc = await createLinkedContact(kv, input.primary_guardian.create_linked_contact);
  }

  const student: StudentRecord = {
    id: `stu_${id().slice(0, 8)}`,
    name: input.name,
    admission_no: input.admission_no,
    class_id: input.class_id,
    division_id: input.division_id,
    status: 'active',
    frozen: false,
    admitted_on: new Date().toISOString().slice(0, 10),
  };
  const link: StudentLinkRecord = {
    id: `lnk_${id().slice(0, 8)}`,
    student_id: student.id,
    linked_contact_id: primaryLc.id,
    is_primary_guardian: true,
    is_fee_payer: true,
    can_pickup: true,
    status: 'active',
  };

  await putJson(kv, `${P.student}${student.id}`, student);
  await putJson(kv, `${P.link}${link.id}`, link);
  await setStudentLinkIds(kv, student.id, [link.id]);
  await appendId(kv, P.listStudents, student.id);
  await noteContactStudent(kv, primaryLc.id, student.id);

  // DPDP: the demo parent may only be linked in local dev; real children are never shared with it.
  if (input.linkDemoParent) {
    const seedParent = await ensureSeedLinkedContact(kv);
    if (seedParent && seedParent.id !== primaryLc.id) {
      const secondary: StudentLinkRecord = {
        id: `lnk_${id().slice(0, 8)}`,
        student_id: student.id,
        linked_contact_id: seedParent.id,
        is_primary_guardian: false,
        status: 'active',
      };
      await putJson(kv, `${P.link}${secondary.id}`, secondary);
      const linkIds = await studentLinkIds(kv, student.id);
      linkIds.push(secondary.id);
      await setStudentLinkIds(kv, student.id, linkIds);
      await noteContactStudent(kv, seedParent.id, student.id);
    }
  }

  return { student, link, primary: primaryLc };
}

/** The school's students for admin lists. `includeLeft` adds children who have left. */
export async function listStudents(kv: KVNamespace, { includeLeft = false } = {}) {
  const ids = (await getJson<string[]>(kv, P.listStudents)) ?? [];
  const rows = await Promise.all(ids.map((sid) => studentAdminView(kv, sid)));
  return rows.filter(
    (row): row is NonNullable<typeof row> => row != null && (includeLeft || row.status === 'active'),
  );
}

async function studentAdminView(kv: KVNamespace, studentId: string) {
  const student = await getJson<StudentRecord>(kv, `${P.student}${studentId}`);
  if (!student) return null;
  const links = await linksForStudent(kv, studentId);
  const primary = links.find((l) => l.is_primary_guardian);
  if (!primary) return null;
  const lc = await getLinkedContact(kv, primary.linked_contact_id);
  if (!lc) return null;
  return {
    id: student.id,
    name: student.name,
    admission_no: student.admission_no,
    class_id: student.class_id,
    division_id: student.division_id,
    status: student.status,
    primary_guardian: {
      link_id: primary.id,
      linked_contact_id: lc.id,
      display_name: lc.display_name,
      link_status: student.frozen ? ('frozen' as LinkStatus) : primary.status,
    },
  };
}

export async function linksForStudent(kv: KVNamespace, studentId: string): Promise<StudentLinkRecord[]> {
  const ids = await studentLinkIds(kv, studentId);
  return getMany<StudentLinkRecord>(kv, ids.map((lid) => `${P.link}${lid}`));
}

/** Student display names per LinkedContact (non-revoked links), for admin search. */
export async function linkedStudentNamesByContactId(
  kv: KVNamespace,
): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  const students = await listByIds<StudentRecord>(kv, P.listStudents, P.student);
  const linkSets = await Promise.all(students.map((s) => linksForStudent(kv, s.id)));
  students.forEach((student, i) => {
    for (const link of linkSets[i]!) {
      if (link.status === 'revoked') continue;
      const names = map.get(link.linked_contact_id) ?? [];
      if (!names.includes(student.name)) names.push(student.name);
      map.set(link.linked_contact_id, names);
    }
  });
  return map;
}

/**
 * The children a contact has ever been linked to, in the school's order. Callers still check each
 * link, so ids of revoked links do no harm. Built on first use for contacts from before the index.
 */
export async function contactStudentIds(kv: KVNamespace, linkedContactId: string): Promise<string[]> {
  const key = `${P.contactStudents}${linkedContactId}`;
  const all = await allStudentIds(kv);
  let own = await getJson<string[]>(kv, key);
  if (!own) {
    const links = await Promise.all(all.map((sid) => linksForStudent(kv, sid)));
    own = all.filter((_, i) => links[i]!.some((l) => l.linked_contact_id === linkedContactId));
    await putJson(kv, key, own);
  }
  const mine = new Set(own);
  return all.filter((sid) => mine.has(sid));
}

/** Call after writing a new link. A contact without an index yet gets one on first use. */
export async function noteContactStudent(kv: KVNamespace, linkedContactId: string, studentId: string): Promise<void> {
  const key = `${P.contactStudents}${linkedContactId}`;
  await withKeyLock(key, async () => {
    const own = await getJson<string[]>(kv, key);
    if (own && !own.includes(studentId)) await putJson(kv, key, [...own, studentId]);
  });
}

/** Active selectable students linked to a LinkedContact (excludes frozen/revoked). */
export async function selectableStudentIdsForContact(
  kv: KVNamespace,
  linkedContactId: string,
): Promise<string[]> {
  const ids = await contactStudentIds(kv, linkedContactId);
  const [students, linkSets] = await Promise.all([
    Promise.all(ids.map((sid) => getStudent(kv, sid))),
    Promise.all(ids.map((sid) => linksForStudent(kv, sid))),
  ]);
  return ids.filter(
    (_, i) =>
      students[i] &&
      !students[i].frozen &&
      linkSets[i]!.some(
        (l) => l.linked_contact_id === linkedContactId && l.status === 'active' && !l.is_restricted,
      ),
  );
}

/** True when contact has any student link (including frozen), excluding revoked and restricted. */
export async function hasLinkedStudentsForContact(
  kv: KVNamespace,
  linkedContactId: string,
): Promise<boolean> {
  const ids = await contactStudentIds(kv, linkedContactId);
  const linkSets = await Promise.all(ids.map((sid) => linksForStudent(kv, sid)));
  return linkSets.some((links) =>
    links.some(
      (l) => l.linked_contact_id === linkedContactId && l.status !== 'revoked' && !l.is_restricted,
    ),
  );
}

export async function reassignPrimary(
  kv: KVNamespace,
  studentId: string,
  linkedContactId: string,
): Promise<ReturnType<typeof studentAdminView>> {
  const student = await getJson<StudentRecord>(kv, `${P.student}${studentId}`);
  if (!student) return null;
  const lc = await getLinkedContact(kv, linkedContactId);
  if (!lc) return null;

  const links = await linksForStudent(kv, studentId);
  if (links.some((l) => l.linked_contact_id === linkedContactId && l.is_restricted && l.status !== 'revoked')) {
    throw new Error('GUARDIAN_RESTRICTED');
  }
  for (const link of links) {
    link.is_primary_guardian = link.linked_contact_id === linkedContactId;
    if (link.is_primary_guardian) {
      link.status = 'active';
      link.is_restricted = false;
    }
    await putJson(kv, `${P.link}${link.id}`, link);
  }

  const hasLink = links.some((l) => l.linked_contact_id === linkedContactId);
  if (!hasLink) {
    const link: StudentLinkRecord = {
      id: `lnk_${id().slice(0, 8)}`,
      student_id: studentId,
      linked_contact_id: linkedContactId,
      is_primary_guardian: true,
      status: 'active',
    };
    await putJson(kv, `${P.link}${link.id}`, link);
    const ids = await studentLinkIds(kv, studentId);
    ids.push(link.id);
    await setStudentLinkIds(kv, studentId, ids);
    await noteContactStudent(kv, linkedContactId, studentId);
  }

  student.frozen = false;
  student.status = 'active'; // A child who had left is back at the school.
  await putJson(kv, `${P.student}${studentId}`, student);
  return studentAdminView(kv, studentId);
}

export async function createStudentLink(
  kv: KVNamespace,
  input: {
    student_id: string;
    linked_contact_id: string;
    is_primary_guardian?: boolean;
  } & Partial<GuardianFlags>,
): Promise<StudentLinkRecord | null> {
  const student = await getJson<StudentRecord>(kv, `${P.student}${input.student_id}`);
  const lc = await getLinkedContact(kv, input.linked_contact_id);
  if (!student || !lc) return null;
  if (input.is_primary_guardian) {
    const existing = (await linksForStudent(kv, input.student_id)).find(
      (l) => l.is_primary_guardian && l.status === 'active',
    );
    if (existing) throw new Error('PRIMARY_EXISTS');
  }
  const existingLinks = await linksForStudent(kv, input.student_id);
  if (existingLinks.some((l) => l.linked_contact_id === input.linked_contact_id && l.status !== 'revoked')) {
    throw new Error('LINK_EXISTS');
  }
  const link: StudentLinkRecord = {
    id: `lnk_${id().slice(0, 8)}`,
    student_id: input.student_id,
    linked_contact_id: input.linked_contact_id,
    is_primary_guardian: input.is_primary_guardian ?? false,
    status: 'active',
    is_fee_payer: false,
    can_pickup: false,
    is_restricted: false,
  };
  applyGuardianFlags(link, input);
  if (link.is_fee_payer) await clearOtherFeePayers(kv, input.student_id, link.id);
  await putJson(kv, `${P.link}${link.id}`, link);
  const ids = await studentLinkIds(kv, input.student_id);
  ids.push(link.id);
  await setStudentLinkIds(kv, input.student_id, ids);
  await noteContactStudent(kv, input.linked_contact_id, input.student_id);
  return link;
}

/**
 * Sets flags on a link, keeping them consistent:
 * - a restricted guardian can be neither primary, fee payer nor pickup;
 * - one fee payer per student (setting it moves it from the previous holder).
 * Throws PRIMARY_RESTRICTED when asked to restrict the primary guardian.
 */
function applyGuardianFlags(link: StudentLinkRecord, patch: Partial<GuardianFlags>): void {
  if (patch.is_restricted === true && link.is_primary_guardian) throw new Error('PRIMARY_RESTRICTED');
  if (patch.is_restricted !== undefined) link.is_restricted = patch.is_restricted;
  if (patch.is_fee_payer !== undefined) link.is_fee_payer = patch.is_fee_payer;
  if (patch.can_pickup !== undefined) link.can_pickup = patch.can_pickup;
  if (link.is_restricted) {
    if (patch.is_fee_payer === true || patch.can_pickup === true) throw new Error('GUARDIAN_RESTRICTED');
    link.is_fee_payer = false;
    link.can_pickup = false;
  }
}

async function clearOtherFeePayers(kv: KVNamespace, studentId: string, keepLinkId: string): Promise<void> {
  const links = await linksForStudent(kv, studentId);
  for (const other of links) {
    if (other.id !== keepLinkId && other.is_fee_payer) {
      other.is_fee_payer = false;
      await putJson(kv, `${P.link}${other.id}`, other);
    }
  }
}

export async function updateStudentLinkFlags(
  kv: KVNamespace,
  linkId: string,
  patch: Partial<GuardianFlags>,
): Promise<StudentLinkRecord | null> {
  const link = await getJson<StudentLinkRecord>(kv, `${P.link}${linkId}`);
  if (!link || link.status === 'revoked') return null;
  applyGuardianFlags(link, patch);
  if (link.is_fee_payer) await clearOtherFeePayers(kv, link.student_id, link.id);
  await putJson(kv, `${P.link}${linkId}`, link);
  return link;
}

export async function revokeStudentLink(kv: KVNamespace, linkId: string): Promise<StudentLinkRecord | null> {
  const link = await getJson<StudentLinkRecord>(kv, `${P.link}${linkId}`);
  if (!link) return null;
  link.status = 'revoked';
  await putJson(kv, `${P.link}${linkId}`, link);
  return link;
}

export async function revokePrimaryGuardian(kv: KVNamespace, linkId: string): Promise<StudentLinkRecord | null> {
  const link = await getJson<StudentLinkRecord>(kv, `${P.link}${linkId}`);
  if (!link || !link.is_primary_guardian) return null;
  const student = await getJson<StudentRecord>(kv, `${P.student}${link.student_id}`);
  if (!student) return null;

  student.frozen = true;
  await putJson(kv, `${P.student}${link.student_id}`, student);

  const links = await linksForStudent(kv, link.student_id);
  for (const l of links) {
    if (l.status === 'active') {
      l.status = 'frozen';
      await putJson(kv, `${P.link}${l.id}`, l);
    }
  }
  link.status = 'frozen';
  await putJson(kv, `${P.link}${linkId}`, link);
  return link;
}

export async function createClassTeacher(
  kv: KVNamespace,
  input: { teacher_id: string; class_id: string; division_id: string },
): Promise<ClassTeacherRecord | null> {
  if (!(await getTeacher(kv, input.teacher_id))) return null;
  if (!(await getClass(kv, input.class_id))) return null;
  if (!(await getDivision(kv, input.division_id))) return null;
  const row: ClassTeacherRecord = { id: `ct_${id().slice(0, 8)}`, ...input };
  await putJson(kv, `${P.classTeacher}${row.id}`, row);
  await appendId(kv, P.listClassTeachers, row.id);
  return row;
}

export async function listClassTeachers(kv: KVNamespace): Promise<ClassTeacherRecord[]> {
  return listByIds<ClassTeacherRecord>(kv, P.listClassTeachers, P.classTeacher);
}

export async function createTeachingAssignment(
  kv: KVNamespace,
  input: {
    teacher_id: string;
    class_id: string;
    division_id: string;
    subject_id: string;
    starts_on: string;
    ends_on?: string | null;
  },
): Promise<TeachingAssignmentRecord | null> {
  if (!(await getTeacher(kv, input.teacher_id))) return null;
  if (!(await getClass(kv, input.class_id))) return null;
  if (!(await getDivision(kv, input.division_id))) return null;
  const subject = await getJson<SubjectRecord>(kv, `${P.subject}${input.subject_id}`);
  if (!subject) return null;
  const row: TeachingAssignmentRecord = {
    id: `ta_${id().slice(0, 8)}`,
    teacher_id: input.teacher_id,
    class_id: input.class_id,
    division_id: input.division_id,
    subject_id: input.subject_id,
    starts_on: input.starts_on,
    ends_on: input.ends_on ?? null,
  };
  await putJson(kv, `${P.teaching}${row.id}`, row);
  await appendId(kv, P.listTeaching, row.id);
  return row;
}

export async function listTeachingAssignments(kv: KVNamespace): Promise<TeachingAssignmentRecord[]> {
  return listByIds<TeachingAssignmentRecord>(kv, P.listTeaching, P.teaching);
}

export async function deleteTeachingAssignment(kv: KVNamespace, assignmentId: string): Promise<boolean> {
  const row = await getJson<TeachingAssignmentRecord>(kv, `${P.teaching}${assignmentId}`);
  if (!row) return false;
  await kv.delete(`${P.teaching}${assignmentId}`);
  const ids = (await getJson<string[]>(kv, P.listTeaching)) ?? [];
  const next = ids.filter((id) => id !== assignmentId);
  await putJson(kv, P.listTeaching, next);
  return true;
}

export async function linkedContactStudentView(
  kv: KVNamespace,
  userId: string,
  studentId: string,
): Promise<
  | { ok: true; view: { id: string; name: string; class_name: string; division_name: string; access_status: 'active' | 'frozen' } }
  | { ok: false; code: 'NOT_LINKED' | 'FROZEN' | 'NOT_FOUND' }
> {
  const lc = await findLinkedContactByUserId(kv, userId);
  if (!lc) return { ok: false, code: 'NOT_LINKED' };
  const student = await getJson<StudentRecord>(kv, `${P.student}${studentId}`);
  if (!student) return { ok: false, code: 'NOT_FOUND' };
  if (student.frozen) return { ok: false, code: 'FROZEN' };

  const links = await linksForStudent(kv, studentId);
  const mine = links.find(
    (l) => l.linked_contact_id === lc.id && l.status !== 'revoked' && !l.is_restricted,
  );
  if (!mine || mine.status === 'frozen') return { ok: false, code: mine ? 'FROZEN' : 'NOT_LINKED' };

  const klass = await getClass(kv, student.class_id);
  const division = await getDivision(kv, student.division_id);
  return {
    ok: true,
    view: {
      id: student.id,
      name: student.name,
      class_name: klass?.name ?? '',
      division_name: division?.name ?? '',
      access_status: student.frozen ? 'frozen' : 'active',
    },
  };
}

// --- Move to a new school year (F41) ---

export const putStudent = (kv: KVNamespace, student: StudentRecord) => putJson(kv, `${P.student}${student.id}`, student);
export const putStudentLink = (kv: KVNamespace, link: StudentLinkRecord) => putJson(kv, `${P.link}${link.id}`, link);

/** Saves rows and removes others, writing each list once. */
async function writeRows(kv: KVNamespace, listKey: string, prefix: string, rows: { id: string }[], drop: string[] = []) {
  await Promise.all(rows.map((row) => putJson(kv, `${prefix}${row.id}`, row)));
  const ids = (await getJson<string[]>(kv, listKey)) ?? [];
  const next = [...new Set([...ids, ...rows.map((r) => r.id)])].filter((rowId) => !drop.includes(rowId));
  if (JSON.stringify(next) !== JSON.stringify(ids)) await putJson(kv, listKey, next);
  await Promise.all(drop.map((rowId) => kv.delete(`${prefix}${rowId}`)));
}

export const writeClassTeachers = (kv: KVNamespace, rows: ClassTeacherRecord[], drop: string[]) =>
  writeRows(kv, P.listClassTeachers, P.classTeacher, rows, drop);

export const writeTeachingAssignments = (kv: KVNamespace, rows: TeachingAssignmentRecord[]) =>
  writeRows(kv, P.listTeaching, P.teaching, rows);

// --- A child leaves and is erased (F31) ---

/** Takes the child off class lists and ends every guardian's access. The register entry stays. */
export async function closeStudentAccess(kv: KVNamespace, studentId: string): Promise<void> {
  const student = await getStudent(kv, studentId);
  if (!student) return;
  await putJson(kv, `${P.student}${studentId}`, { ...student, status: 'inactive', frozen: true });
  for (const link of await linksForStudent(kv, studentId)) {
    if (link.status !== 'revoked') await putJson(kv, `${P.link}${link.id}`, { ...link, status: 'revoked' });
  }
}

export type GuardianErasure = {
  contact: LinkedContactRecord;
  /** `kept`: has another child here. `staff`: also works here, so only the parent side goes. */
  outcome: 'erased' | 'kept' | 'staff';
};

/** What erasing a child means for each of its guardians, removed ones included. */
export async function guardianErasures(kv: KVNamespace, studentId: string): Promise<GuardianErasure[]> {
  const [links, students] = await Promise.all([linksForStudent(kv, studentId), listAllStudents(kv)]);
  const others = await Promise.all(students.filter((s) => s.id !== studentId).map((s) => linksForStudent(kv, s.id)));
  const busy = new Set(others.flat().filter((l) => l.status !== 'revoked').map((l) => l.linked_contact_id));
  const contacts = await getMany<LinkedContactRecord>(
    kv,
    [...new Set(links.map((l) => l.linked_contact_id))].map((contactId) => `${P.lc}${contactId}`),
  );
  return Promise.all(
    contacts.map(async (contact) => {
      if (busy.has(contact.id)) return { contact, outcome: 'kept' as const };
      const user = await findUserById(kv, contact.user_id);
      return { contact, outcome: user?.roles.some((r) => r !== 'LinkedContact') ? ('staff' as const) : ('erased' as const) };
    }),
  );
}

/** Deletes a guardian's login, email and phone. The name stays: the register and consents refer to it. */
export async function eraseGuardian(kv: KVNamespace, { contact, outcome }: GuardianErasure): Promise<void> {
  if (outcome === 'kept') return;
  await deletePushUser(kv, contact.user_id);
  await dropJoinCode(kv, contact.id);
  await deleteForFamily(kv, contact.user_id);
  if (outcome === 'staff') await removeUserRole(kv, contact.user_id, 'LinkedContact');
  else {
    await revokeAllSessionsForUser(kv, contact.user_id);
    await deleteAuthUser(kv, contact.user_id);
  }
  await kv.delete(`${P.lcUser}${contact.user_id}`);
  await kv.delete(`${P.contactStudents}${contact.id}`);
  const ids = (await getJson<string[]>(kv, P.listLc)) ?? [];
  if (ids.includes(contact.id)) await putJson(kv, P.listLc, ids.filter((other) => other !== contact.id));
  await putJson(kv, `${P.lc}${contact.id}`, { ...contact, email: '', phone: null, status: 'inactive' });
}

// --- Staff handover (catalogue 1.10 / 7.10) ---
// Chat threads belong to student × subject, so whoever holds the active TeachingAssignment
// for that class/division/subject reads and replies to them. Handing over a teacher's
// assignments therefore hands over their parent chats, with full history.

export function isoDay(offsetDays = 0, from = new Date()): string {
  const d = new Date(from);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export function assignmentActiveOn(row: TeachingAssignmentRecord, day: string): boolean {
  return row.ends_on == null || row.ends_on >= day;
}

export type TeacherWorkload = {
  teaching_assignments: TeachingAssignmentRecord[];
  class_teacher: ClassTeacherRecord | null;
};

/** Active work a teacher still holds: teaching assignments not yet ended, and a class-teacher role. */
export async function teacherWorkload(kv: KVNamespace, teacherId: string): Promise<TeacherWorkload> {
  const today = isoDay();
  const [assignments, classTeacher] = await Promise.all([
    listTeachingAssignments(kv),
    findClassTeacherForTeacher(kv, teacherId),
  ]);
  return {
    teaching_assignments: assignments.filter((a) => a.teacher_id === teacherId && assignmentActiveOn(a, today)),
    class_teacher: classTeacher,
  };
}

export function hasWorkload(work: TeacherWorkload): boolean {
  return work.teaching_assignments.length > 0 || work.class_teacher != null;
}

/**
 * Moves a teacher's active work to another teacher:
 * - each active teaching assignment is ended yesterday (kept as history) and recreated for the
 *   new teacher from today, unless they already teach that class/division/subject;
 * - the class-teacher role moves to the new teacher.
 * Throws HANDOVER_SAME_TEACHER, HANDOVER_TARGET_INVALID or CLASS_TEACHER_CONFLICT.
 */
export async function handOverTeacherWork(
  kv: KVNamespace,
  fromTeacherId: string,
  toTeacherId: string,
): Promise<{ moved_assignments: number; class_teacher_moved: boolean } | null> {
  if (fromTeacherId === toTeacherId) throw new Error('HANDOVER_SAME_TEACHER');
  const from = await getTeacher(kv, fromTeacherId);
  if (!from) return null;
  const to = await getTeacher(kv, toTeacherId);
  if (!to || to.status !== 'active') throw new Error('HANDOVER_TARGET_INVALID');

  const work = await teacherWorkload(kv, fromTeacherId);
  if (work.class_teacher && (await findClassTeacherForTeacher(kv, toTeacherId))) {
    throw new Error('CLASS_TEACHER_CONFLICT');
  }

  const today = isoDay();
  const yesterday = isoDay(-1);
  const all = await listTeachingAssignments(kv);
  let moved = 0;
  for (const row of work.teaching_assignments) {
    await putJson(kv, `${P.teaching}${row.id}`, { ...row, ends_on: yesterday });
    const alreadyTeaches = all.some(
      (a) =>
        a.teacher_id === toTeacherId &&
        a.class_id === row.class_id &&
        a.division_id === row.division_id &&
        a.subject_id === row.subject_id &&
        assignmentActiveOn(a, today),
    );
    if (!alreadyTeaches) {
      await createTeachingAssignment(kv, {
        teacher_id: toTeacherId,
        class_id: row.class_id,
        division_id: row.division_id,
        subject_id: row.subject_id,
        starts_on: today,
      });
    }
    moved += 1;
  }

  if (work.class_teacher) {
    await putJson(kv, `${P.classTeacher}${work.class_teacher.id}`, {
      ...work.class_teacher,
      teacher_id: toTeacherId,
    });
  }
  return { moved_assignments: moved, class_teacher_moved: work.class_teacher != null };
}

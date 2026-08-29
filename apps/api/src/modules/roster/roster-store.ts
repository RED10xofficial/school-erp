import {
  createAuthUser,
  findUserById,
  updateAuthUserProfile,
} from '../auth/user-store';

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
};

export type StudentLinkRecord = {
  id: string;
  student_id: string;
  linked_contact_id: string;
  is_primary_guardian: boolean;
  status: LinkStatus;
};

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

export async function ensureSeedLinkedContact(kv: KVNamespace): Promise<LinkedContactRecord> {
  const user = await findUserById(kv, 'usr_seed_parent');
  if (!user) throw new Error('seed parent missing');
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
  const ids = (await getJson<string[]>(kv, P.listTeachers)) ?? [];
  const out: TeacherRecord[] = [];
  for (const tid of ids) {
    const t = await getJson<TeacherRecord>(kv, `${P.teacher}${tid}`);
    if (t) out.push(t);
  }
  return out;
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
  const ids = (await getJson<string[]>(kv, P.listTeachers)) ?? [];
  for (const tid of ids) {
    const teacher = await getTeacher(kv, tid);
    if (teacher?.user_id === userId) return teacher;
  }
  return null;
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

export async function listStudentsInDivision(
  kv: KVNamespace,
  divisionId: string,
): Promise<StudentRecord[]> {
  const ids = (await getJson<string[]>(kv, P.listStudents)) ?? [];
  const out: StudentRecord[] = [];
  for (const sid of ids) {
    const student = await getStudent(kv, sid);
    if (student && student.division_id === divisionId) out.push(student);
  }
  return out;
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
  return teacher;
}

export async function ensureSeedAdmin(kv: KVNamespace): Promise<AdminRecord> {
  const user = await findUserById(kv, 'usr_seed_admin');
  if (!user) throw new Error('seed admin missing');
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
  const ids = (await getJson<string[]>(kv, P.listAdmins)) ?? [];
  const out: AdminRecord[] = [];
  for (const aid of ids) {
    const admin = await getJson<AdminRecord>(kv, `${P.admin}${aid}`);
    if (admin) out.push(admin);
  }
  return out;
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
  return admin;
}

export async function listLinkedContacts(kv: KVNamespace): Promise<LinkedContactRecord[]> {
  const ids = (await getJson<string[]>(kv, P.listLc)) ?? [];
  const out: LinkedContactRecord[] = [];
  for (const lid of ids) {
    const lc = await getJson<LinkedContactRecord>(kv, `${P.lc}${lid}`);
    if (lc) out.push(lc);
  }
  return out;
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
  const ids = (await getJson<string[]>(kv, P.listClasses)) ?? [];
  const items = [];
  for (const cid of ids) {
    const raw = await getJson<ClassRecord>(kv, `${P.class}${cid}`);
    if (!raw) continue;
    const klass: ClassRecord = { ...raw, kind: raw.kind ?? 'standard' };
    const allDivisions = await listAllDivisions(kv);
    items.push({ ...klass, divisions: allDivisions.filter((d) => d.class_id === cid) });
  }
  return items;
}

async function listAllDivisions(kv: KVNamespace): Promise<DivisionRecord[]> {
  const list = await kv.list({ prefix: P.division });
  const out: DivisionRecord[] = [];
  for (const k of list.keys) {
    const d = await getJson<DivisionRecord>(kv, k.name);
    if (d) out.push(d);
  }
  return out;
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
  const ids = (await getJson<string[]>(kv, P.listSubjects)) ?? [];
  const out: SubjectRecord[] = [];
  for (const sid of ids) {
    const s = await getJson<SubjectRecord>(kv, `${P.subject}${sid}`);
    if (s) out.push(s);
  }
  return out;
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
    status: 'active',
  };

  await putJson(kv, `${P.student}${student.id}`, student);
  await putJson(kv, `${P.link}${link.id}`, link);
  await setStudentLinkIds(kv, student.id, [link.id]);
  await appendId(kv, P.listStudents, student.id);

  // ponytail: dev seed links demo parent (usr_seed_parent) for mobile AC7 smoke; drop when admin assigns links only
  try {
    const seedParent = await ensureSeedLinkedContact(kv);
    if (seedParent.id !== primaryLc.id) {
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
    }
  } catch {
    /* seed parent optional outside dev fixtures */
  }

  return { student, link, primary: primaryLc };
}

export async function listStudents(kv: KVNamespace) {
  const ids = (await getJson<string[]>(kv, P.listStudents)) ?? [];
  const items = [];
  for (const sid of ids) {
    const row = await studentAdminView(kv, sid);
    if (row) items.push(row);
  }
  return items;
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
  const out: StudentLinkRecord[] = [];
  for (const lid of ids) {
    const link = await getJson<StudentLinkRecord>(kv, `${P.link}${lid}`);
    if (link) out.push(link);
  }
  return out;
}

/** Student display names per LinkedContact (non-revoked links), for admin search. */
export async function linkedStudentNamesByContactId(
  kv: KVNamespace,
): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  const studentIds = (await getJson<string[]>(kv, P.listStudents)) ?? [];
  for (const sid of studentIds) {
    const student = await getJson<StudentRecord>(kv, `${P.student}${sid}`);
    if (!student) continue;
    const links = await linksForStudent(kv, sid);
    for (const link of links) {
      if (link.status === 'revoked') continue;
      const names = map.get(link.linked_contact_id) ?? [];
      if (!names.includes(student.name)) names.push(student.name);
      map.set(link.linked_contact_id, names);
    }
  }
  return map;
}

/** Active selectable students linked to a LinkedContact (excludes frozen/revoked). */
export async function selectableStudentIdsForContact(
  kv: KVNamespace,
  linkedContactId: string,
): Promise<string[]> {
  const ids = (await getJson<string[]>(kv, P.listStudents)) ?? [];
  const out: string[] = [];
  for (const sid of ids) {
    const student = await getJson<StudentRecord>(kv, `${P.student}${sid}`);
    if (!student || student.frozen) continue;
    const links = await linksForStudent(kv, sid);
    const mine = links.find(
      (l) => l.linked_contact_id === linkedContactId && l.status === 'active',
    );
    if (mine) out.push(sid);
  }
  return out;
}

/** True when contact has any student link (including frozen), excluding revoked only. */
export async function hasLinkedStudentsForContact(
  kv: KVNamespace,
  linkedContactId: string,
): Promise<boolean> {
  const ids = (await getJson<string[]>(kv, P.listStudents)) ?? [];
  for (const sid of ids) {
    const links = await linksForStudent(kv, sid);
    if (links.some((l) => l.linked_contact_id === linkedContactId && l.status !== 'revoked')) {
      return true;
    }
  }
  return false;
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
  for (const link of links) {
    link.is_primary_guardian = link.linked_contact_id === linkedContactId;
    if (link.is_primary_guardian) link.status = 'active';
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
  }

  student.frozen = false;
  await putJson(kv, `${P.student}${studentId}`, student);
  return studentAdminView(kv, studentId);
}

export async function createStudentLink(
  kv: KVNamespace,
  input: { student_id: string; linked_contact_id: string; is_primary_guardian?: boolean },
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
  const link: StudentLinkRecord = {
    id: `lnk_${id().slice(0, 8)}`,
    student_id: input.student_id,
    linked_contact_id: input.linked_contact_id,
    is_primary_guardian: input.is_primary_guardian ?? false,
    status: 'active',
  };
  await putJson(kv, `${P.link}${link.id}`, link);
  const ids = await studentLinkIds(kv, input.student_id);
  ids.push(link.id);
  await setStudentLinkIds(kv, input.student_id, ids);
  return link;
}

export async function revokeStudentLink(kv: KVNamespace, linkId: string): Promise<boolean> {
  const link = await getJson<StudentLinkRecord>(kv, `${P.link}${linkId}`);
  if (!link) return false;
  link.status = 'revoked';
  await putJson(kv, `${P.link}${linkId}`, link);
  return true;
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
  const ids = (await getJson<string[]>(kv, P.listClassTeachers)) ?? [];
  const out: ClassTeacherRecord[] = [];
  for (const cid of ids) {
    const row = await getJson<ClassTeacherRecord>(kv, `${P.classTeacher}${cid}`);
    if (row) out.push(row);
  }
  return out;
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
  const ids = (await getJson<string[]>(kv, P.listTeaching)) ?? [];
  const out: TeachingAssignmentRecord[] = [];
  for (const tid of ids) {
    const row = await getJson<TeachingAssignmentRecord>(kv, `${P.teaching}${tid}`);
    if (row) out.push(row);
  }
  return out;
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
  const mine = links.find((l) => l.linked_contact_id === lc.id && l.status !== 'revoked');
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

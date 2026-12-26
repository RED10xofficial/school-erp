import { ensureDevSeedUser, ensureSeedUsers, findUserById } from '../auth/user-store';
import { submitTeacherAttendanceDay } from '../attendance/attendance-store';
import type {
  ClassRecord,
  ClassTeacherRecord,
  DivisionRecord,
  LinkedContactRecord,
  StudentLinkRecord,
  StudentRecord,
  SubjectRecord,
  TeacherRecord,
  TeachingAssignmentRecord,
} from './roster-store';
import {
  noteContactStudent,
  ensureSeedLinkedContact,
  getClass,
  getDivision,
  getStudent,
  getTeacher,
} from './roster-store';

// ponytail: dev-only KV fixtures — fixed ids for idempotent smoke; drop when admin CRUD is default path

const ADMITTED_ON = '2026-04-01';
const TEACHING_STARTS = '2026-04-01';

const TEACHER_ID = 'tch_seed_teacher';
const DEV_ACCOUNT_PASSWORD = 'Qwerty@1';

const EXTRA_TEACHER_SEEDS = [
  {
    userId: 'usr_seed_teacher2',
    teacherId: 'tch_seed_teacher2',
    email: 'teacher2@classsync.school',
    name: 'Priya Nambiar',
  },
  {
    userId: 'usr_seed_teacher3',
    teacherId: 'tch_seed_teacher3',
    email: 'teacher3@classsync.school',
    name: 'Rajesh Kumar',
  },
  {
    userId: 'usr_seed_teacher4',
    teacherId: 'tch_seed_teacher4',
    email: 'teacher4@classsync.school',
    name: 'Suma Menon',
  },
  {
    userId: 'usr_seed_teacher5',
    teacherId: 'tch_seed_teacher5',
    email: 'teacher5@classsync.school',
    name: 'Anil Varma',
  },
] as const;

const EXTRA_PARENT_SEEDS = [
  {
    userId: 'usr_seed_parent2',
    lcId: 'lc_seed_parent2',
    email: 'parent2@classsync.school',
    name: 'Lakshmi Varma',
    phone: '+91-98470-00002',
  },
  {
    userId: 'usr_seed_parent3',
    lcId: 'lc_seed_parent3',
    email: 'parent3@classsync.school',
    name: 'Mohan Iyer',
    phone: '+91-98470-00003',
  },
  {
    userId: 'usr_seed_parent4',
    lcId: 'lc_seed_parent4',
    email: 'parent4@classsync.school',
    name: 'Beena Thomas',
    phone: '+91-98470-00004',
  },
  {
    userId: 'usr_seed_parent5',
    lcId: 'lc_seed_parent5',
    email: 'parent5@classsync.school',
    name: 'Suresh Pillai',
    phone: '+91-98470-00005',
  },
] as const;

const SECONDARY_LINK_SEEDS = [
  { linkId: 'lnk_sec_009_p2', studentId: 'stu_seed_009', lcId: 'lc_seed_parent2' },
  { linkId: 'lnk_sec_010_p2', studentId: 'stu_seed_010', lcId: 'lc_seed_parent2' },
  { linkId: 'lnk_sec_011_p3', studentId: 'stu_seed_011', lcId: 'lc_seed_parent3' },
  { linkId: 'lnk_sec_012_p3', studentId: 'stu_seed_012', lcId: 'lc_seed_parent3' },
  { linkId: 'lnk_sec_013_p4', studentId: 'stu_seed_013', lcId: 'lc_seed_parent4' },
  { linkId: 'lnk_sec_014_p4', studentId: 'stu_seed_014', lcId: 'lc_seed_parent4' },
  { linkId: 'lnk_sec_015_p5', studentId: 'stu_seed_015', lcId: 'lc_seed_parent5' },
  { linkId: 'lnk_sec_016_p5', studentId: 'stu_seed_016', lcId: 'lc_seed_parent5' },
] as const;

const EXTRA_CLASS_TEACHER_SEEDS = [
  { id: 'ct_seed_6b', teacherId: 'tch_seed_teacher2', classId: 'cls_seed_6', divisionId: 'div_seed_6b' },
  { id: 'ct_seed_7a', teacherId: 'tch_seed_teacher3', classId: 'cls_seed_7', divisionId: 'div_seed_7a' },
  { id: 'ct_seed_7b', teacherId: 'tch_seed_teacher4', classId: 'cls_seed_7', divisionId: 'div_seed_7b' },
  { id: 'ct_seed_8a', teacherId: 'tch_seed_teacher5', classId: 'cls_seed_8', divisionId: 'div_seed_8a' },
] as const;

const EXTRA_TEACHING_SEEDS = [
  { id: 'ta_seed_6b_math', teacherId: 'tch_seed_teacher2', classId: 'cls_seed_6', divisionId: 'div_seed_6b', subjectId: 'sub_seed_math' },
  { id: 'ta_seed_7a_eng', teacherId: 'tch_seed_teacher3', classId: 'cls_seed_7', divisionId: 'div_seed_7a', subjectId: 'sub_seed_eng' },
  { id: 'ta_seed_7b_sci', teacherId: 'tch_seed_teacher4', classId: 'cls_seed_7', divisionId: 'div_seed_7b', subjectId: 'sub_seed_sci' },
  { id: 'ta_seed_8a_ml', teacherId: 'tch_seed_teacher5', classId: 'cls_seed_8', divisionId: 'div_seed_8a', subjectId: 'sub_seed_ml' },
] as const;

const CLASS_SEEDS = [
  {
    id: 'cls_seed_5',
    name: 'Class 5',
    grade: '5',
    divisions: [
      { id: 'div_seed_5a', name: 'A' },
      { id: 'div_seed_5b', name: 'B' },
    ],
  },
  {
    id: 'cls_seed_6',
    name: 'Class 6',
    grade: '6',
    divisions: [
      { id: 'div_seed_6a', name: 'A' },
      { id: 'div_seed_6b', name: 'B' },
    ],
  },
  {
    id: 'cls_seed_7',
    name: 'Class 7',
    grade: '7',
    divisions: [
      { id: 'div_seed_7a', name: 'A' },
      { id: 'div_seed_7b', name: 'B' },
    ],
  },
  {
    id: 'cls_seed_8',
    name: 'Class 8',
    grade: '8',
    divisions: [
      { id: 'div_seed_8a', name: 'A' },
      { id: 'div_seed_8b', name: 'B' },
    ],
  },
] as const;

const SUBJECT_SEEDS = [
  { id: 'sub_seed_math', name: 'Mathematics' },
  { id: 'sub_seed_eng', name: 'English' },
  { id: 'sub_seed_sci', name: 'Science' },
  { id: 'sub_seed_ml', name: 'Malayalam' },
  { id: 'sub_seed_soc', name: 'Social Studies' },
] as const;

const STUDENT_NAMES = [
  'Ananya Nair',
  'Arjun Menon',
  'Meera Krishnan',
  'Dev Prasad',
  'Isha Varma',
  'Rohan Pillai',
  'Priya Thomas',
  'Adithyan Suresh',
  'Kavya Menon',
  'Nithin Raj',
  'Sneha Das',
  'Vivek Nambiar',
  'Lakshmi Iyer',
  'Harish Kumar',
  'Divya Mohan',
  'Akash Venugopal',
  'Neha Balakrishnan',
  'Sanjay Kurup',
  'Anjali Ravi',
  'Kiran Oommen',
  'Parvathy Nair',
  'Rahul George',
  'Shreya Mathew',
  'Manu Krishnan',
  'Arya Sunil',
  'Deepak Chandran',
  'Reshma Prakash',
  'Vishnu Unni',
  'Gayathri Babu',
  'Fahad Ali',
  'Nandini Joshi',
  'Tarun Sekhar',
] as const;

const CLASS_TEACHER_SEEDS = [
  { id: 'ct_seed_5a', classId: 'cls_seed_5', divisionId: 'div_seed_5a' },
  { id: 'ct_seed_5b', classId: 'cls_seed_5', divisionId: 'div_seed_5b' },
  { id: 'ct_seed_6a', classId: 'cls_seed_6', divisionId: 'div_seed_6a' },
] as const;

const TEACHING_SEEDS = [
  { id: 'ta_seed_5a_math', classId: 'cls_seed_5', divisionId: 'div_seed_5a', subjectId: 'sub_seed_math' },
  { id: 'ta_seed_5a_eng', classId: 'cls_seed_5', divisionId: 'div_seed_5a', subjectId: 'sub_seed_eng' },
  { id: 'ta_seed_5a_sci', classId: 'cls_seed_5', divisionId: 'div_seed_5a', subjectId: 'sub_seed_sci' },
  { id: 'ta_seed_5b_math', classId: 'cls_seed_5', divisionId: 'div_seed_5b', subjectId: 'sub_seed_math' },
  { id: 'ta_seed_5b_ml', classId: 'cls_seed_5', divisionId: 'div_seed_5b', subjectId: 'sub_seed_ml' },
  { id: 'ta_seed_6a_math', classId: 'cls_seed_6', divisionId: 'div_seed_6a', subjectId: 'sub_seed_math' },
  { id: 'ta_seed_6a_sci', classId: 'cls_seed_6', divisionId: 'div_seed_6a', subjectId: 'sub_seed_sci' },
  { id: 'ta_seed_6b_eng', classId: 'cls_seed_6', divisionId: 'div_seed_6b', subjectId: 'sub_seed_eng' },
] as const;

const P = {
  teacher: 'roster:teacher:',
  lc: 'roster:lc:',
  student: 'roster:student:',
  link: 'roster:link:',
  studentLinks: 'roster:student_links:',
  class: 'roster:class:',
  division: 'roster:division:',
  subject: 'roster:subject:',
  classTeacher: 'roster:class_teacher:',
  teaching: 'roster:teaching:',
  listTeachers: 'roster:list:teachers',
  listStudents: 'roster:list:students',
  listClasses: 'roster:list:classes',
  listClassTeachers: 'roster:list:class_teachers',
  listSubjects: 'roster:list:subjects',
  listTeaching: 'roster:list:teaching',
  listLc: 'roster:list:lc',
  lcUser: 'roster:lc_user:',
};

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

function buildStudentSeeds() {
  const out: {
    id: string;
    name: string;
    admission_no: string;
    classId: string;
    divisionId: string;
  }[] = [];
  let index = 0;
  for (const klass of CLASS_SEEDS) {
    for (const division of klass.divisions) {
      for (let slot = 0; slot < 4; slot += 1) {
        const n = index + 1;
        out.push({
          id: `stu_seed_${String(n).padStart(3, '0')}`,
          name: STUDENT_NAMES[index] ?? `Student ${n}`,
          admission_no: `ADM-2026-${String(n).padStart(3, '0')}`,
          classId: klass.id,
          divisionId: division.id,
        });
        index += 1;
      }
    }
  }
  return out;
}

const STUDENT_SEEDS = buildStudentSeeds();

async function upsertExtraTeacher(
  kv: KVNamespace,
  seed: (typeof EXTRA_TEACHER_SEEDS)[number],
): Promise<TeacherRecord> {
  const existing = await getTeacher(kv, seed.teacherId);
  if (existing) return existing;

  const user = await ensureDevSeedUser(
    kv,
    {
      id: seed.userId,
      email: seed.email,
      phone: null,
      display_name: seed.name,
      roles: ['Teacher'],
    },
    DEV_ACCOUNT_PASSWORD,
  );

  const teacher: TeacherRecord = {
    id: seed.teacherId,
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    status: 'active',
  };
  await putJson(kv, `${P.teacher}${teacher.id}`, teacher);
  await appendId(kv, P.listTeachers, teacher.id);
  return teacher;
}

async function upsertExtraParent(
  kv: KVNamespace,
  seed: (typeof EXTRA_PARENT_SEEDS)[number],
): Promise<LinkedContactRecord> {
  const existing = await getJson<LinkedContactRecord>(kv, `${P.lc}${seed.lcId}`);
  if (existing) return existing;

  const user = await ensureDevSeedUser(
    kv,
    {
      id: seed.userId,
      email: seed.email,
      phone: seed.phone,
      display_name: seed.name,
      roles: ['LinkedContact'],
    },
    DEV_ACCOUNT_PASSWORD,
  );

  const lc: LinkedContactRecord = {
    id: seed.lcId,
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    phone: seed.phone,
    status: 'active',
  };
  await putJson(kv, `${P.lc}${lc.id}`, lc);
  await putJson(kv, `${P.lcUser}${user.id}`, lc);
  await appendId(kv, P.listLc, lc.id);
  return lc;
}

async function upsertSecondaryLink(
  kv: KVNamespace,
  seed: (typeof SECONDARY_LINK_SEEDS)[number],
): Promise<StudentLinkRecord | null> {
  const student = await getStudent(kv, seed.studentId);
  const lc = await getJson<LinkedContactRecord>(kv, `${P.lc}${seed.lcId}`);
  if (!student || !lc) return null;

  const existing = await getJson<StudentLinkRecord>(kv, `${P.link}${seed.linkId}`);
  if (existing) return existing;

  const link: StudentLinkRecord = {
    id: seed.linkId,
    student_id: seed.studentId,
    linked_contact_id: seed.lcId,
    is_primary_guardian: false,
    status: 'active',
    can_pickup: true,
  };
  await putJson(kv, `${P.link}${link.id}`, link);
  await noteContactStudent(kv, seed.lcId, seed.studentId);
  const ids = (await getJson<string[]>(kv, `${P.studentLinks}${seed.studentId}`)) ?? [];
  if (!ids.includes(link.id)) {
    ids.push(link.id);
    await putJson(kv, `${P.studentLinks}${seed.studentId}`, ids);
  }
  return link;
}

async function upsertClassTeacherForTeacher(
  kv: KVNamespace,
  seed: (typeof EXTRA_CLASS_TEACHER_SEEDS)[number],
): Promise<ClassTeacherRecord | null> {
  if (!(await getTeacher(kv, seed.teacherId))) return null;
  return upsertClassTeacher(kv, {
    id: seed.id,
    teacherId: seed.teacherId,
    classId: seed.classId,
    divisionId: seed.divisionId,
  });
}

async function upsertTeachingForTeacher(
  kv: KVNamespace,
  seed: (typeof EXTRA_TEACHING_SEEDS)[number],
): Promise<TeachingAssignmentRecord | null> {
  if (!(await getTeacher(kv, seed.teacherId))) return null;
  return upsertTeachingAssignment(kv, {
    id: seed.id,
    teacherId: seed.teacherId,
    classId: seed.classId,
    divisionId: seed.divisionId,
    subjectId: seed.subjectId,
  });
}

export async function ensureSeedTeacher(kv: KVNamespace): Promise<TeacherRecord> {
  const existing = await getTeacher(kv, TEACHER_ID);
  if (existing) return existing;
  const user = await findUserById(kv, 'usr_seed_teacher');
  if (!user) throw new Error('seed teacher missing');
  const teacher: TeacherRecord = {
    id: TEACHER_ID,
    user_id: user.id,
    display_name: user.display_name,
    email: user.email,
    status: 'active',
  };
  await putJson(kv, `${P.teacher}${teacher.id}`, teacher);
  await appendId(kv, P.listTeachers, teacher.id);
  return teacher;
}

async function upsertClass(kv: KVNamespace, seed: (typeof CLASS_SEEDS)[number]): Promise<ClassRecord> {
  const existing = await getClass(kv, seed.id);
  if (existing) return existing;
  const klass: ClassRecord = {
    id: seed.id,
    name: seed.name,
    grade: seed.grade,
    kind: 'standard',
  };
  await putJson(kv, `${P.class}${klass.id}`, klass);
  await appendId(kv, P.listClasses, klass.id);
  return klass;
}

async function upsertDivision(
  kv: KVNamespace,
  classId: string,
  seed: { id: string; name: string },
): Promise<DivisionRecord> {
  const existing = await getDivision(kv, seed.id);
  if (existing) return existing;
  const division: DivisionRecord = { id: seed.id, class_id: classId, name: seed.name };
  await putJson(kv, `${P.division}${division.id}`, division);
  return division;
}

async function upsertSubject(kv: KVNamespace, seed: (typeof SUBJECT_SEEDS)[number]): Promise<SubjectRecord> {
  const existing = await getJson<SubjectRecord>(kv, `${P.subject}${seed.id}`);
  if (existing) return existing;
  const subject: SubjectRecord = { id: seed.id, name: seed.name };
  await putJson(kv, `${P.subject}${subject.id}`, subject);
  await appendId(kv, P.listSubjects, subject.id);
  return subject;
}

async function upsertClassTeacher(
  kv: KVNamespace,
  seed: { id: string; teacherId: string; classId: string; divisionId: string },
): Promise<ClassTeacherRecord> {
  const existing = await getJson<ClassTeacherRecord>(kv, `${P.classTeacher}${seed.id}`);
  if (existing) return existing;
  const row: ClassTeacherRecord = {
    id: seed.id,
    teacher_id: seed.teacherId,
    class_id: seed.classId,
    division_id: seed.divisionId,
  };
  await putJson(kv, `${P.classTeacher}${row.id}`, row);
  await appendId(kv, P.listClassTeachers, row.id);
  return row;
}

async function upsertTeachingAssignment(
  kv: KVNamespace,
  seed: {
    id: string;
    teacherId: string;
    classId: string;
    divisionId: string;
    subjectId: string;
  },
): Promise<TeachingAssignmentRecord> {
  const existing = await getJson<TeachingAssignmentRecord>(kv, `${P.teaching}${seed.id}`);
  if (existing) return existing;
  const row: TeachingAssignmentRecord = {
    id: seed.id,
    teacher_id: seed.teacherId,
    class_id: seed.classId,
    division_id: seed.divisionId,
    subject_id: seed.subjectId,
    starts_on: TEACHING_STARTS,
    ends_on: null,
  };
  await putJson(kv, `${P.teaching}${row.id}`, row);
  await appendId(kv, P.listTeaching, row.id);
  return row;
}

async function upsertSeedStudent(
  kv: KVNamespace,
  seed: (typeof STUDENT_SEEDS)[number],
  primaryLc: LinkedContactRecord,
): Promise<StudentRecord> {
  const existing = await getStudent(kv, seed.id);
  if (existing) return existing;

  const student: StudentRecord = {
    id: seed.id,
    name: seed.name,
    admission_no: seed.admission_no,
    class_id: seed.classId,
    division_id: seed.divisionId,
    status: 'active',
    frozen: false,
    admitted_on: ADMITTED_ON,
  };
  const link: StudentLinkRecord = {
    id: `lnk_${seed.id}`,
    student_id: seed.id,
    linked_contact_id: primaryLc.id,
    is_primary_guardian: true,
    status: 'active',
    is_fee_payer: true,
    can_pickup: true,
  };

  await putJson(kv, `${P.student}${student.id}`, student);
  await putJson(kv, `${P.link}${link.id}`, link);
  await putJson(kv, `${P.studentLinks}${student.id}`, [link.id]);
  await appendId(kv, P.listStudents, student.id);
  await noteContactStudent(kv, primaryLc.id, student.id);
  return student;
}

async function seedAttendanceMarks(kv: KVNamespace, teacherUserId: string): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  const dayKey = `attendance:day:div_seed_5a:${today}`;
  if (await kv.get(dayKey)) return;

  await submitTeacherAttendanceDay(kv, teacherUserId, {
    date: today,
    marks: [
      { student_id: 'stu_seed_001', status: 'present' },
      { student_id: 'stu_seed_002', status: 'absent' },
      { student_id: 'stu_seed_003', status: 'leave' },
    ],
  });
}

async function seedDashboardDemo(kv: KVNamespace): Promise<void> {
  const marker = 'seed:dashboard:demo:v1';
  if (await kv.get(marker)) return;

  const { upsertStudentInsights } = await import('../parent/student-insights-store');
  await upsertStudentInsights(kv, 'stu_seed_001', {
    study_hours_today: 2,
    activities: [
      { id: 'act_sports', title: 'Sports', subtitle: 'Level 4', icon: 'sports' },
      { id: 'act_arts', title: 'Arts', subtitle: 'Activity completed', icon: 'arts' },
    ],
  });

  const publishedAt = new Date().toISOString();
  const markRows = [
    { studentId: 'stu_seed_001', assignmentId: 'ta_seed_5a_math', score: 86 },
    { studentId: 'stu_seed_001', assignmentId: 'ta_seed_5a_eng', score: 88 },
    { studentId: 'stu_seed_001', assignmentId: 'ta_seed_5a_sci', score: 84 },
    { studentId: 'stu_seed_002', assignmentId: 'ta_seed_5a_math', score: 78 },
    { studentId: 'stu_seed_003', assignmentId: 'ta_seed_5a_math', score: 92 },
    { studentId: 'stu_seed_004', assignmentId: 'ta_seed_5a_math', score: 80 },
  ] as const;

  for (const row of markRows) {
    await putJson(kv, `marks:entry:${row.assignmentId}:${row.studentId}`, {
      student_id: row.studentId,
      assignment_id: row.assignmentId,
      score: row.score,
      feedback: null,
      status: 'published',
      published_at: publishedAt,
      updated_at: publishedAt,
    });
  }

  await kv.put(marker, '1');
}

/** Dev roster: 4 classes × 2 divisions, 32 students, subjects, staff assignments, sample attendance. */
export async function ensureSeedDevRoster(kv: KVNamespace): Promise<void> {
  await ensureSeedUsers(kv);
  const parent = await ensureSeedLinkedContact(kv);
  if (!parent) throw new Error('seed parent missing');
  const teacher = await ensureSeedTeacher(kv);
  const teacherUser = await findUserById(kv, teacher.user_id);
  if (!teacherUser) throw new Error('seed teacher user missing');

  for (const subjectSeed of SUBJECT_SEEDS) {
    await upsertSubject(kv, subjectSeed);
  }

  for (const classSeed of CLASS_SEEDS) {
    await upsertClass(kv, classSeed);
    for (const divisionSeed of classSeed.divisions) {
      await upsertDivision(kv, classSeed.id, divisionSeed);
    }
  }

  for (const classTeacherSeed of CLASS_TEACHER_SEEDS) {
    await upsertClassTeacher(kv, {
      id: classTeacherSeed.id,
      teacherId: teacher.id,
      classId: classTeacherSeed.classId,
      divisionId: classTeacherSeed.divisionId,
    });
  }

  for (const teachingSeed of TEACHING_SEEDS) {
    await upsertTeachingAssignment(kv, {
      id: teachingSeed.id,
      teacherId: teacher.id,
      classId: teachingSeed.classId,
      divisionId: teachingSeed.divisionId,
      subjectId: teachingSeed.subjectId,
    });
  }

  for (const teacherSeed of EXTRA_TEACHER_SEEDS) {
    await upsertExtraTeacher(kv, teacherSeed);
  }

  for (const parentSeed of EXTRA_PARENT_SEEDS) {
    await upsertExtraParent(kv, parentSeed);
  }

  for (const studentSeed of STUDENT_SEEDS) {
    await upsertSeedStudent(kv, studentSeed, parent);
  }

  for (const linkSeed of SECONDARY_LINK_SEEDS) {
    await upsertSecondaryLink(kv, linkSeed);
  }

  for (const classTeacherSeed of EXTRA_CLASS_TEACHER_SEEDS) {
    await upsertClassTeacherForTeacher(kv, classTeacherSeed);
  }

  for (const teachingSeed of EXTRA_TEACHING_SEEDS) {
    await upsertTeachingForTeacher(kv, teachingSeed);
  }

  await seedAttendanceMarks(kv, teacherUser.id);
  await seedDashboardDemo(kv);
}

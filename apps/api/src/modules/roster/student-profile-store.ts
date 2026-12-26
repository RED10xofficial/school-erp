import { listLeaveApplicationsForStudent } from '../leave/leave-store';
import { dueSummary, listStudentDues, netPaidPaise, remainingPaise, serviceDueFor, totalOwedPaise } from '../fees/fees-store';
import { listStudentServiceMemberships } from '../services/services-store';
import {
  findClassTeacherForDivision,
  getClass,
  getDivision,
  getLinkedContact,
  getStudent,
  getTeacher,
  guardianFlags,
  linksForStudent,
  type LinkStatus,
} from './roster-store';

export type AdminStudentProfileLeaveRow = {
  id: string;
  start_date: string;
  end_date: string;
  status: string;
  reason: string;
};

export type AdminStudentProfile = {
  student: {
    id: string;
    name: string;
    admission_no: string;
    status: string;
    admitted_on: string;
    frozen: boolean;
    class_id: string;
    division_id: string;
    class_name: string;
    division_name: string;
    class_label: string;
    /** F41 — earlier classes, the latest first. */
    past_classes: { school_year: string; class_label: string }[];
  };
  primary_guardian: {
    link_id: string;
    linked_contact_id: string;
    display_name: string;
    email: string;
    phone: string | null;
    link_status: LinkStatus | 'frozen';
  };
  /** Every non-revoked guardian of the student, primary first, with their flags. */
  guardians: Array<{
    link_id: string;
    linked_contact_id: string;
    display_name: string;
    email: string;
    phone: string | null;
    is_primary_guardian: boolean;
    is_fee_payer: boolean;
    can_pickup: boolean;
    is_restricted: boolean;
    link_status: LinkStatus;
  }>;
  class_teacher: { display_name: string; email: string } | null;
  extra_services: {
    enrolled: Array<{
      service_id: string;
      title: string;
      enrolled_at: string;
      /** F14 AC 11 — read from the linked fee due, never stored on the enrolment. */
      payment:
        | { available: false }
        | {
            available: true;
            due_id: string;
            status: string;
            amount_paise: number;
            amount_paid_paise: number;
            remaining_paise: number;
            last_channel: 'razorpay' | 'cash' | null;
          };
    }>;
    waitlisted: Array<{ service_id: string; title: string; position: number; joined_at: string }>;
  };
  leave: {
    total_applications: number;
    approved_days: number;
    pending_count: number;
    approved_count: number;
    rejected_count: number;
    recent: AdminStudentProfileLeaveRow[];
  };
  fees: {
    available: true;
    totals: { outstanding_paise: number; paid_paise: number; open_count: number };
    dues: Array<ReturnType<typeof dueSummary>>;
  };
};

function leaveDayCount(startDate: string, endDate: string): number {
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  const diff = Math.floor((end.getTime() - start.getTime()) / 86_400_000);
  return diff >= 0 ? diff + 1 : 0;
}

export async function getAdminStudentProfile(
  kv: KVNamespace,
  studentId: string,
): Promise<AdminStudentProfile | null> {
  const student = await getStudent(kv, studentId);
  if (!student) return null;

  const links = await linksForStudent(kv, studentId);
  const primaryLink = links.find((l) => l.is_primary_guardian);
  if (!primaryLink) return null;
  const lc = await getLinkedContact(kv, primaryLink.linked_contact_id);
  if (!lc) return null;

  const guardianRows = await Promise.all(
    links
      .filter((l) => l.status !== 'revoked')
      .map(async (l) => {
        const contact = l.id === primaryLink.id ? lc : await getLinkedContact(kv, l.linked_contact_id);
        if (!contact) return null;
        return {
          link_id: l.id,
          linked_contact_id: contact.id,
          display_name: contact.display_name,
          email: contact.email,
          phone: contact.phone,
          is_primary_guardian: l.is_primary_guardian,
          ...guardianFlags(l),
          link_status: student.frozen ? ('frozen' as const) : l.status,
        };
      }),
  );
  const guardians = guardianRows
    .filter((g): g is NonNullable<typeof g> => g != null)
    .sort((a, b) => Number(b.is_primary_guardian) - Number(a.is_primary_guardian));

  const klass = await getClass(kv, student.class_id);
  const division = await getDivision(kv, student.division_id);
  const className = klass?.name ?? '—';
  const divisionName = division?.name ?? '—';

  const ct = await findClassTeacherForDivision(kv, student.class_id, student.division_id);
  let classTeacher: AdminStudentProfile['class_teacher'] = null;
  if (ct) {
    const teacher = await getTeacher(kv, ct.teacher_id);
    if (teacher) {
      classTeacher = { display_name: teacher.display_name, email: teacher.email };
    }
  }

  const memberships = await listStudentServiceMemberships(kv, studentId);
  const extra_services: AdminStudentProfile['extra_services'] = {
    waitlisted: memberships.waitlisted,
    enrolled: await Promise.all(
      memberships.enrolled.map(async (row) => {
        const due = await serviceDueFor(kv, studentId, row.service_id);
        return {
          ...row,
          payment: due
            ? {
                available: true as const,
                due_id: due.id,
                status: due.status,
                amount_paise: totalOwedPaise(due),
                amount_paid_paise: due.amount_paid_paise,
                remaining_paise: remainingPaise(due),
                last_channel: due.last_channel,
              }
            : { available: false as const },
        };
      }),
    ),
  };
  const feeDues = (await listStudentDues(kv, studentId)).filter((d) => d.status !== 'cancelled');

  const leavePage = await listLeaveApplicationsForStudent(kv, studentId);
  const leaveRows = leavePage.data.map((app) => ({
    id: app.id,
    start_date: app.start_date,
    end_date: app.end_date,
    status: app.status,
    reason: app.reason,
  }));
  leaveRows.sort((a, b) => b.start_date.localeCompare(a.start_date));

  let approvedDays = 0;
  let pendingCount = 0;
  let approvedCount = 0;
  let rejectedCount = 0;
  for (const app of leavePage.data) {
    if (app.status === 'approved') {
      approvedCount += 1;
      approvedDays += app.day_part === 'full' ? leaveDayCount(app.start_date, app.end_date) : 0.5;
    } else if (app.status === 'pending') {
      pendingCount += 1;
    } else if (app.status === 'rejected') {
      rejectedCount += 1;
    }
  }

  return {
    student: {
      id: student.id,
      name: student.name,
      admission_no: student.admission_no,
      status: student.status,
      admitted_on: student.admitted_on,
      frozen: student.frozen,
      class_id: student.class_id,
      division_id: student.division_id,
      class_name: className,
      division_name: divisionName,
      class_label: `${className} · ${divisionName}`,
      past_classes: (student.past_classes ?? [])
        .map(({ school_year, class_label }) => ({ school_year, class_label }))
        .reverse(),
    },
    primary_guardian: {
      link_id: primaryLink.id,
      linked_contact_id: lc.id,
      display_name: lc.display_name,
      email: lc.email,
      phone: lc.phone,
      link_status: student.frozen ? 'frozen' : primaryLink.status,
    },
    guardians,
    class_teacher: classTeacher,
    extra_services,
    leave: {
      total_applications: leavePage.data.length,
      approved_days: approvedDays,
      pending_count: pendingCount,
      approved_count: approvedCount,
      rejected_count: rejectedCount,
      recent: leaveRows.slice(0, 10),
    },
    fees: {
      available: true,
      totals: {
        outstanding_paise: feeDues.reduce((sum, d) => sum + remainingPaise(d), 0),
        paid_paise: feeDues.reduce((sum, d) => sum + netPaidPaise(d), 0),
        open_count: feeDues.filter((d) => d.status === 'open' || d.status === 'partial').length,
      },
      dues: feeDues.map(dueSummary),
    },
  };
}

import { planStudents, planTeachers, type StudentRow, type TeacherRow } from './import-check';
import {
  createLinkedContact,
  createStudent,
  createStudentLink,
  createTeacher,
  type LinkedContactRecord,
} from './roster-store';

/** F27 — saves one small batch of rows that the check step called ready. */

export type ImportResultRow = {
  row: number;
  /** exists = was already in the school, so nothing was written. */
  status: 'created' | 'exists' | 'error' | 'failed';
  /** Accounts created for this row, so the office knows which passwords are live. */
  new_emails: string[];
};

export type ImportBatchResult = {
  rows: ImportResultRow[];
  student_ids: string[];
  teacher_ids: string[];
};

type Passwords = Record<string, string>;
type OnRowFailed = (row: number, error: unknown) => void;

const LIST_PREFIX = 'roster:list:';

/**
 * KV accepts one write per second to the same key, and every new person is appended to a shared
 * roster list. This holds those list writes back so each list is written once per batch.
 */
function holdListWrites(kv: KVNamespace) {
  const held = new Map<string, string>();
  const wrapped = new Proxy(kv, {
    get(target, prop) {
      if (prop === 'get') {
        return (key: string, options?: unknown) =>
          held.has(key)
            ? Promise.resolve(held.get(key)!)
            : (target.get as (k: string, o?: unknown) => Promise<unknown>)(key, options);
      }
      if (prop === 'put') {
        return async (key: string, value: string, options?: KVNamespacePutOptions) => {
          if (key.startsWith(LIST_PREFIX)) held.set(key, value);
          else await target.put(key, value, options);
        };
      }
      return Reflect.get(target, prop, target) as unknown;
    },
  });
  const flush = async () => {
    for (const [key, value] of held) {
      try {
        await kv.put(key, value);
      } catch {
        // Too soon after the previous batch: wait out the one-second limit and try once more.
        await new Promise((resolve) => setTimeout(resolve, 1100));
        await kv.put(key, value);
      }
    }
  };
  return { kv: wrapped, flush };
}

function passwordFor(passwords: Passwords, email: string): string {
  const password = Object.hasOwn(passwords, email) ? passwords[email] : undefined;
  if (!password) throw new Error('PASSWORD_MISSING');
  return password;
}

export async function importStudents(
  rawKv: KVNamespace,
  rows: StudentRow[],
  passwords: Passwords,
  onRowFailed: OnRowFailed
): Promise<ImportBatchResult> {
  const plans = await planStudents(rawKv, rows);
  const { kv, flush } = holdListWrites(rawKv);
  /** Accounts made in this batch, so brothers and sisters share one parent account. */
  const created = new Map<string, LinkedContactRecord>();
  const result: ImportBatchResult = { rows: [], student_ids: [], teacher_ids: [] };
  try {
    for (const plan of plans) {
      const newEmails: string[] = [];
      let status: ImportResultRow['status'] = plan.status === 'ready' ? 'created' : plan.status;
      if (plan.status === 'ready') {
        try {
          const contacts: LinkedContactRecord[] = [];
          for (const g of plan.guardians) {
            let contact = g.existing ?? created.get(g.email);
            if (!contact) {
              contact = await createLinkedContact(kv, {
                email: g.email,
                display_name: g.name,
                password: passwordFor(passwords, g.email),
                ...(g.phone ? { phone: g.phone } : {}),
              });
              created.set(g.email, contact);
              newEmails.push(g.email);
            }
            contacts.push(contact);
          }
          const { student } = await createStudent(kv, {
            name: plan.source.student_name,
            admission_no: plan.source.admission_no,
            class_id: plan.class_id,
            division_id: plan.division_id,
            primary_guardian: { linked_contact_id: contacts[0]!.id },
          });
          result.student_ids.push(student.id);
          if (contacts[1]) {
            await createStudentLink(kv, {
              student_id: student.id,
              linked_contact_id: contacts[1].id,
            });
          }
        } catch (e) {
          onRowFailed(plan.row, e);
          status = 'failed';
        }
      }
      result.rows.push({ row: plan.row, status, new_emails: newEmails });
    }
  } finally {
    await flush();
  }
  return result;
}

export async function importTeachers(
  rawKv: KVNamespace,
  rows: TeacherRow[],
  passwords: Passwords,
  onRowFailed: OnRowFailed
): Promise<ImportBatchResult> {
  const plans = await planTeachers(rawKv, rows);
  const { kv, flush } = holdListWrites(rawKv);
  const result: ImportBatchResult = { rows: [], student_ids: [], teacher_ids: [] };
  try {
    for (const plan of plans) {
      const newEmails: string[] = [];
      let status: ImportResultRow['status'] = plan.status === 'ready' ? 'created' : plan.status;
      if (plan.status === 'ready') {
        const { email, teacher_name } = plan.source;
        try {
          const teacher = await createTeacher(kv, {
            email,
            display_name: teacher_name,
            password: passwordFor(passwords, email),
          });
          result.teacher_ids.push(teacher.id);
          newEmails.push(email);
        } catch (e) {
          onRowFailed(plan.row, e);
          status = 'failed';
        }
      }
      result.rows.push({ row: plan.row, status, new_emails: newEmails });
    }
  } finally {
    await flush();
  }
  return result;
}

/**
 * F41 — which class a child was in, and when. Records are stored under the class of their day, so
 * after the move to a new school year they are looked up through these helpers.
 */
import type { StudentRecord } from './roster-store';

export type Placement = { class_id: string; division_id: string };

/** A class the child was in before the present one. Oldest first in `StudentRecord.past_classes`. */
export type PastPlacement = Placement & {
  /** The year that ended with it, `2026-27`. */
  school_year: string;
  class_label: string;
  /** The last day in this class. */
  until: string;
  /** The move that ended it, so exactly that move can be undone. */
  move_id: string;
};

type Placed = Pick<StudentRecord, 'class_id' | 'division_id' | 'past_classes'>;

const IST_MS = 330 * 60_000;
/** The day in India of an ISO time. */
export const istDate = (iso: string) => new Date(Date.parse(iso) + IST_MS).toISOString().slice(0, 10);

/** The class on a day. */
export function placementOn(student: Placed, date: string): Placement {
  return student.past_classes?.find((p) => p.until >= date) ?? student;
}

/** The class in a school year; null when the child had left before it. */
export function placementInYear(student: Placed & { status: string }, year: string): Placement | null {
  const past = student.past_classes?.find((p) => p.school_year >= year);
  return past ?? (student.status === 'active' ? student : null);
}

/** Every class of the child, with a test for the days it was in it. */
export function placementPeriods(student: Placed): (Placement & { covers: (date: string) => boolean })[] {
  const past = student.past_classes ?? [];
  const all = [...past.map((p) => ({ ...p, until: p.until })), { ...student, until: '9999-12-31' }];
  return all.map(({ class_id, division_id, until }, i) => {
    const after = i > 0 ? all[i - 1]!.until : '';
    return { class_id, division_id, covers: (date) => date > after && date <= until };
  });
}

/** The day after which the child is in the present class; empty when it never moved. */
export const presentSince = (student: Placed) => student.past_classes?.at(-1)?.until ?? '';

import type { EmergencyContact } from '../../api/child-health';
import { isoToLocalDate, localDateToIso } from '../../lib/dates';

export const MAX_CONTACTS = 5;
export const EMPTY_CONTACT: EmergencyContact = { name: '', relation: '', phone: '' };

/** The same rule as the server: at least seven digits, and only what a phone number is written with. */
export const isPhone = (value: string) =>
  /^\+?[\d ()-]{7,20}$/.test(value.trim()) && (value.match(/\d/g) ?? []).length >= 7;

/** Rows left fully empty are dropped. Null when a row is only partly filled in or its number is wrong. */
export function readContacts(rows: EmergencyContact[]): EmergencyContact[] | null {
  const filled = rows
    .map((r) => ({ name: r.name.trim(), relation: r.relation.trim(), phone: r.phone.trim() }))
    .filter((r) => r.name || r.relation || r.phone);
  return filled.every((r) => r.name && r.relation && isPhone(r.phone)) ? filled : null;
}

export function moveUp<T>(rows: T[], index: number): T[] {
  const next = [...rows];
  next.splice(index - 1, 0, ...next.splice(index, 1));
  return next;
}

export function addDaysIso(iso: string, days: number): string {
  const date = isoToLocalDate(iso);
  date.setDate(date.getDate() + days);
  return localDateToIso(date);
}

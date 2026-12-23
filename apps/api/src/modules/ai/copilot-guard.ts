import { listAdmins, listLinkedContacts, listStudents, listTeachers } from '../roster/roster-store';
import { fold, nameTokens } from './redaction';

/**
 * F24 — nothing personal may reach the copilot's AI step.
 *
 * Text after the first colon is the message itself. It is split off here and never sent; the
 * admin sees it again, unchanged, on the proposal. What is left is checked, and the whole request
 * is refused (not redacted) if it may identify someone, since "tell Anjali's parents" with the
 * name removed would read as "tell the parents".
 * ponytail: matches whole names on record. Nicknames and joined forms ("Anjalikutty") pass.
 */

export function splitCommand(message: string): { command: string; content: string } {
  // A colon between digits is a time (10:30), not the start of the message.
  const colon = message.search(/(?<!\d):|:(?!\d)/);
  if (colon < 0) return { command: message.trim(), content: '' };
  return { command: message.slice(0, colon).trim(), content: message.slice(colon + 1).trim() };
}

/** Ordinary command words that are also names or parts of demo names ("April", "Parent A"). */
const COMMAND_WORDS = new Set(
  (
    'a about absent add admin all an and announce announcement any april are as at august be bus calendar class classes ' +
    'count create date day days december declare division due event everyone families february fee fees for from grade ' +
    'guardian guardians holiday how in is january july june leave list many march mark may message more need new no ' +
    'notice notify november october of office on over overdue parent parents pending please present put remind reminder ' +
    'request requests schedule school send september show staff standard std student students teacher teachers tell than ' +
    'the this to today tomorrow unpaid week weeks what which who with'
  ).split(' '),
);

/** Malayalam command words, matched by stem. Any other non-Latin word could be a name. */
const ML_STEMS = [
  'ഇന്ന', 'നാളെ', 'മറ്റന്നാൾ', 'ഹാജ', 'തീർപ്പാ', 'അവധി', 'അപേക്ഷ', 'കുടിശ്ശിക', 'ഫീസ', 'എത്ര', 'ബസ', 'അറിയിപ്പ',
  'സ്കൂ', 'എല്ലാ', 'രക്ഷിതാ', 'അധ്യാപക', 'ക്ലാസ', 'ഓർമ', 'പരിപാടി', 'കലണ്ട', 'ചേർ', 'അയയ്ക്ക', 'കാണി', 'ദിവസ',
];

export type CommandCheck = 'ok' | 'personal' | 'unreadable';

export function checkCommandText(command: string, names: string[], admissionNos: string[]): CommandCheck {
  const text = command.normalize('NFC').replace(/[\u200c\u200d]/g, '');
  const withoutDates = text.replace(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{4}\b/g, ' ');
  if (/@|https?:|www\./i.test(text) || /\d(?:[\s().-]?\d){4,}/.test(withoutDates)) return 'personal';

  const latin = (word: string) => /^[\p{Script=Latin}\p{M}\p{N}]+$/u.test(word);
  const words = text.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  if (words.some((w) => !latin(w) && !ML_STEMS.some((stem) => w.startsWith(stem)))) return 'unreadable';

  const known = new Set(names.flatMap(nameTokens).filter((token) => !COMMAND_WORDS.has(token)));
  // Checked again with punctuation and single-letter spacing removed ("An-jali", "A n j a l i").
  const joined = fold(text)
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/(?<![\p{L}\p{N}])\p{L}(?:\s+\p{L}(?![\p{L}\p{N}]))+/gu, (run) => run.replace(/\s+/g, ''))
    .split(/\s+/);
  if ([...words.map(fold), ...joined].some((word) => known.has(word))) return 'personal';

  // Short numbers would clash with class numbers, days and dates.
  const admissions = new Set(admissionNos.map((no) => no.trim().toLowerCase()).filter((no) => no.length > 3));
  const codes = withoutDates.toLowerCase().match(/[\p{L}\p{N}]+(?:[-/.][\p{L}\p{N}]+)*/gu) ?? [];
  return codes.some((code) => admissions.has(code)) ? 'personal' : 'ok';
}

export async function checkCommand(kv: KVNamespace, command: string): Promise<CommandCheck> {
  const [students, contacts, teachers, admins] = await Promise.all([
    listStudents(kv, { includeLeft: true }),
    listLinkedContacts(kv),
    listTeachers(kv),
    listAdmins(kv),
  ]);
  return checkCommandText(
    command,
    [...students.map((s) => s.name), ...[...contacts, ...teachers, ...admins].map((p) => p.display_name)],
    students.map((s) => s.admission_no),
  );
}

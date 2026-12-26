/**
 * F32 — alerts to parents' phones. Anyone can read a lock screen, so the text never holds the
 * child's name, a route, a reason or what the school wrote.
 */
import type { Context } from 'hono';

import type { Env } from '../../env';
import { logJson } from '../../middleware/logger';
import { getSession } from '../auth/session-store';
import { listActiveEnrolments, type BusRoute } from '../bus/bus-store';
import type { TripAlert } from '../bus/trip-store';
import { runReminders } from '../calendar/reminders';
import { nextClassToRemind } from '../diary/diary-store';
import { nowIst, todayIst } from '../fees/fees-store';
import { logAlert } from '../inbox/alert-log';
import { getLinkedContact, getStudent, getTeacher, linksForStudent, listStudentsInDivision } from '../roster/roster-store';
import { findActiveAssignmentForStudentSubject, type ChatThreadRecord } from '../chat/chat-store';
import { getPushUser, type AlertKind, type PushDevice, type PushLanguage } from './device-store';
import { teacherWaitsUntil, waitsUntil } from './quiet-hours';
import { pushSender, type AlertScreen, type PushMessage } from './sender';
import { dueUserIds, holdAlert, takeWaiting } from './waiting';

const TEXTS = {
  absent: {
    kind: 'attendance',
    en: ['Attendance', 'Your child was marked absent today. Open the app for details.'],
    ml: ['ഹാജർ', 'നിങ്ങളുടെ കുട്ടി ഇന്ന് ഹാജരില്ല എന്ന് രേഖപ്പെടുത്തി. വിവരങ്ങൾക്ക് ആപ്പ് തുറക്കുക.'],
  },
  attendance_changed: {
    kind: 'attendance',
    en: ['Attendance corrected', "Your child is no longer marked absent today. Open the app for details."],
    ml: ['ഹാജർ തിരുത്തി', 'നിങ്ങളുടെ കുട്ടി ഇന്ന് ഹാജരില്ല എന്ന രേഖപ്പെടുത്തൽ മാറ്റി. വിവരങ്ങൾക്ക് ആപ്പ് തുറക്കുക.'],
  },
  late: {
    kind: 'attendance',
    en: ['Attendance', 'Your child was marked late today. Open the app for details.'],
    ml: ['ഹാജർ', 'നിങ്ങളുടെ കുട്ടി ഇന്ന് വൈകി എത്തി എന്ന് രേഖപ്പെടുത്തി. വിവരങ്ങൾക്ക് ആപ്പ് തുറക്കുക.'],
  },
  pickup_answered: {
    kind: 'attendance',
    en: ['Early pickup', 'The school has answered your early pickup request. Open the app to read it.'],
    ml: ['നേരത്തെ കൂട്ടിക്കൊണ്ടുപോകൽ', 'നിങ്ങളുടെ അപേക്ഷയ്ക്ക് സ്കൂൾ മറുപടി നൽകി. വായിക്കാൻ ആപ്പ് തുറക്കുക.'],
  },
  // Whatever the person chose: every guardian has to know that the child has left.
  pickup_collected: {
    kind: 'attendance',
    always: true,
    en: ['School office', 'Your child has been collected from school. Open the app for details.'],
    ml: ['സ്കൂൾ ഓഫീസ്', 'നിങ്ങളുടെ കുട്ടിയെ സ്കൂളിൽ നിന്ന് കൂട്ടിക്കൊണ്ടുപോയി. വിവരങ്ങൾക്ക് ആപ്പ് തുറക്കുക.'],
  },
  pickup_people: {
    kind: 'attendance',
    always: true,
    en: ['School office', 'The list of people who may collect your child has changed. Open the app to check it.'],
    ml: ['സ്കൂൾ ഓഫീസ്', 'കുട്ടിയെ കൂട്ടിക്കൊണ്ടുപോകാൻ അനുവാദമുള്ളവരുടെ പട്ടികയിൽ മാറ്റമുണ്ട്. പരിശോധിക്കാൻ ആപ്പ് തുറക്കുക.'],
  },
  // Nothing about health: the lock screen may be read by others.
  sick_room: {
    kind: 'health',
    en: ['School office', 'The school has written a note for you today. Open the app to read it.'],
    ml: ['സ്കൂൾ ഓഫീസ്', 'സ്കൂൾ ഇന്ന് നിങ്ങൾക്ക് ഒരു കുറിപ്പ് എഴുതിയിട്ടുണ്ട്. വായിക്കാൻ ആപ്പ് തുറക്കുക.'],
  },
  bus_delayed: {
    kind: 'bus',
    en: ['School bus', "Your child's bus is delayed. Open the app for details."],
    ml: ['സ്കൂൾ ബസ്', 'നിങ്ങളുടെ കുട്ടിയുടെ ബസ് വൈകും. വിവരങ്ങൾക്ക് ആപ്പ് തുറക്കുക.'],
  },
  bus_not_running: {
    kind: 'bus',
    en: ['School bus', "Your child's bus is not running. Open the app for details."],
    ml: ['സ്കൂൾ ബസ്', 'നിങ്ങളുടെ കുട്ടിയുടെ ബസ് ഓടുന്നില്ല. വിവരങ്ങൾക്ക് ആപ്പ് തുറക്കുക.'],
  },
  bus_normal: {
    kind: 'bus',
    en: ['School bus', "Your child's bus is running normally again."],
    ml: ['സ്കൂൾ ബസ്', 'നിങ്ങളുടെ കുട്ടിയുടെ ബസ് വീണ്ടും സാധാരണ പോലെ ഓടുന്നു.'],
  },
  bus_breakdown: {
    kind: 'bus',
    en: ['School bus', "Your child's bus has broken down. Open the app for details."],
    ml: ['സ്കൂൾ ബസ്', 'നിങ്ങളുടെ കുട്ടിയുടെ ബസ് കേടായി. വിവരങ്ങൾക്ക് ആപ്പ് തുറക്കുക.'],
  },
  bus_route_changed: {
    kind: 'bus',
    en: ['School bus', "Your child's bus takes a different way today. Open the app for details."],
    ml: ['സ്കൂൾ ബസ്', 'നിങ്ങളുടെ കുട്ടിയുടെ ബസ് ഇന്ന് വേറെ വഴിയാണ് പോകുന്നത്. വിവരങ്ങൾക്ക് ആപ്പ് തുറക്കുക.'],
  },
  bus_stop_skipped: {
    kind: 'bus',
    en: ['School bus', "The bus will not come to your child's stop today. Open the app for details."],
    ml: ['സ്കൂൾ ബസ്', 'ബസ് ഇന്ന് നിങ്ങളുടെ കുട്ടിയുടെ സ്റ്റോപ്പിൽ വരില്ല. വിവരങ്ങൾക്ക് ആപ്പ് തുറക്കുക.'],
  },
  bus_stop_back: {
    kind: 'bus',
    en: ['School bus', "The bus will come to your child's stop today after all."],
    ml: ['സ്കൂൾ ബസ്', 'ബസ് ഇന്ന് നിങ്ങളുടെ കുട്ടിയുടെ സ്റ്റോപ്പിൽ വരും.'],
  },
  bus_place_changed: {
    kind: 'bus',
    waits: true,
    en: ['School bus', "Your child's bus stop, or its time or place, has changed. Open the app for details."],
    ml: ['സ്കൂൾ ബസ്', 'നിങ്ങളുടെ കുട്ടിയുടെ ബസ് സ്റ്റോപ്പിലോ അതിന്റെ സമയത്തിലോ സ്ഥലത്തിലോ മാറ്റമുണ്ട്. വിവരങ്ങൾക്ക് ആപ്പ് തുറക്കുക.'],
  },
  /** F60 */
  bus_offer: {
    kind: 'bus',
    waits: true,
    en: ['School bus', 'The school offers a bus stop for your child. Open the app to see it and answer.'],
    ml: ['സ്കൂൾ ബസ്', 'നിങ്ങളുടെ കുട്ടിക്ക് സ്കൂൾ ഒരു ബസ് സ്റ്റോപ്പ് നിർദ്ദേശിക്കുന്നു. കാണാനും മറുപടി നൽകാനും ആപ്പ് തുറക്കുക.'],
  },
  bus_offer_soon: {
    kind: 'bus',
    waits: true,
    en: ['School bus', 'The last day to answer the offer of a bus stop is near. Open the app to answer.'],
    ml: ['സ്കൂൾ ബസ്', 'നിർദ്ദേശിച്ച ബസ് സ്റ്റോപ്പിന് മറുപടി നൽകാനുള്ള അവസാന ദിവസം അടുത്തു. മറുപടി നൽകാൻ ആപ്പ് തുറക്കുക.'],
  },
  bus_relief: {
    kind: 'bus',
    waits: true,
    en: ['School bus', "Another driver will drive your child's bus for a short time. Open the app to see the days."],
    ml: ['സ്കൂൾ ബസ്', 'കുറച്ചു ദിവസത്തേക്ക് നിങ്ങളുടെ കുട്ടിയുടെ ബസ് മറ്റൊരു ഡ്രൈവർ ഓടിക്കും. ദിവസങ്ങൾ അറിയാൻ ആപ്പ് തുറക്കുക.'],
  },
  bus_near_3: {
    kind: 'bus',
    en: ['School bus', "The bus is 3 stops before your child's stop."],
    ml: ['സ്കൂൾ ബസ്', 'ബസ് നിങ്ങളുടെ കുട്ടിയുടെ സ്റ്റോപ്പിന് 3 സ്റ്റോപ്പ് അകലെ എത്തി.'],
  },
  bus_near_2: {
    kind: 'bus',
    en: ['School bus', "The bus is 2 stops before your child's stop."],
    ml: ['സ്കൂൾ ബസ്', 'ബസ് നിങ്ങളുടെ കുട്ടിയുടെ സ്റ്റോപ്പിന് 2 സ്റ്റോപ്പ് അകലെ എത്തി.'],
  },
  bus_near_1: {
    kind: 'bus',
    en: ['School bus', "Your child's stop is the next one for the bus."],
    ml: ['സ്കൂൾ ബസ്', 'ബസ് അടുത്തതായി എത്തുന്നത് നിങ്ങളുടെ കുട്ടിയുടെ സ്റ്റോപ്പിലാണ്.'],
  },
  bus_on: {
    kind: 'bus',
    en: ['School bus', 'Your child is on the school bus.'],
    ml: ['സ്കൂൾ ബസ്', 'നിങ്ങളുടെ കുട്ടി സ്കൂൾ ബസിൽ കയറി.'],
  },
  bus_off: {
    kind: 'bus',
    en: ['School bus', 'Your child got off the school bus.'],
    ml: ['സ്കൂൾ ബസ്', 'നിങ്ങളുടെ കുട്ടി സ്കൂൾ ബസിൽ നിന്ന് ഇറങ്ങി.'],
  },
  bus_at_school: {
    kind: 'bus',
    en: ['School bus', 'Your child has reached school by bus.'],
    ml: ['സ്കൂൾ ബസ്', 'നിങ്ങളുടെ കുട്ടി ബസിൽ സ്കൂളിൽ എത്തി.'],
  },
  // Also with bus alerts turned off: somebody has to know where the child is.
  bus_not_boarded: {
    kind: 'bus',
    always: true,
    en: ['School bus', 'Your child did not get on the school bus. Open the app for details.'],
    ml: ['സ്കൂൾ ബസ്', 'നിങ്ങളുടെ കുട്ടി സ്കൂൾ ബസിൽ കയറിയില്ല. വിവരങ്ങൾക്ക് ആപ്പ് തുറക്കുക.'],
  },
  // Not which subject or how often: the lock screen may be read by others.
  homework_missed: {
    kind: 'homework',
    waits: true,
    en: ['Homework', 'The teacher has marked homework as not done. Open the app for details.'],
    ml: ['ഗൃഹപാഠം', 'ഒരു ഗൃഹപാഠം ചെയ്തിട്ടില്ലെന്ന് ടീച്ചർ രേഖപ്പെടുത്തി. വിവരങ്ങൾക്ക് ആപ്പ് തുറക്കുക.'],
  },
  homework_comment: {
    kind: 'homework',
    waits: true,
    en: ['Homework', 'A teacher has written about homework you handed in. Open the app to read it.'],
    ml: ['ഗൃഹപാഠം', 'നിങ്ങൾ അയച്ച ഗൃഹപാഠത്തെക്കുറിച്ച് ടീച്ചർ എഴുതിയിട്ടുണ്ട്. വായിക്കാൻ ആപ്പ് തുറക്കുക.'],
  },
  material_added: {
    kind: 'homework',
    waits: true,
    screen: 'materials',
    en: ['Study material', 'A teacher has shared new study material. Open the app to see it.'],
    ml: ['പഠന സാമഗ്രികൾ', 'ടീച്ചർ പുതിയ പഠന സാമഗ്രി പങ്കുവെച്ചു. കാണാൻ ആപ്പ് തുറക്കുക.'],
  },
  // May arrive only the next morning, so not "tomorrow".
  bring: {
    kind: 'homework',
    waits: true,
    screen: 'diary',
    en: ['Class diary', 'There is something to bring to school. Open the app to see what and when.'],
    ml: ['ക്ലാസ് ഡയറി', 'സ്കൂളിൽ കൊണ്ടുവരേണ്ട സാധനങ്ങളുണ്ട്. എന്ത്, എപ്പോൾ എന്നറിയാൻ ആപ്പ് തുറക്കുക.'],
  },
  request_updated: {
    kind: 'requests',
    waits: true,
    en: ['Data request', 'The school has updated your data request. Open the app to read it.'],
    ml: ['വിവരങ്ങളെക്കുറിച്ചുള്ള അപേക്ഷ', 'നിങ്ങളുടെ അപേക്ഷയിൽ സ്കൂളിന്റെ പുതിയ വിവരമുണ്ട്. വായിക്കാൻ ആപ്പ് തുറക്കുക.'],
  },
  certificate: {
    kind: 'requests',
    waits: true,
    screen: 'certificates',
    en: ['School office', 'The school has news about a certificate. Open the app to read it.'],
    ml: ['സ്കൂൾ ഓഫീസ്', 'ഒരു സർട്ടിഫിക്കറ്റിനെക്കുറിച്ച് സ്കൂളിന്റെ പുതിയ വിവരമുണ്ട്. വായിക്കാൻ ആപ്പ് തുറക്കുക.'],
  },
  // Not which document: the lock screen may be read by others.
  document_asked: {
    kind: 'requests',
    waits: true,
    screen: 'documents',
    en: ['School office', 'The school is waiting for a document from you. Open the app to see which one.'],
    ml: ['സ്കൂൾ ഓഫീസ്', 'സ്കൂളിന് നിങ്ങളിൽ നിന്ന് ഒരു രേഖ വേണം. ഏതാണെന്ന് അറിയാൻ ആപ്പ് തുറക്കുക.'],
  },
  document_returned: {
    kind: 'requests',
    waits: true,
    screen: 'documents',
    en: ['School office', 'Please send a document again. Open the app to see why.'],
    ml: ['സ്കൂൾ ഓഫീസ്', 'ഒരു രേഖ വീണ്ടും അയയ്ക്കുക. കാരണം അറിയാൻ ആപ്പ് തുറക്കുക.'],
  },
  // Not even that it is about a concern: the lock screen may be read by others.
  case_answered: {
    kind: 'requests',
    waits: true,
    screen: 'cases',
    en: ['School office', 'The school has written to you. Open the app to read it.'],
    ml: ['സ്കൂൾ ഓഫീസ്', 'സ്കൂൾ നിങ്ങൾക്ക് മറുപടി എഴുതിയിട്ടുണ്ട്. വായിക്കാൻ ആപ്പ് തുറക്കുക.'],
  },
  event_question: {
    kind: 'events',
    waits: true,
    en: ['School calendar', 'The school has a question about an event. Open the app to answer.'],
    ml: ['സ്കൂൾ കലണ്ടർ', 'ഒരു പരിപാടിയെക്കുറിച്ച് സ്കൂളിന് ഒരു ചോദ്യമുണ്ട്. മറുപടി നൽകാൻ ആപ്പ് തുറക്കുക.'],
  },
  event_changed: {
    kind: 'events',
    waits: true,
    en: ['School calendar', 'An event was moved or cancelled. Open the app for details.'],
    ml: ['സ്കൂൾ കലണ്ടർ', 'ഒരു പരിപാടി മാറ്റി അല്ലെങ്കിൽ റദ്ദാക്കി. വിവരങ്ങൾക്ക് ആപ്പ് തുറക്കുക.'],
  },
  // F58 — may come some days before, or only the next morning, so not "tomorrow".
  event_soon: {
    kind: 'events',
    waits: true,
    en: ['School calendar', 'A school event is coming up. Open the app to see what and when.'],
    ml: ['സ്കൂൾ കലണ്ടർ', 'സ്കൂളിൽ ഒരു പരിപാടി അടുത്തുവരുന്നു. എന്ത്, എപ്പോൾ എന്നറിയാൻ ആപ്പ് തുറക്കുക.'],
  },
  meeting_soon: {
    kind: 'events',
    waits: true,
    screen: 'meetings',
    en: ['Parent–teacher meeting', 'The meeting you booked is coming up. Open the app to see the time.'],
    ml: ['രക്ഷാകർതൃ യോഗം', 'നിങ്ങൾ ബുക്ക് ചെയ്ത കൂടിക്കാഴ്ച അടുത്തുവരുന്നു. സമയം അറിയാൻ ആപ്പ് തുറക്കുക.'],
  },
  answer_soon: {
    kind: 'events',
    waits: true,
    en: ['School calendar', 'The school is still waiting for your answer. Open the app to see the last day.'],
    ml: ['സ്കൂൾ കലണ്ടർ', 'സ്കൂൾ നിങ്ങളുടെ മറുപടിക്കായി കാത്തിരിക്കുന്നു. അവസാന ദിവസം അറിയാൻ ആപ്പ് തുറക്കുക.'],
  },
  document_soon: {
    kind: 'requests',
    waits: true,
    screen: 'documents',
    en: ['School office', 'The last day to send a document is near. Open the app to see which one.'],
    ml: ['സ്കൂൾ ഓഫീസ്', 'ഒരു രേഖ അയയ്ക്കാനുള്ള അവസാന ദിവസം അടുത്തു. ഏതാണെന്ന് അറിയാൻ ആപ്പ് തുറക്കുക.'],
  },
  chat: {
    kind: 'chat',
    waits: true,
    en: ['New message', 'You have a new message in ClassSync. Open the app to read it.'],
    ml: ['പുതിയ സന്ദേശം', 'ClassSync-ൽ നിങ്ങൾക്ക് പുതിയ സന്ദേശമുണ്ട്. വായിക്കാൻ ആപ്പ് തുറക്കുക.'],
  },
} satisfies Record<
  string,
  {
    kind: AlertKind;
    /** The page to open, when it is not named like the kind. */
    screen?: AlertScreen;
    /** F45 — held back in quiet hours. The others are about today, so they never wait. */
    waits?: true;
    /** F51 — sent whatever the person chose. */
    always?: true;
  } & Record<PushLanguage, [title: string, body: string]>
>;

/** F45 — in place of several alerts that waited. */
const SEVERAL: Record<PushLanguage, [title: string, body: string]> = {
  en: ['News from the school', 'There is more than one new thing for you. Open the app to read it.'],
  ml: ['സ്കൂളിൽ നിന്നുള്ള വിവരങ്ങൾ', 'നിങ്ങൾക്ക് ഒന്നിലധികം പുതിയ വിവരങ്ങളുണ്ട്. വായിക്കാൻ ആപ്പ് തുറക്കുക.'],
};

type Alert = keyof typeof TEXTS;

/** F48 — what an alert in the inbox is about. Null for one this version does not know. */
export const alertKind = (alert: string): AlertKind | null => (alert in TEXTS ? TEXTS[alert as Alert].kind : null);

/** "Two stops away" is of no use later, so it is not kept for the inbox. */
const isKept = (alert: Alert) => !alert.startsWith('bus_near_');

/** Children handled together. Small, so a run that hits a KV limit has already sent the earlier ones. */
const CHUNK = 20;

/** Users who may be told about this child now: never a paused, restricted or removed guardian. */
export async function guardianUserIds(kv: KVNamespace, studentId: string, onlyContactId?: string): Promise<string[]> {
  const student = await getStudent(kv, studentId);
  if (!student || student.frozen || student.status !== 'active') return [];
  const links = (await linksForStudent(kv, studentId)).filter(
    (l) =>
      l.status !== 'revoked' &&
      l.status !== 'frozen' &&
      !l.is_restricted &&
      (!onlyContactId || l.linked_contact_id === onlyContactId),
  );
  const contacts = await Promise.all(links.map((l) => getLinkedContact(kv, l.linked_contact_id)));
  return contacts.flatMap((c) => (c?.status === 'active' ? [c.user_id] : []));
}

/** The person's phones whose login is still open. */
export async function livePhones(kv: KVNamespace, userId: string): Promise<PushDevice[]> {
  const { devices } = await getPushUser(kv, userId);
  const live = await Promise.all(
    devices.map(async (d) => ((await getSession(kv, d.session_id))?.userId === userId ? d : null)),
  );
  return live.flatMap((d) => d ?? []);
}

const screenOf = (alert: Alert): AlertScreen => {
  const text = TEXTS[alert];
  return 'screen' in text ? text.screen : text.kind;
};

async function messagesFor(
  kv: KVNamespace,
  userId: string,
  studentId: string | null,
  alert: Alert,
  busStops?: number,
): Promise<PushMessage[]> {
  const text = TEXTS[alert];
  const { preferences, bus_stops } = await getPushUser(kv, userId);
  if ((!preferences[text.kind] && !('always' in text)) || (busStops && busStops !== bus_stops)) return [];
  const data = { screen: screenOf(alert), ...(studentId ? { student_id: studentId } : {}) };
  return (await livePhones(kv, userId)).map((d) => {
    const [title, body] = text[d.language];
    return { to: d.token, title, body, data };
  });
}

async function sendAlert(
  env: Env,
  alert: Alert,
  studentIds: string[],
  {
    onlyContactId,
    oncePerUser = false,
    busStops,
    told = new Set<string>(),
  }: { onlyContactId?: string; oncePerUser?: boolean; /** With oncePerUser: who was told in an earlier part. */ told?: Set<string>; /** Only parents who chose this many stops ahead. */ busStops?: number } = {},
): Promise<void> {
  const sender = pushSender(env);
  if (!sender && !isKept(alert)) return;
  const until = 'waits' in TEXTS[alert] ? await waitsUntil(env.KV) : null;
  let sent = 0;
  for (let i = 0; i < studentIds.length; i += CHUNK) {
    const chunk = studentIds.slice(i, i + CHUNK);
    const guardians = await Promise.all(
      chunk.map(async (studentId) => ({
        studentId,
        userIds: await guardianUserIds(env.KV, studentId, onlyContactId),
      })),
    );
    // Also when phone alerts are off or unavailable: the inbox shows what happened.
    if (isKept(alert)) {
      const reached = guardians.filter((g) => g.userIds.length > 0);
      await Promise.all(reached.map((g) => logAlert(env.KV, g.studentId, alert, onlyContactId)));
    }
    if (!sender) continue;
    const targets = guardians.flatMap(({ studentId, userIds }) => userIds.map((userId) => ({ userId, studentId })));
    const due = targets.filter(({ userId }) => {
      if (!oncePerUser) return true;
      if (told.has(userId)) return false;
      told.add(userId);
      return true;
    });
    if (until) {
      await Promise.all(due.map((d) => holdAlert(env.KV, d.userId, { alert, student_id: d.studentId }, until)));
      continue;
    }
    const messages = (await Promise.all(due.map((d) => messagesFor(env.KV, d.userId, d.studentId, alert, busStops)))).flat();
    if (messages.length > 0) await sender.send(messages);
    sent += messages.length;
  }
  logJson('INFO', 'push alert', { alert, sender: sender?.name ?? 'none', children: studentIds.length, sent, waits_until: until });
}

const ALERT_TTL_S = 60 * 60 * 24 * 2;

/** Today only, and once per absence or late arrival: saving the register again does not repeat the alert. */
export async function notifyAttendance(
  env: Env,
  date: string,
  marks: { student_id: string; status: string; late_at: string | null }[],
): Promise<void> {
  if (date !== todayIst()) return;
  const key = (studentId: string) => `push:absent:${studentId}:${date}`;
  const told = await Promise.all(marks.map((m) => env.KV.get(key(m.student_id))));
  const absent = marks.filter((m, i) => m.status === 'absent' && !told[i]).map((m) => m.student_id);
  const lateKey = (studentId: string) => `push:late:${studentId}:${date}`;
  const lateTold = await Promise.all(marks.map((m) => (m.late_at ? env.KV.get(lateKey(m.student_id)) : null)));
  const late = marks.filter((m, i) => m.late_at && !lateTold[i]).map((m) => m.student_id);
  // "Marked late" already says that an absent child has come.
  const changed = marks
    .filter((m, i) => m.status !== 'absent' && told[i] && !late.includes(m.student_id))
    .map((m) => m.student_id);
  if (absent.length > 0) {
    await sendAlert(env, 'absent', absent);
    await Promise.all(absent.map((id) => env.KV.put(key(id), '1', { expirationTtl: ALERT_TTL_S })));
  }
  if (late.length > 0) {
    await sendAlert(env, 'late', late);
    await Promise.all(
      late.flatMap((id) => [env.KV.put(lateKey(id), '1', { expirationTtl: ALERT_TTL_S }), env.KV.delete(key(id))]),
    );
  }
  if (changed.length > 0) {
    await sendAlert(env, 'attendance_changed', changed);
    await Promise.all(changed.map((id) => env.KV.delete(key(id))));
  }
}

/** Only the guardian who asked to collect the child (F36). */
export async function notifyPickup(env: Env, pickup: { student_id: string; contact_id: string }): Promise<void> {
  await sendAlert(env, 'pickup_answered', [pickup.student_id], { onlyContactId: pickup.contact_id });
}

/** F53 — every guardian of the child. */
export const notifyCollected = (env: Env, studentId: string) => sendAlert(env, 'pickup_collected', [studentId]);

/** F53 — a person was added to or taken off the list of who may collect the child. */
export async function notifyPickupPeople(env: Env, studentId: string, contactIds: string[]): Promise<void> {
  for (const onlyContactId of contactIds) await sendAlert(env, 'pickup_people', [studentId], { onlyContactId });
}

/** Only for a visit today (F39); one written down later can be read in the app. */
export async function notifySickRoom(env: Env, studentId: string, date: string): Promise<void> {
  if (date === todayIst()) await sendAlert(env, 'sick_room', [studentId]);
}

/** When the status changes, or the office writes a new note about a bus that is still not normal. */
export async function notifyBusStatus(env: Env, before: BusRoute, after: BusRoute): Promise<void> {
  const status = after.service_status;
  const newNote = status !== 'normal' && after.status_note !== before.status_note;
  if (status === before.service_status && !newNote) return;
  const riders = (await listActiveEnrolments(env.KV)).filter((e) => e.route_id === after.id);
  await sendAlert(
    env,
    `bus_${status}`,
    riders.map((r) => r.student_id),
    { oncePerUser: true },
  );
}

const RIDE_ALERTS: Alert[] = ['bus_on', 'bus_off', 'bus_at_school', 'bus_not_boarded'];

/** F44 — while the bus is on the road. */
export async function notifyTrip(env: Env, alerts: TripAlert[]): Promise<void> {
  for (const a of alerts) {
    if (a.alert === 'near') {
      await sendAlert(env, `bus_near_${a.away as 1 | 2 | 3}`, a.students, { oncePerUser: true, busStops: a.choice });
    } else {
      // Two children of one family can be told apart only by an alert for each (F51).
      await sendAlert(env, a.alert, a.students, { oncePerUser: !RIDE_ALERTS.includes(a.alert) });
    }
  }
}

/** F44 — the office moved a child to another stop, or a stop to another time or place. */
export const notifyBusPlace = (env: Env, studentIds: string[]) =>
  sendAlert(env, 'bus_place_changed', studentIds, { oncePerUser: true });

/** F60 — a stop, its times and fee wait for the family's answer. */
export const notifyBusOffer = (env: Env, studentId: string) => sendAlert(env, 'bus_offer', [studentId]);

/** F60 — a relief driver; who and when is in the app. */
export const notifyBusRelief = (env: Env, studentIds: string[]) =>
  sendAlert(env, 'bus_relief', studentIds, { oncePerUser: true });

/** F52 — once for each homework; taking the mark back is only shown in the app. */
export const notifyHomeworkMissed = (env: Env, studentIds: string[]) =>
  sendAlert(env, 'homework_missed', studentIds);

/** F59 */
export const notifyHomeworkComment = (env: Env, studentId: string) => sendAlert(env, 'homework_comment', [studentId]);

/** F59 — once a day for each class and subject, however many papers the teacher adds. */
export async function notifyMaterial(env: Env, place: { division_id: string; subject_id: string }): Promise<void> {
  const key = `push:material:${place.division_id}:${place.subject_id}:${todayIst()}`;
  if (await env.KV.get(key)) return;
  await env.KV.put(key, '1', { expirationTtl: ALERT_TTL_S });
  const students = await listStudentsInDivision(env.KV, place.division_id);
  await sendAlert(env, 'material_added', students.map((s) => s.id), { oncePerUser: true });
}

/** F55 — in the evening, one class in a run. False when no class is left. */
export async function remindToBring(env: Env): Promise<boolean> {
  const studentIds = await nextClassToRemind(env.KV);
  if (!studentIds) return false;
  await sendAlert(env, 'bring', studentIds);
  return true;
}

/** F58 — reminders of events, meetings and last days, some children in a run. False when there was nothing to do. */
export const remindFamilies = (env: Env): Promise<boolean> =>
  runReminders(env.KV, (reminder, studentIds, told) => sendAlert(env, reminder, studentIds, { oncePerUser: true, told }));

/** Only the guardian who sent the request. */
export async function notifyDataRequest(
  env: Env,
  request: { student_id: string; linked_contact_id: string },
): Promise<void> {
  await sendAlert(env, 'request_updated', [request.student_id], { onlyContactId: request.linked_contact_id });
}

/**
 * Only the guardian who asked (F42). A family whose child has left gets no alerts and reads the
 * answer in the app.
 */
export async function notifyCertificate(
  env: Env,
  row: { student_id: string; contact_id: string | null },
): Promise<void> {
  if (row.contact_id) await sendAlert(env, 'certificate', [row.student_id], { onlyContactId: row.contact_id });
}

/** F46 — only the guardian who wrote. Teachers read the answer in the app. */
export async function notifyCase(env: Env, row: { student_id: string; contact_id: string | null }): Promise<void> {
  if (row.contact_id) await sendAlert(env, 'case_answered', [row.student_id], { onlyContactId: row.contact_id });
}

/** F57. A parent of several children is told once. */
export const notifyDocument = (env: Env, alert: 'document_asked' | 'document_returned', studentIds: string[]) =>
  sendAlert(env, alert, studentIds, { oncePerUser: true });

/** F43. A family with several children gets one alert. */
export const notifyEvent = (env: Env, alert: 'event_question' | 'event_changed', studentIds: string[]) =>
  sendAlert(env, alert, studentIds, { oncePerUser: true });

/** F45 — a new chat message: to the family, or to the teacher who has the class now. */
export async function notifyChat(env: Env, thread: ChatThreadRecord, from: 'SubjectTeacher' | 'LinkedContact'): Promise<void> {
  if (from === 'SubjectTeacher') return sendAlert(env, 'chat', [thread.student_id]);
  const sender = pushSender(env);
  const userId = sender && (await chatTeacherUserId(env.KV, thread));
  if (!userId) return;
  const until = await teacherWaitsUntil(env.KV, userId);
  if (until) return holdAlert(env.KV, userId, { alert: 'chat', student_id: null }, until);
  const messages = await messagesFor(env.KV, userId, null, 'chat');
  if (messages.length > 0) await sender.send(messages);
}

export async function chatTeacherUserId(kv: KVNamespace, thread: ChatThreadRecord): Promise<string | null> {
  const student = await getStudent(kv, thread.student_id);
  const assignment = student && (await findActiveAssignmentForStudentSubject(kv, student, thread.subject_id));
  const teacher = assignment && (await getTeacher(kv, assignment.teacher_id));
  return teacher?.status === 'active' ? teacher.user_id : null;
}

/** People and alerts served in one run, to stay below the KV limit. */
const WAITING_PER_RUN = 50;
const ALERTS_PER_RUN = 80;

/** F45 — sends what waited in quiet hours, as one alert for each person. */
export async function sendWaitingAlerts(env: Env): Promise<void> {
  const sender = pushSender(env);
  if (!sender) return;
  const kv = env.KV;
  let checked = 0;
  for (const userId of await dueUserIds(kv, nowIst(), WAITING_PER_RUN)) {
    if (checked >= ALERTS_PER_RUN) return;
    const messages: PushMessage[] = [];
    let alerts = 0;
    for (const { alert, student_id } of await takeWaiting(kv, userId)) {
      checked += 1;
      if (!(alert in TEXTS)) continue;
      // The family's access or the choice of alerts may have changed since.
      if (student_id && !(await guardianUserIds(kv, student_id)).includes(userId)) continue;
      const found = await messagesFor(kv, userId, student_id, alert as Alert);
      if (found.length > 0) alerts += 1;
      messages.push(...found);
    }
    if (alerts === 1) await sender.send(messages);
    if (alerts > 1) {
      const phones = await livePhones(kv, userId);
      await sender.send(
        phones.map((d) => ({ to: d.token, title: SEVERAL[d.language][0], body: SEVERAL[d.language][1], data: { screen: 'home' } })),
      );
    }
  }
}

/** Sends after the reply has gone out. A failed alert never fails the office's or teacher's action. */
export async function afterResponse(c: Context, work: Promise<void>): Promise<void> {
  const safe = work.catch((err) =>
    logJson('ERROR', 'push alert failed', { error: err instanceof Error ? err.message : String(err) }),
  );
  let ctx: { waitUntil(p: Promise<unknown>): void } | null = null;
  try {
    ctx = c.executionCtx;
  } catch {
    // Tests call the app without a Worker context.
  }
  if (ctx) ctx.waitUntil(safe);
  else await safe;
}

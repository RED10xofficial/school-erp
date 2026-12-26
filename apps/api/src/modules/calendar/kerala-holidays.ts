/**
 * F58 — Kerala's public holidays, for the office to pick from. The dates of the 2027 list are those
 * reported for G.O.(P) No. 22/2026/GAD of 1 October 2026. The state publishes a new order each
 * autumn: add its dates to DATES. Until then the office fills in the dates that change every year.
 */
import { withKeyLock } from '../../lib/key-lock';
import { todayIst } from '../fees/fees-store';
import { addHolidays, listAdminCalendarEvents, occursOn, parseIsoDate, type CalendarEvent } from './calendar-store';

type Holiday = {
  key: string;
  en: string;
  ml: string;
  /** MM-DD, when it is the same every year. */
  fixed?: string;
  /** Depends on the sighting of the moon, so the date of the order can still move. */
  moon?: true;
};

const HOLIDAYS: Holiday[] = [
  { key: 'mannam', en: 'Mannam Jayanthi', ml: 'മന്നം ജയന്തി', fixed: '01-02' },
  { key: 'republic', en: 'Republic Day', ml: 'റിപ്പബ്ലിക് ദിനം', fixed: '01-26' },
  { key: 'sivarathri', en: 'Maha Sivarathri', ml: 'മഹാശിവരാത്രി' },
  { key: 'id_ul_fitr', en: 'Id-ul-Fitr (Ramzan)', ml: 'ഈദുൽ ഫിത്ർ (റംസാൻ)', moon: true },
  { key: 'maundy_thursday', en: 'Maundy Thursday', ml: 'പെസഹാ വ്യാഴം' },
  { key: 'good_friday', en: 'Good Friday', ml: 'ദുഃഖവെള്ളി' },
  { key: 'easter', en: 'Easter', ml: 'ഈസ്റ്റർ' },
  { key: 'ambedkar', en: 'Dr. B.R. Ambedkar Jayanthi', ml: 'ഡോ. ബി.ആർ. അംബേദ്കർ ജയന്തി', fixed: '04-14' },
  { key: 'vishu', en: 'Vishu', ml: 'വിഷു' },
  { key: 'may_day', en: 'May Day', ml: 'മേയ് ദിനം', fixed: '05-01' },
  { key: 'bakrid', en: 'Id-ul-Ad\'ha (Bakrid)', ml: 'ഈദുൽ അദ്ഹ (ബക്രീദ്)', moon: true },
  { key: 'muharram', en: 'Muharram', ml: 'മുഹറം', moon: true },
  { key: 'karkadaka_vavu', en: 'Karkadaka Vavu', ml: 'കർക്കടക വാവ്' },
  { key: 'milad', en: 'Milad-i-Sherif', ml: 'നബിദിനം', moon: true },
  { key: 'independence', en: 'Independence Day', ml: 'സ്വാതന്ത്ര്യദിനം', fixed: '08-15' },
  { key: 'sreekrishna', en: 'Sreekrishna Jayanthi', ml: 'ശ്രീകൃഷ്ണ ജയന്തി' },
  { key: 'ayyankali', en: 'Ayyankali Jayanthi', ml: 'അയ്യങ്കാളി ജയന്തി' },
  { key: 'onam_1', en: 'First Onam', ml: 'ഒന്നാം ഓണം' },
  { key: 'onam_2', en: 'Thiruvonam', ml: 'തിരുവോണം' },
  { key: 'onam_3', en: 'Third Onam', ml: 'മൂന്നാം ഓണം' },
  { key: 'onam_4', en: 'Fourth Onam', ml: 'നാലാം ഓണം' },
  { key: 'guru_jayanthi', en: 'Sree Narayana Guru Jayanthi', ml: 'ശ്രീനാരായണ ഗുരു ജയന്തി' },
  { key: 'guru_samadhi', en: 'Sree Narayana Guru Samadhi', ml: 'ശ്രീനാരായണ ഗുരു സമാധി' },
  { key: 'gandhi', en: 'Gandhi Jayanthi', ml: 'ഗാന്ധി ജയന്തി', fixed: '10-02' },
  { key: 'mahanavami', en: 'Mahanavami', ml: 'മഹാനവമി' },
  { key: 'vijayadasami', en: 'Vijayadasami', ml: 'വിജയദശമി' },
  { key: 'deepavali', en: 'Deepavali', ml: 'ദീപാവലി' },
  { key: 'christmas', en: 'Christmas', ml: 'ക്രിസ്മസ്', fixed: '12-25' },
];
export const HOLIDAY_KEYS = HOLIDAYS.map((h) => h.key);

const FIRST_YEAR = 2027;
/** Year -> holiday -> MM-DD. */
const DATES: Record<number, Record<string, string>> = {
  2027: {
    sivarathri: '03-06',
    id_ul_fitr: '03-10',
    maundy_thursday: '03-25',
    good_friday: '03-26',
    easter: '03-28',
    vishu: '04-15',
    bakrid: '05-17',
    muharram: '06-15',
    karkadaka_vavu: '08-02',
    milad: '08-14',
    sreekrishna: '08-24',
    ayyankali: '08-28',
    onam_1: '09-11',
    onam_2: '09-12',
    onam_3: '09-13',
    onam_4: '09-14',
    guru_jayanthi: '09-15',
    guru_samadhi: '09-22',
    mahanavami: '10-09',
    vijayadasami: '10-10',
    deepavali: '10-28',
  },
};

const presetOf = (year: number, key: string) => `${year}:${key}`;
const offeredYears = (today: string) => {
  const now = Number(today.slice(0, 4));
  return [now, now + 1].filter((y) => y >= FIRST_YEAR);
};

/** Added from this list before, also when its date was changed since; or a holiday on that day anyway. */
function isOnCalendar(events: CalendarEvent[], preset: string, date: string | null): boolean {
  return events.some(
    (e) =>
      e.kind === 'holiday' && !e.cancelled && (e.preset === preset || (!!date && e.scope === 'school' && occursOn(e, date))),
  );
}

/** This year's and next year's holidays that are still to come. */
export async function holidayList(kv: KVNamespace) {
  const today = todayIst();
  const events = await listAdminCalendarEvents(kv);
  return offeredYears(today).map((year) => ({
    year,
    /** False while the state's order for the year is not in the app. */
    complete: year in DATES,
    holidays: HOLIDAYS.flatMap(({ key, en, ml, fixed, moon }) => {
      const day = fixed ?? DATES[year]?.[key];
      const date = day ? `${year}-${day}` : null;
      if (date && date < today) return [];
      return [{ key, en, ml, date, moon: !!moon, on_calendar: isOnCalendar(events, presetOf(year, key), date) }];
    }),
  }));
}

/** Adds the chosen holidays with the dates the office confirmed. One that is there already is left out. */
export async function addKeralaHolidays(
  kv: KVNamespace,
  userId: string,
  year: number,
  chosen: { key: string; date: string }[],
): Promise<{ ok: true; events: CalendarEvent[] } | { ok: false; code: 'VALIDATION_ERROR' | 'BAD_DATES' }> {
  const today = todayIst();
  if (!offeredYears(today).includes(year) || new Set(chosen.map((c) => c.key)).size < chosen.length) {
    return { ok: false, code: 'VALIDATION_ERROR' };
  }
  if (chosen.some(({ date }) => !parseIsoDate(date) || date < today || date.slice(0, 4) !== String(year))) {
    return { ok: false, code: 'BAD_DATES' };
  }
  return withKeyLock('calendar:holidays', async () => {
    const existing = await listAdminCalendarEvents(kv);
    const rows = chosen.flatMap(({ key, date }) => {
      const holiday = HOLIDAYS.find((h) => h.key === key);
      const preset = presetOf(year, key);
      if (!holiday || isOnCalendar(existing, preset, date)) return [];
      // Families read one calendar in two languages, and an event has one title.
      return [{ title: `${holiday.en} / ${holiday.ml}`, date, preset }];
    });
    return { ok: true, events: await addHolidays(kv, userId, rows) };
  });
}

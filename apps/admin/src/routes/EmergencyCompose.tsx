import { FormEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { DatePickerField } from '../components/DatePickerField';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { Modal } from '../components/Modal';
import { PageSurface } from '../components/PageLayout';
import { schoolToday } from '../lib/announcements-display';
import type { BusRoute } from '../lib/bus-api';
import {
  EMERGENCY_KINDS,
  emergencyApi,
  type Emergency,
  type EmergencyAudience,
  type EmergencyInput,
  type EmergencyKind,
  type EmergencyText,
} from '../lib/emergency-api';
import type { ClassWithDivisions } from '../lib/roster-api';
import { toggleClassId } from '../lib/services-display';
import { EmergencyTextFields } from './EmergencyTextFields';

const LOCALE = { en: 'en-IN', ml: 'ml-IN' };

type Reach = { children: number; teachers: number } | 'loading' | 'failed';

type EmergencyComposeProps = {
  classes: ClassWithDivisions[];
  routes: BusRoute[];
  onSent: (message: Emergency, holidayMissing: boolean) => void;
};

/** F45 — writes an urgent message, shows whom it reaches, and sends it after a second look. */
export function EmergencyCompose({ classes, routes, onSent }: EmergencyComposeProps) {
  const { t, i18n } = useTranslation();
  const [kind, setKind] = useState<EmergencyKind | null>(null);
  const [audienceType, setAudienceType] = useState<EmergencyAudience['type']>('school');
  const [classIds, setClassIds] = useState<string[]>([]);
  const [routeId, setRouteId] = useState('');
  /** Null while the ready-made text is used as it is. */
  const [ownText, setOwnText] = useState<EmergencyText | null>(null);
  const [from, setFrom] = useState(schoolToday);
  const [to, setTo] = useState(schoolToday);
  const [inCalendar, setInCalendar] = useState(true);
  const [reach, setReach] = useState<Reach | null>(null);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  /** The same message keeps its number, so trying again after a lost reply never sends it twice. */
  const attempt = useRef({ body: '', id: '' });

  function readyText(language: 'en' | 'ml'): string {
    if (!kind || kind === 'other') return '';
    const day = (date: string) =>
      new Date(`${date}T00:00:00Z`).toLocaleDateString(LOCALE[language], {
        timeZone: 'UTC',
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      });
    const key = kind === 'holiday' && from !== to ? 'holidays' : kind;
    return i18n.getFixedT(language)(`admin.emergency.template.${key}`, { from: day(from), to: day(to) });
  }

  const text = ownText ?? { en: readyText('en'), ml: readyText('ml') };
  const audience: EmergencyAudience =
    audienceType === 'classes'
      ? { type: 'classes', class_ids: classIds }
      : audienceType === 'bus_route'
        ? { type: 'bus_route', route_id: routeId }
        : { type: 'school' };
  const datesOk = kind !== 'holiday' || (from !== '' && from <= to);
  const audienceOk = audienceType === 'classes' ? classIds.length > 0 : audienceType !== 'bus_route' || routeId !== '';
  const ready = kind !== null && datesOk && audienceOk && (text.en.trim() !== '' || text.ml.trim() !== '');
  const addsHoliday = kind === 'holiday' && audienceType === 'school' && inCalendar;

  function choose(next: EmergencyKind) {
    setKind(next);
    if (next === 'bus' && audienceType === 'school' && routes.length > 0) setAudienceType('bus_route');
    if (next !== 'bus' && audienceType === 'bus_route') setAudienceType('school');
  }

  async function check(event: FormEvent) {
    event.preventDefault();
    setFailed(false);
    setReach('loading');
    const res = await emergencyApi.preview(audience);
    setReach(res.ok ? res.body : 'failed');
  }

  async function send() {
    if (!kind) return;
    const input: EmergencyInput = {
      kind,
      audience,
      text,
      ...(addsHoliday
        ? { holiday: { title: t('admin.emergency.holiday.event'), start_date: from, end_date: to } }
        : {}),
    };
    const body = JSON.stringify(input);
    if (attempt.current.body !== body) attempt.current = { body, id: crypto.randomUUID() };
    setSending(true);
    setFailed(false);
    const res = await emergencyApi.create({ ...input, request_id: attempt.current.id });
    setSending(false);
    if (!res.ok) {
      setFailed(true);
      return;
    }
    attempt.current = { body: '', id: '' };
    setReach(null);
    setKind(null);
    setOwnText(null);
    setAudienceType('school');
    setClassIds([]);
    setRouteId('');
    onSent(res.body, addsHoliday && !res.body.holiday_added);
  }

  return (
    <PageSurface className="p-6">
      <form className="flex flex-col gap-5" onSubmit={(event) => void check(event)}>
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-medium text-text">{t('admin.emergency.compose.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('admin.emergency.compose.hint')}</p>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium text-text">{t('admin.emergency.kind.label')}</legend>
          <div className="flex flex-wrap gap-2">
            {EMERGENCY_KINDS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={kind === value}
                onClick={() => choose(value)}
                className={
                  kind === value
                    ? 'rounded-md border border-primary bg-primary-muted px-4 py-2 text-sm font-medium text-primary'
                    : 'rounded-md border border-border px-4 py-2 text-sm text-text hover:bg-surface-sunken'
                }
              >
                {t(`admin.emergency.kind.${value}`)}
              </button>
            ))}
          </div>
        </fieldset>

        {kind ? (
          <>
            {kind === 'holiday' ? (
              <div className="flex flex-col gap-3">
                <div className="grid gap-4 md:grid-cols-2">
                  <DatePickerField
                    label={t('admin.emergency.holiday.from')}
                    value={from}
                    onChange={(value) => {
                      setFrom(value);
                      if (value > to) setTo(value);
                    }}
                  />
                  <DatePickerField
                    label={t('admin.emergency.holiday.to')}
                    value={to}
                    onChange={setTo}
                    error={datesOk ? null : t('admin.emergency.holiday.order')}
                  />
                </div>
                {audienceType === 'school' ? (
                  <label className="flex items-center gap-2 text-sm text-text">
                    <input
                      type="checkbox"
                      className="size-4 rounded border-border"
                      checked={inCalendar}
                      onChange={(event) => setInCalendar(event.target.checked)}
                    />
                    {t('admin.emergency.holiday.calendar')}
                  </label>
                ) : null}
              </div>
            ) : null}

            <div className="grid gap-4 md:grid-cols-2">
              <FieldSelect
                label={t('admin.emergency.audience.label')}
                value={audienceType}
                onChange={(value) => setAudienceType(value as EmergencyAudience['type'])}
                options={[
                  { value: 'school', label: t('admin.emergency.audience.school') },
                  { value: 'classes', label: t('admin.emergency.audience.classes') },
                  {
                    value: 'bus_route',
                    label: t('admin.emergency.audience.bus_route'),
                    disabled: routes.length === 0,
                  },
                ]}
              />
              {audienceType === 'bus_route' ? (
                <FieldSelect
                  label={t('admin.emergency.audience.route')}
                  value={routeId}
                  onChange={setRouteId}
                  options={routes.map((route) => ({ value: route.id, label: route.name }))}
                />
              ) : null}
            </div>
            {audienceType === 'classes' ? (
              <fieldset className="flex flex-wrap gap-x-6 gap-y-3 rounded-md border border-border px-4 py-3">
                <legend className="px-1 text-sm text-muted-foreground">{t('admin.emergency.audience.pick')}</legend>
                {classes.map((klass) => (
                  <label key={klass.id} className="flex items-center gap-2 text-sm text-text">
                    <input
                      type="checkbox"
                      className="size-4 rounded border-border"
                      checked={classIds.includes(klass.id)}
                      onChange={() => setClassIds(toggleClassId(classIds, klass.id))}
                    />
                    {klass.name}
                  </label>
                ))}
              </fieldset>
            ) : null}

            <EmergencyTextFields text={text} onChange={setOwnText} />
            {ownText && kind !== 'other' ? (
              <div>
                <Button type="button" variant="secondary" onClick={() => setOwnText(null)}>
                  {t('admin.emergency.text.reset')}
                </Button>
              </div>
            ) : null}
            <div>
              <Button type="submit" disabled={!ready}>
                {t('admin.emergency.check')}
              </Button>
            </div>
          </>
        ) : null}
      </form>

      {reach ? (
        <Modal title={t('admin.emergency.confirm.title')} onClose={() => (sending ? undefined : setReach(null))}>
          <div className="flex flex-col gap-4 text-sm text-text">
            <p role="status" className="font-medium">
              {reach === 'loading'
                ? t('admin.emergency.confirm.counting')
                : reach === 'failed'
                  ? t('admin.emergency.confirm.noCount')
                  : t('admin.emergency.confirm.reach', reach)}
            </p>
            {(['en', 'ml'] as const)
              .filter((language) => text[language].trim())
              .map((language) => (
                <p key={language} lang={language} className="whitespace-pre-wrap rounded-md bg-surface-sunken p-3">
                  {text[language]}
                </p>
              ))}
            <p className="text-muted-foreground">{t('admin.emergency.confirm.note')}</p>
            {failed ? <ErrorState message={t('admin.emergency.error.send')} /> : null}
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" disabled={sending} onClick={() => setReach(null)}>
                {t('admin.emergency.confirm.back')}
              </Button>
              <Button type="button" variant="destructive" disabled={sending} onClick={() => void send()}>
                {t(failed ? 'admin.emergency.confirm.again' : 'admin.emergency.confirm.send')}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </PageSurface>
  );
}

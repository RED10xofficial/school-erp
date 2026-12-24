import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { DatePickerField } from '../components/DatePickerField';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { meetingDate, meetingsApi, slotCount, type MeetingRow } from '../lib/meetings-api';

export type DivisionOption = { value: string; label: string };

const LENGTHS = ['5', '10', '15', '20', '30'];
const KNOWN_ERRORS = ['BAD_CLASS', 'BAD_DATE', 'BAD_TIMES', 'OVERLAP', 'HAS_BOOKINGS', 'CLOSED'];

/** F35 — set up a meeting, or change it. Once families have booked, its date and times are fixed. */
export function MeetingFormPanel({
  meeting,
  divisions,
  onClose,
  onSaved,
}: {
  meeting?: MeetingRow;
  divisions: DivisionOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [title, setTitle] = useState(meeting?.title ?? '');
  const [date, setDate] = useState(meeting?.date ?? '');
  const [start, setStart] = useState(meeting?.start ?? '10:00');
  const [end, setEnd] = useState(meeting?.end ?? '13:00');
  const [length, setLength] = useState(String(meeting?.slot_minutes ?? 10));
  const [chosen, setChosen] = useState<string[]>(meeting?.division_ids ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const locked = (meeting?.booked ?? 0) > 0;
  const fixedClasses = locked ? (meeting?.division_ids ?? []) : [];
  const allChosen = divisions.length > 0 && divisions.every((d) => chosen.includes(d.value));
  const slots = slotCount(start, end, Number(length));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return setError('title');
    if (!date) return setError('date');
    if (slots === 0) return setError('BAD_TIMES');
    if (chosen.length === 0) return setError('classes');
    setSaving(true);
    setError(null);
    const input = { title: title.trim(), date, start, end, slot_minutes: Number(length), division_ids: chosen };
    const res = await meetingsApi.save(input, meeting?.id);
    setSaving(false);
    if (res.ok) return onSaved();
    const code = res.body.error?.code ?? '';
    setError(KNOWN_ERRORS.includes(code) ? code : 'save');
  }

  return (
    <SidePanel
      title={t(meeting ? 'admin.meetings.edit' : 'admin.meetings.add')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3">
          {/* Beside Save: the class list can be long, and an error below it would be out of sight. */}
          {error ? <ErrorState message={t(`admin.meetings.error.${error}`)} /> : null}
          <SidePanelFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('roster.cancel')}
            </Button>
            <Button type="submit" form="meeting-form" disabled={saving}>
              {t('roster.save')}
            </Button>
          </SidePanelFooter>
        </div>
      }
    >
      <form
        id="meeting-form"
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => void handleSubmit(e)}
        onChange={() => setError(null)}
      >
        <Input
          label={t('admin.meetings.field.title')}
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
        {locked ? (
          <div className="flex flex-col gap-1 text-sm">
            <p className="font-medium text-text">
              {meetingDate(date, i18n.language)}, {start}–{end}
            </p>
            <p className="text-muted-foreground">{t('admin.meetings.locked')}</p>
          </div>
        ) : (
          <>
            <DatePickerField label={t('admin.meetings.field.date')} value={date} onChange={(next) => (setDate(next), setError(null))} />
            <div className="flex gap-3">
              <Input
                label={t('admin.meetings.field.start')}
                type="time"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                required
              />
              <Input
                label={t('admin.meetings.field.end')}
                type="time"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                required
              />
            </div>
            <FieldSelect
              label={t('admin.meetings.field.length')}
              value={length}
              onChange={setLength}
              options={LENGTHS.map((value) => ({ value, label: t('admin.meetings.minutes', { minutes: value }) }))}
            />
            <p className="text-sm text-muted-foreground">{t('admin.meetings.slots', { slots })}</p>
          </>
        )}
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-2 text-sm font-medium text-text">{t('admin.meetings.field.classes')}</legend>
          <label className="flex min-h-9 items-center gap-3 text-sm font-medium text-text">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={allChosen}
              onChange={(e) => setChosen(e.target.checked ? divisions.map((d) => d.value) : fixedClasses)}
            />
            {t('admin.meetings.allClasses')}
          </label>
          {divisions.map(({ value, label }) => (
            <label key={value} className="flex min-h-9 items-center gap-3 text-sm text-text">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={chosen.includes(value)}
                disabled={fixedClasses.includes(value)}
                onChange={(e) =>
                  setChosen((prev) => (e.target.checked ? [...prev, value] : prev.filter((d) => d !== value)))
                }
              />
              {label}
            </label>
          ))}
        </fieldset>
        {meeting ? null : <p className="text-sm text-muted-foreground">{t('admin.meetings.tellParents')}</p>}
      </form>
    </SidePanel>
  );
}

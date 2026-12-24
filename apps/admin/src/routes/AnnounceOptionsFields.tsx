import { useTranslation } from 'react-i18next';
import { DatePickerField } from '../components/DatePickerField';
import { Input } from '../components/Input';
import type { AnnounceOptions } from '../lib/announcements-api';
import { schoolDateTime, schoolToday } from '../lib/announcements-display';

export type OptionsDraft = { later: boolean; date: string; time: string; needsAck: boolean; pin: boolean; pinUntil: string };

export const EMPTY_OPTIONS: OptionsDraft = { later: false, date: '', time: '08:00', needsAck: false, pin: false, pinUntil: '' };

/** The API body, or the text key of what is wrong. */
export function readOptions(draft: OptionsDraft): { ok: true; options: AnnounceOptions } | { ok: false; error: string } {
  const at = `${draft.date}T${draft.time}`;
  if (draft.later && (!draft.date || !draft.time || at <= schoolDateTime())) return { ok: false, error: 'admin.announce.error.publishAt' };
  const firstDay = draft.later ? draft.date : schoolToday();
  if (draft.pin && (!draft.pinUntil || draft.pinUntil < firstDay)) return { ok: false, error: 'admin.announce.error.pinnedUntil' };
  return {
    ok: true,
    options: {
      publish_at: draft.later ? at : null,
      needs_ack: draft.needsAck,
      pinned_until: draft.pin ? draft.pinUntil : null,
    },
  };
}

type AnnounceOptionsFieldsProps = {
  value: OptionsDraft;
  onChange: (next: OptionsDraft) => void;
  /** Fee reminders always go now, to whoever owes money now. */
  canSchedule?: boolean;
  /** The group list is fixed when the notice is saved. */
  fixedGroup?: boolean;
};

/** F38 — ask for confirmation, keep on top, send later. */
export function AnnounceOptionsFields({ value, onChange, canSchedule = true, fixedGroup = false }: AnnounceOptionsFieldsProps) {
  const { t } = useTranslation();
  const set = (patch: Partial<OptionsDraft>) => onChange({ ...value, ...patch });
  const check = (key: 'needsAck' | 'pin' | 'later', label: string) => (
    <label className="flex min-h-9 items-center gap-3 text-sm text-text">
      <input
        type="checkbox"
        className="size-4 accent-primary"
        checked={value[key]}
        onChange={(e) => set({ [key]: e.target.checked })}
      />
      {label}
    </label>
  );

  return (
    <fieldset className="flex flex-col gap-2 border-t border-border pt-4">
      <legend className="sr-only">{t('admin.announce.options.label')}</legend>
      {check('needsAck', t('admin.announce.options.needsAck'))}
      {check('pin', t('admin.announce.options.pin'))}
      {value.pin ? (
        <DatePickerField
          className="pb-2 pl-7"
          label={t('admin.announce.options.pinUntil')}
          value={value.pinUntil}
          onChange={(pinUntil) => set({ pinUntil })}
        />
      ) : null}
      {canSchedule ? (
        check('later', t('admin.announce.options.later'))
      ) : (
        <p className="text-sm text-muted-foreground">{t('admin.announce.options.noLater')}</p>
      )}
      {canSchedule && value.later ? (
        <div className="flex flex-col gap-2 pl-7">
          <div className="flex flex-col gap-3 sm:flex-row">
            <DatePickerField label={t('admin.announce.options.date')} value={value.date} onChange={(date) => set({ date })} />
            <Input
              label={t('admin.announce.options.time')}
              type="time"
              value={value.time}
              onChange={(e) => set({ time: e.target.value })}
              required
            />
          </div>
          {fixedGroup ? <p className="text-sm text-muted-foreground">{t('admin.announce.options.groupFixed')}</p> : null}
        </div>
      ) : null}
    </fieldset>
  );
}

import { useTranslation } from 'react-i18next';
import { FieldSelect } from '../components/FieldSelect';
import { Input } from '../components/Input';
import type { EventQuestion } from '../lib/calendar-api';
import { defaultAnswerBy, schoolToday } from '../lib/calendar-display';
import type { ClassWithDivisions } from '../lib/roster-api';

/** F43 — what the families are asked about an event, until when, and which classes. */
export function CalendarQuestionFields({
  value,
  startDate,
  wholeSchool,
  classes,
  required = false,
  onChange,
}: {
  value: EventQuestion | null;
  startDate: string;
  wholeSchool: boolean;
  classes: ClassWithDivisions[];
  /** A question that was asked can be changed but not taken back. */
  required?: boolean;
  onChange: (question: EventQuestion | null) => void;
}) {
  const { t } = useTranslation();
  const chosen = value?.class_ids ?? null;

  return (
    <>
      <FieldSelect
        label={t('admin.calendar.question.label')}
        required={false}
        value={value?.kind ?? ''}
        placeholder={required ? undefined : t('admin.calendar.question.none')}
        onChange={(kind) =>
          onChange(
            kind
              ? {
                  kind: kind as EventQuestion['kind'],
                  answer_by: value?.answer_by ?? defaultAnswerBy(startDate),
                  class_ids: chosen,
                }
              : required
                ? value
                : null,
          )
        }
        options={(['rsvp', 'permission'] as const).map((kind) => ({
          value: kind,
          label: t(`calendar.question.kind.${kind}`),
        }))}
      />
      {value ? (
        <>
          <Input
            label={t('admin.calendar.question.answerBy')}
            hint={t('admin.calendar.question.answerByHint')}
            type="date"
            min={schoolToday()}
            max={startDate}
            value={value.answer_by}
            onChange={(e) => onChange({ ...value, answer_by: e.target.value })}
          />
          {wholeSchool ? (
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-medium">{t('admin.calendar.question.whom')}</legend>
              {[true, false].map((all) => (
                <label key={String(all)} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="calendar-question-classes"
                    checked={all === !chosen}
                    onChange={() => onChange({ ...value, class_ids: all ? null : [] })}
                  />
                  {t(all ? 'admin.calendar.question.allClasses' : 'admin.calendar.question.someClasses')}
                </label>
              ))}
              {chosen ? (
                <div className="grid max-h-48 grid-cols-2 gap-2 overflow-y-auto rounded-md border border-border p-3">
                  {classes.map((klass) => (
                    <label key={klass.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={chosen.includes(klass.id)}
                        onChange={(e) =>
                          onChange({
                            ...value,
                            class_ids: e.target.checked
                              ? [...chosen, klass.id]
                              : chosen.filter((id) => id !== klass.id),
                          })
                        }
                      />
                      {klass.name}
                    </label>
                  ))}
                </div>
              ) : null}
            </fieldset>
          ) : null}
        </>
      ) : null}
    </>
  );
}

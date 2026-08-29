import { useTranslation } from 'react-i18next';
import { FieldSelect } from '../components/FieldSelect';
import type { ClassWithDivisions } from '../lib/roster-api';
import { toggleClassId, type ServiceAudience } from '../lib/services-display';

type ServiceAudienceFieldsProps = {
  audience: ServiceAudience;
  classIds: string[];
  classes: ClassWithDivisions[];
  onAudienceChange: (audience: ServiceAudience) => void;
  onClassIdsChange: (classIds: string[]) => void;
  audienceError?: string;
  classIdsError?: string;
};

export function ServiceAudienceFields({
  audience,
  classIds,
  classes,
  onAudienceChange,
  onClassIdsChange,
  audienceError,
  classIdsError,
}: ServiceAudienceFieldsProps) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-3">
      <FieldSelect
        label={t('admin.services.field.audience')}
        value={audience}
        onChange={(value) => onAudienceChange(value as ServiceAudience)}
        options={[
          { value: 'school', label: t('admin.services.audience.school') },
          { value: 'classes', label: t('admin.services.audience.classes') },
        ]}
        error={audienceError}
      />
      {audience === 'classes' ? (
        <fieldset className="grid gap-2 rounded-md border border-border px-3 py-3">
          <legend className="px-1 text-sm text-muted-foreground">{t('admin.services.field.classIds')}</legend>
          {classes.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('admin.services.audience.noClasses')}</p>
          ) : (
            classes.map((klass) => (
              <label key={klass.id} className="flex items-center gap-2 text-sm text-text">
                <input
                  type="checkbox"
                  className="size-4 rounded border-border"
                  checked={classIds.includes(klass.id)}
                  onChange={() => onClassIdsChange(toggleClassId(classIds, klass.id))}
                />
                {klass.name}
              </label>
            ))
          )}
          {classIdsError ? <p className="text-sm text-destructive">{classIdsError}</p> : null}
        </fieldset>
      ) : null}
    </div>
  );
}

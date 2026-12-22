import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldSelect } from '../components/FieldSelect';
import {
  announcementGroupsApi,
  type AnnouncementGroup,
  type AnnouncementGroupPreview,
} from '../lib/announcement-groups-api';

type AnnouncementGroupFieldProps = {
  groups: AnnouncementGroup[];
  value: string;
  onChange: (groupId: string) => void;
  error: string | null;
  highlighted: boolean;
  shakeKey: number;
};

/** F23 — group picker for the announcement form, with how many people the notice would reach. */
export function AnnouncementGroupField({ groups, value, ...field }: AnnouncementGroupFieldProps) {
  const { t } = useTranslation();
  const [preview, setPreview] = useState<AnnouncementGroupPreview | 'loading' | 'error'>('loading');

  useEffect(() => {
    if (!value) return;
    let stale = false;
    setPreview('loading');
    announcementGroupsApi
      .preview(value)
      .then((res) => {
        if (!stale) setPreview(res.ok ? res.body : 'error');
      })
      .catch(() => {
        if (!stale) setPreview('error');
      });
    return () => {
      stale = true;
    };
  }, [value]);

  return (
    <>
      <FieldSelect
        label={t('admin.announce.groups.field')}
        value={value}
        options={groups.map((group) => ({ value: group.id, label: group.name }))}
        {...field}
      />
      {value ? (
        <p
          role="status"
          className="rounded-md border border-border bg-surface-sunken px-4 py-3 text-sm text-text"
        >
          {preview === 'loading'
            ? t('admin.announce.groups.checking')
            : preview === 'error'
              ? t('admin.announce.groups.previewError')
              : t('admin.announce.groups.preview', {
                  students: String(preview.student_count),
                  contacts: String(preview.deliverable_count),
                  skipped: String(preview.skipped_count),
                })}
        </p>
      ) : null}
    </>
  );
}

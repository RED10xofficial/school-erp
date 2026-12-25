import { FormEvent, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { GRADE_SCALES, otherGradesApi, type GradeScale } from '../lib/exam-plans-api';

const MAX_AREAS = 12;
const SUGGESTED = ['art', 'music', 'sports', 'work', 'habits', 'behaviour'];

type Row = { key: string; id: string | null; name: string };
const newRow = (name = ''): Row => ({ key: crypto.randomUUID(), id: null, name });

/** F54 — what class teachers grade beyond exams, for the whole school. */
export function OtherGradesPanel({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [suggested, setSuggested] = useState(false);
  const [scale, setScale] = useState<GradeScale>('A-E');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<'load' | 'save' | 'name' | 'DUPLICATE_AREA' | 'CHANGED' | null>(null);

  useEffect(() => {
    void otherGradesApi.settings().then((res) => {
      if (!res.ok) return setError('load');
      setScale(res.body.scale);
      setSuggested(res.body.areas.length === 0);
      setRows(
        res.body.areas.length > 0
          ? res.body.areas.map((area) => ({ ...area, key: area.id }))
          : SUGGESTED.map((id) => newRow(t(`admin.otherGrades.suggested.${id}`))),
      );
    });
    // Once: a change of language must not undo what was typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function change(next: Row[]) {
    setRows(next);
    setError(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const areas = (rows ?? []).map(({ id, name }) => ({ id, name: name.trim() }));
    if (areas.some((a) => !a.name)) return setError('name');
    setSaving(true);
    setError(null);
    const res = await otherGradesApi.save({ areas, scale });
    setSaving(false);
    if (res.ok) return onClose();
    const code = res.body.error?.code;
    setError(code === 'DUPLICATE_AREA' || code === 'CHANGED' ? code : 'save');
  }

  return (
    <SidePanel
      title={t('admin.otherGrades.title')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3">
          {error ? <ErrorState message={t(`admin.otherGrades.error.${error}`)} /> : null}
          <SidePanelFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('roster.cancel')}
            </Button>
            <Button type="submit" form="other-grades-form" disabled={saving || !rows}>
              {t('roster.save')}
            </Button>
          </SidePanelFooter>
        </div>
      }
    >
      <form id="other-grades-form" noValidate className="flex flex-col gap-5" onSubmit={(e) => void handleSubmit(e)}>
        <p className="text-sm text-muted-foreground">{t('admin.otherGrades.hint')}</p>
        {rows ? (
          <>
            {suggested ? <p className="text-sm text-text">{t('admin.otherGrades.suggestedHint')}</p> : null}
            <FieldSelect
              label={t('admin.otherGrades.scale')}
              value={scale}
              onChange={(value) => setScale(value as GradeScale)}
              options={GRADE_SCALES.map((value) => ({ value, label: t(`admin.otherGrades.scale.${value}`) }))}
            />
            <div className="flex flex-col gap-4">
              {rows.map((row, index) => (
                <div key={row.key} className="flex items-end gap-3">
                  <div className="flex-1">
                    <Input
                      id={`area-${row.key}`}
                      label={t('admin.otherGrades.area', { number: index + 1 })}
                      value={row.name}
                      maxLength={40}
                      onChange={(e) =>
                        change(rows.map((r) => (r.key === row.key ? { ...r, name: e.target.value } : r)))
                      }
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    title={t('admin.otherGrades.remove')}
                    aria-label={t('admin.otherGrades.removeFor', { name: row.name || index + 1 })}
                    onClick={() => change(rows.filter((r) => r.key !== row.key))}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="secondary"
                disabled={rows.length >= MAX_AREAS}
                onClick={() => change([...rows, newRow()])}
              >
                <Plus className="mr-2 size-4" aria-hidden />
                {t('admin.otherGrades.add')}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">{t('admin.otherGrades.removeHint')}</p>
          </>
        ) : error ? null : (
          <Skeleton className="h-64 w-full" />
        )}
      </form>
    </SidePanel>
  );
}

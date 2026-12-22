import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorState } from '../components/ErrorState';
import { FileButton } from '../components/FileButton';
import type { ImportKind } from '../lib/import-api';
import {
  columnHeading,
  downloadCsv,
  IMPORT_COLUMNS,
  IMPORT_ROWS_MAX,
  type ImportFileError,
} from '../lib/import-file';

type ImportGuideProps = {
  kind: ImportKind;
  checking: boolean;
  fileError: ImportFileError | null;
  onPick: (file: File) => void;
};

/** Step 1: what the file must look like, the template, and the file picker. */
export function ImportGuide({ kind, checking, fileError, onPick }: ImportGuideProps) {
  const { t } = useTranslation();
  const columns = IMPORT_COLUMNS[kind];

  function errorText(error: ImportFileError): string {
    return t(`admin.import.fileError.${error.code}`, {
      max: IMPORT_ROWS_MAX,
      columns: error.code === 'missingColumns' ? error.columns.join(', ') : '',
      row: error.code === 'cellTooLong' ? error.row : '',
    });
  }

  return (
    <Card className="flex flex-col gap-5">
      {fileError ? <ErrorState message={errorText(fileError)} /> : null}
      <ol className="flex max-w-prose list-decimal flex-col gap-2 pl-5 text-sm text-text">
        <li>{t(`admin.import.step.before.${kind}`)}</li>
        <li>{t('admin.import.step.fill', { max: IMPORT_ROWS_MAX })}</li>
        <li>{t('admin.import.step.save')}</li>
        <li>{t('admin.import.step.check')}</li>
      </ol>
      <div className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-text">{t('admin.import.columns')}</h2>
        <ul className="flex flex-wrap gap-2">
          {columns.map((column) => (
            <li
              key={column.key}
              className="rounded-md bg-surface-sunken px-2 py-1 text-sm text-text"
            >
              {columnHeading(column.key)}
              {column.required ? null : (
                <span className="text-muted-foreground"> · {t('admin.import.optional')}</span>
              )}
            </li>
          ))}
        </ul>
        {kind === 'students' ? (
          <p className="max-w-prose text-sm text-muted-foreground">
            {t('admin.import.familyHint')}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-3">
        <FileButton
          label={checking ? t('admin.import.checking') : t('admin.import.choose')}
          accept=".csv,.tsv,.txt,text/csv"
          disabled={checking}
          onPick={onPick}
        />
        <Button
          type="button"
          variant="ghost"
          onClick={() =>
            downloadCsv(`classsync-${kind}-template.csv`, [
              columns.map((c) => columnHeading(c.key)),
            ])
          }
        >
          {t('admin.import.template')}
        </Button>
      </div>
    </Card>
  );
}

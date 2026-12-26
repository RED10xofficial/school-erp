import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { documentName, documentsApi, type ChildDocument } from '../lib/documents-api';
import { DocumentState } from './DocumentCheck';
import { DetailSection } from './student-detail-parts';

/** F57 — every document of one child in one place. Loaded apart, so an error leaves the page alone. */
export function StudentDocumentsSection({ studentId }: { studentId: string }) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<ChildDocument[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    void documentsApi.ofChild(studentId).then((res) => {
      if (!current) return;
      setFailed(!res.ok);
      setRows(res.ok ? res.body.data : null);
    });
    return () => {
      current = false;
    };
  }, [studentId]);

  return (
    <DetailSection title={t('admin.documents.title')}>
      <div className="flex flex-col gap-4 px-5 py-4 text-sm">
        {failed ? <p className="text-error">{t('admin.documents.error.load')}</p> : null}
        {rows?.length === 0 ? <p className="text-muted-foreground">{t('admin.documents.childEmpty')}</p> : null}
        {rows?.map((row) => (
          <div key={row.id} className="flex flex-col gap-2">
            <h3 className="font-medium text-text">{documentName(row, t)}</h3>
            <DocumentState row={row} />
          </div>
        ))}
        <Link className="w-fit text-primary underline-offset-4 hover:underline" to="/admin/documents">
          {t('admin.documents.manage')}
        </Link>
      </div>
    </DetailSection>
  );
}

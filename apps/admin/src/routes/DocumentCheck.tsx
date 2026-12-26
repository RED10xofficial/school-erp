import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AttachmentsField } from '../components/AttachmentsField';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FileList } from '../components/FileList';
import { Input } from '../components/Input';
import { SidePanelFooter } from '../components/SidePanel';
import { documentError, documentsApi, STATUS_TONE, type ChildDocument } from '../lib/documents-api';
import type { FileRef } from '../lib/files-api';
import type { ApiResult } from '../lib/request';
import { formatStudentDate } from './student-detail-parts';

type Props = {
  requestId: string;
  child: { student_id: string; name: string; class_label: string };
  onBack: () => void;
  onChanged: () => void;
};

/** F57 — what one child sent: the office accepts it or sends it back, or notes a paper it was given. */
export function DocumentCheck({ requestId, child, onBack, onChanged }: Props) {
  const { t } = useTranslation();
  const [row, setRow] = useState<ChildDocument | null>(null);
  const [step, setStep] = useState<'return' | 'delete' | 'receive' | null>(null);
  const [reason, setReason] = useState('');
  const [files, setFiles] = useState<FileRef[]>([]);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const studentId = child.student_id;

  const load = useCallback(async () => {
    const res = await documentsApi.ofChild(studentId);
    const found = res.ok ? res.body.data.find((d) => d.id === requestId) : undefined;
    // A closed request the child never answered is not in the list, and nothing can be done with it.
    if (res.ok) setRow(found ?? null);
    if (!found) setError(res.ok ? 'admin.documents.error.CLOSED' : 'admin.documents.error.load');
  }, [requestId, studentId]);
  useEffect(() => void load(), [load]);

  async function run(call: Promise<ApiResult<unknown>>) {
    setBusy(true);
    setError(null);
    const res = await call;
    if (!res.ok) setError(documentError(res.body.error?.code));
    setStep(null);
    setReason('');
    setFiles([]);
    await load();
    onChanged();
    setBusy(false);
  }

  const sentAt = row?.sent_at ?? '';
  const cancel = (
    <Button variant="ghost" onClick={() => setStep(null)}>
      {t('common.cancel')}
    </Button>
  );

  function actions() {
    if (!row) return null;
    if (step === 'return') {
      return (
        <div className="flex flex-col gap-3">
          <Input
            label={t('admin.documents.reason')}
            hint={t('admin.documents.reasonHint')}
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
            required
          />
          <SidePanelFooter>
            {cancel}
            <Button
              disabled={busy || !reason.trim()}
              onClick={() => void run(documentsApi.sendBack(requestId, studentId, sentAt, reason.trim()))}
            >
              {t('admin.documents.sendBack')}
            </Button>
          </SidePanelFooter>
        </div>
      );
    }
    if (step === 'delete') {
      return (
        <div className="flex flex-col gap-3">
          <p role="alert">{t('admin.documents.confirm.delete')}</p>
          <SidePanelFooter>
            {cancel}
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => void run(documentsApi.deleteFiles(requestId, studentId, sentAt))}
            >
              {t('admin.documents.deleteFiles')}
            </Button>
          </SidePanelFooter>
        </div>
      );
    }
    if (step === 'receive') {
      return (
        <div className="flex flex-col gap-3">
          <p>{t('admin.documents.receiveHint')}</p>
          <AttachmentsField value={files} onChange={setFiles} busy={adding} onBusy={setAdding} photoNote={false} />
          <SidePanelFooter>
            {cancel}
            <Button
              disabled={busy || adding}
              onClick={() => void run(documentsApi.received(requestId, studentId, files.map((f) => f.id)))}
            >
              {t(files.length > 0 ? 'admin.documents.saveScan' : 'admin.documents.savePaper')}
            </Button>
          </SidePanelFooter>
        </div>
      );
    }
    return (
      <div className="flex flex-wrap gap-2">
        {row.status === 'sent' ? (
          <Button disabled={busy} onClick={() => void run(documentsApi.accept(requestId, studentId, sentAt))}>
            {t('admin.documents.accept')}
          </Button>
        ) : null}
        {row.status === 'sent' || row.status === 'accepted' ? (
          <Button variant="secondary" disabled={busy} onClick={() => setStep('return')}>
            {t('admin.documents.sendBack')}
          </Button>
        ) : (
          <Button variant="secondary" disabled={busy} onClick={() => setStep('receive')}>
            {t('admin.documents.receive')}
          </Button>
        )}
        {row.status === 'accepted' && row.files.length > 0 ? (
          <Button variant="ghost" disabled={busy} onClick={() => setStep('delete')}>
            {t('admin.documents.deleteFiles')}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 text-sm">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-9 w-fit items-center gap-1 font-medium text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('admin.documents.back')}
      </button>
      <div>
        <h3 className="text-base font-semibold text-text">{child.name}</h3>
        <p className="text-muted-foreground">{child.class_label}</p>
      </div>
      {error ? <ErrorState message={t(error)} /> : null}
      {row ? (
        <>
          <DocumentState row={row} />
          {actions()}
        </>
      ) : null}
    </div>
  );
}

/** Status, files and last day; also on the student's page. */
export function DocumentState({ row }: { row: ChildDocument }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={STATUS_TONE[row.status]}>{t(`admin.documents.status.${row.status}`)}</Badge>
        {row.sent_at ? (
          <span className="text-muted-foreground">
            {t(row.by_office ? 'admin.documents.receivedOn' : 'admin.documents.sentOn', { date: formatStudentDate(row.sent_at) })}
          </span>
        ) : null}
      </div>
      {row.reason ? <p className="text-text">{t('admin.documents.reasonWas', { reason: row.reason })}</p> : null}
      <FileList files={row.files} />
      {row.status === 'accepted' && row.files.length === 0 ? (
        <p className="text-muted-foreground">{t('admin.documents.noFiles')}</p>
      ) : null}
      {row.delete_on ? (
        <p className="text-muted-foreground">{t('admin.documents.deleteOn', { date: formatStudentDate(row.delete_on) })}</p>
      ) : null}
    </div>
  );
}

import { useTranslation } from 'react-i18next';
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type SidePanelProps = {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
};

export function SidePanelFooter({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end [&_button]:w-full sm:[&_button]:w-auto">
      {children}
    </div>
  );
}

export function SidePanel({ title, onClose, children, footer }: SidePanelProps) {
  const { t } = useTranslation();

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="fixed inset-y-0 right-0 left-auto top-0 bottom-0 z-50 flex h-dvh max-h-dvh w-full max-w-md motion-panel flex-col gap-0 overflow-hidden rounded-none border-y-0 border-l border-border bg-surface-elevated p-0">
        <DialogHeader className="shrink-0 flex-row items-center justify-between gap-4 border-b border-border px-6 py-4">
          <DialogTitle>{title}</DialogTitle>
          <DialogClose title={t('common.close')} aria-label={t('common.close')} />
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 overflow-y-auto px-6 py-4">{children}</div>
          {footer ? (
            <div className="shrink-0 border-t border-border bg-surface-elevated px-6 py-4">{footer}</div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

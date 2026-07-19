import { useTranslation } from 'react-i18next';
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type ModalProps = {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
};

export function Modal({ title, onClose, children }: ModalProps) {
  const { t } = useTranslation();

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-labelledby="modal-title">
        <DialogHeader className="mb-4 flex-row items-center justify-between gap-4 space-y-0">
          <DialogTitle id="modal-title">{title}</DialogTitle>
          <DialogClose title={t('common.close')} aria-label={t('common.close')} />
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { SidePanelFooter } from '../components/SidePanel';

export function FeePanelFooter({ onClose, formId, saving }: { onClose: () => void; formId: string; saving: boolean }) {
  const { t } = useTranslation();
  return (
    <SidePanelFooter>
      <Button type="button" variant="ghost" onClick={onClose}>
        {t('roster.cancel')}
      </Button>
      <Button type="submit" form={formId} disabled={saving}>
        {t('roster.save')}
      </Button>
    </SidePanelFooter>
  );
}

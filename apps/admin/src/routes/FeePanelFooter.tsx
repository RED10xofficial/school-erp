import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { SidePanelFooter } from '../components/SidePanel';

type Props = { onClose: () => void; formId: string; saving: boolean; /** In place of "Save". */ label?: string };

export function FeePanelFooter({ onClose, formId, saving, label }: Props) {
  const { t } = useTranslation();
  return (
    <SidePanelFooter>
      <Button type="button" variant="ghost" onClick={onClose}>
        {t('roster.cancel')}
      </Button>
      <Button type="submit" form={formId} disabled={saving}>
        {label ?? t('roster.save')}
      </Button>
    </SidePanelFooter>
  );
}

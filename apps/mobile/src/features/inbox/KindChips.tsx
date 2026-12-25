import { useTranslation } from 'react-i18next';

import { INBOX_KINDS, type InboxFilter } from '../../api/inbox';
import { ChipRow } from '../../ui/form/ChipRow';

/** Which kind of message to show. */
export function KindChips({ value, onChange }: { value: InboxFilter; onChange: (kind: InboxFilter) => void }) {
  const { t } = useTranslation();
  const options = (['all', ...INBOX_KINDS] as const).map((kind) => ({
    value: kind,
    label: t(`parent.inbox.kind.${kind}`),
  }));
  return <ChipRow options={options} value={value} onChange={onChange} />;
}

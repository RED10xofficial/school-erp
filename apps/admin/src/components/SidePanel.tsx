import { useTranslation } from 'react-i18next';

type SidePanelProps = {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
};

export function SidePanel({ title, onClose, children }: SidePanelProps) {
  const { t } = useTranslation();
  const closeLabel = t('common.close');

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
        aria-label={closeLabel}
      />
      <aside
        className="relative flex h-full w-full max-w-md flex-col border-l border-border bg-surface-elevated shadow-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sidepanel-title"
      >
        <div className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
          <h2 id="sidepanel-title" className="text-lg font-semibold text-text">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[var(--spacing-touch)] rounded-md px-3 text-sm text-muted-foreground"
            title={closeLabel}
            aria-label={closeLabel}
          >
            ×
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-4">{children}</div>
      </aside>
    </div>
  );
}

import type { ComponentType, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { SkeletonList } from '../SkeletonBlock';
import { EmptyState } from './EmptyState';
import { Notice } from './Notice';

type AsyncStateProps = {
  loading: boolean;
  error: boolean;
  errorMessage: string;
  onRetry?: () => void;
  /** Consent withdrawn or access frozen — a state, not a failure. */
  frozen?: boolean;
  frozenMessage?: string;
  empty?: boolean;
  emptyTitle?: string;
  emptyMessage?: string;
  emptyIcon?: ComponentType<{ color: string; size?: number }>;
  emptyAction?: { label: string; onPress: () => void };
  skeleton?: ReactNode;
  children: ReactNode;
};

/** One loading → error → frozen → empty → content ladder for every query-backed section. */
export function AsyncState({
  loading,
  error,
  errorMessage,
  onRetry,
  frozen,
  frozenMessage,
  empty,
  emptyTitle,
  emptyMessage,
  emptyIcon,
  emptyAction,
  skeleton,
  children,
}: AsyncStateProps) {
  const { t } = useTranslation();

  if (loading) return skeleton ?? <SkeletonList count={3} />;
  if (error) {
    return (
      <EmptyState
        tone="danger"
        title={errorMessage}
        action={onRetry ? { label: t('common.retry'), onPress: onRetry } : undefined}
      />
    );
  }
  if (frozen && frozenMessage) return <Notice tone="warning" message={frozenMessage} />;
  if (empty && emptyTitle) {
    return <EmptyState title={emptyTitle} message={emptyMessage} Icon={emptyIcon} action={emptyAction} />;
  }
  return children;
}

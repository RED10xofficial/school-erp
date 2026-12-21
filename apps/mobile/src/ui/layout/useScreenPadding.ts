import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '../../theme/tokens';
import { DOCK_SCROLL_INSET } from '../glass/dock-metrics';

/**
 * Content padding for a scrolling screen: clears the status bar, and either the floating
 * tab dock (tab roots) or the home indicator (stack screens). Content still scrolls under both.
 */
export function useScreenPadding(tabBar = true) {
  const insets = useSafeAreaInsets();
  return {
    paddingTop: insets.top + spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: (tabBar ? DOCK_SCROLL_INSET : insets.bottom) + spacing.xl,
  };
}

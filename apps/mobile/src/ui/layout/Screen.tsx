import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, type StyleProp, type ViewStyle } from 'react-native';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import { useScreenPadding } from './useScreenPadding';

type ScreenProps = {
  children: ReactNode;
  /** Tab roots clear the floating dock; stack screens only clear the home indicator. */
  tabBar?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
};

/** Scrolling page frame over the glass background: safe areas, rhythm, pull-to-refresh. */
export function Screen({ children, tabBar = true, refreshing = false, onRefresh, contentStyle }: ScreenProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const padding = useScreenPadding(tabBar);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.content, padding, contentStyle]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primaryAccent}
            colors={[colors.primaryAccent]}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  );
}

const useStyles = createThemedStyles(() => ({
  root: { flex: 1, backgroundColor: 'transparent' },
  content: { flexGrow: 1, gap: spacing.lg },
}));

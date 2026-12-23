import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import { DOCK } from '../../ui/glass/dock-metrics';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { setRobotClosed } from './robot-visibility';
import { RobotHead } from './RobotHead';

const SIZE = 64;
/** How far the close button reaches past the robot's top right corner. */
const CLOSE_OVERHANG = 14;
/** Extra scroll room, so the last card can always be moved clear of the robot. */
export const ROBOT_SCROLL_ROOM = SIZE + spacing.sm;

/** Robot button above the dock that opens the AI helper. Closing it leaves a slim tab to bring it back. */
export function AiRobotLauncher({ closed, onOpen }: { closed: boolean; onOpen: () => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const dockTop = Math.max(insets.bottom, spacing.sm) + DOCK.bottomGap + DOCK.pillHeight;

  if (closed) {
    return (
      <GlassPressable
        style={[styles.tabTouch, { bottom: dockTop + spacing.sm }]}
        onPress={() => setRobotClosed(false)}
        accessibilityRole="button"
        accessibilityLabel={t('parent.ai.robot.show')}
      >
        <View style={styles.tab}>
          <RobotHead size={28} />
        </View>
      </GlassPressable>
    );
  }

  return (
    <View pointerEvents="box-none" style={[styles.anchor, { bottom: dockTop + spacing.sm }]}>
      <GlassPressable
        style={styles.button}
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={t('parent.ai.robot.open')}
      >
        <RobotHead size={56} />
      </GlassPressable>
      <GlassPressable
        style={styles.close}
        onPress={() => setRobotClosed(true)}
        accessibilityRole="button"
        accessibilityLabel={t('parent.ai.robot.close')}
        accessibilityHint={t('parent.ai.robot.closeHint')}
      >
        <View style={styles.closeBadge}>
          <Svg width={10} height={10} viewBox="0 0 10 10">
            <Path
              d="M1.5 1.5l7 7M8.5 1.5l-7 7"
              stroke={colors.text}
              strokeWidth={1.6}
              strokeLinecap="round"
            />
          </Svg>
        </View>
      </GlassPressable>
    </View>
  );
}

const useStyles = createThemedStyles(({ appearance, colors, glass }) => {
  // Solid enough to read over any card that scrolls beneath.
  const face = appearance === 'dark' ? colors.surface : 'rgba(247, 251, 249, 0.94)';
  return {
    // The padding holds the close button: Android drops touches outside a parent's bounds.
    anchor: {
      position: 'absolute',
      right: spacing.md - CLOSE_OVERHANG,
      paddingTop: CLOSE_OVERHANG,
      paddingRight: CLOSE_OVERHANG,
    },
    button: {
      width: SIZE,
      height: SIZE,
      borderRadius: SIZE / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: face,
      borderWidth: 1,
      borderColor: glass.edgeBorder,
      boxShadow: '0px 6px 16px rgba(30, 84, 82, 0.24)',
    },
    close: {
      position: 'absolute',
      top: 0,
      right: 0,
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tabTouch: {
      position: 'absolute',
      right: 0,
      width: 44,
      height: 48,
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    tab: {
      width: 34,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderTopLeftRadius: 14,
      borderBottomLeftRadius: 14,
      backgroundColor: face,
      borderWidth: 1,
      borderRightWidth: 0,
      borderColor: glass.edgeBorder,
      boxShadow: '0px 3px 9px rgba(30, 84, 82, 0.2)',
    },
    closeBadge: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: face,
      borderWidth: 1,
      borderColor: colors.border,
      boxShadow: '0px 2px 5px rgba(30, 84, 82, 0.2)',
    },
  };
});

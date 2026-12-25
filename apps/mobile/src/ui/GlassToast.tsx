import { useEffect, useRef } from 'react';
import { Animated, Platform, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassPressable } from './glass/GlassPressable';
import { GlassSurface } from './glass/GlassSurface';
import { createThemedStyles } from '../theme/createThemedStyles';
import { useAppTheme } from '../theme/ThemeProvider';
import { radius, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

export type GlassToastVariant = 'success' | 'waitlist';

export type GlassToastPayload = {
  title: string;
  message: string;
  variant: GlassToastVariant;
};

type GlassToastProps = {
  toast: GlassToastPayload | null;
  onDismiss: () => void;
  durationMs?: number;
};

function ToastIcon({ variant }: { variant: GlassToastVariant }) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const tint = variant === 'success' ? colors.success : colors.warning;
  const bg = variant === 'success' ? colors.successMuted : colors.warningMuted;

  return (
    <View style={[styles.iconWrap, { backgroundColor: bg }]}>
      {variant === 'success' ? (
        <Svg width={22} height={22} viewBox="0 0 24 24" accessibilityElementsHidden>
          <Circle cx={12} cy={12} r={10} fill="none" stroke={tint} strokeWidth={2} />
          <Path
            d="M8 12.5l2.5 2.5L16 9.5"
            fill="none"
            stroke={tint}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      ) : (
        <Svg width={22} height={22} viewBox="0 0 24 24" accessibilityElementsHidden>
          <Circle cx={12} cy={12} r={10} fill="none" stroke={tint} strokeWidth={2} />
          <Path
            d="M12 7v6M12 16.5v.5"
            fill="none"
            stroke={tint}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </Svg>
      )}
    </View>
  );
}

/** Floating glass toast — auto-dismiss; tap to close early. */
export function GlassToast({ toast, onDismiss, durationMs = 3600 }: GlassToastProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-20)).current;
  const dismissing = useRef(false);
  const dismissRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!toast) {
      opacity.setValue(0);
      translateY.setValue(-20);
      dismissing.current = false;
      dismissRef.current = () => {};
      return;
    }

    dismissing.current = false;
    opacity.setValue(0);
    translateY.setValue(-20);

    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        damping: 20,
        stiffness: 300,
      }),
    ]).start();

    function dismiss() {
      if (dismissing.current) return;
      dismissing.current = true;
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: -12, duration: 200, useNativeDriver: true }),
      ]).start(({ finished }) => {
        if (finished) onDismiss();
      });
    }

    dismissRef.current = dismiss;

    const timer = setTimeout(dismiss, durationMs);

    return () => clearTimeout(timer);
  }, [toast, durationMs, onDismiss, opacity, translateY]);

  if (!toast) return null;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.anchor,
        {
          top: insets.top + spacing.sm,
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <GlassPressable
        haptic="light"
        onPress={() => dismissRef.current()}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${toast.title}. ${toast.message}`}
        style={styles.hit}
      >
        <GlassSurface material="chrome" borderRadius={radius.lg} style={styles.surface}>
          <View style={styles.row}>
            <ToastIcon variant={toast.variant} />
            <View style={styles.copy}>
              <Text style={styles.title}>{toast.title}</Text>
              <Text style={styles.message}>{toast.message}</Text>
            </View>
          </View>
        </GlassSurface>
      </GlassPressable>
    </Animated.View>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  anchor: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    zIndex: 100,
    ...Platform.select({
      ios: {
        shadowColor: '#0A4F48',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.18,
        shadowRadius: 16,
      },
      android: { elevation: 12 },
    }),
  },
  hit: {
    borderRadius: radius.lg,
    borderCurve: 'continuous',
  },
  surface: {
    padding: spacing.md,
    borderWidth: 1,
    borderColor: glass.chromeBorder,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  copy: {
    flex: 1,
    gap: 2,
    paddingTop: 2,
  },
  title: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  message: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    lineHeight: 20,
  },
}));

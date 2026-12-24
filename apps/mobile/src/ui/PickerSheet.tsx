import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { createThemedStyles } from '../theme/createThemedStyles';
import { useAppTheme } from '../theme/ThemeProvider';
import { radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type PickerSheetProps = {
  visible: boolean;
  title: string;
  onCancel: () => void;
  onDone: () => void;
  children: ReactNode;
};

/** Bottom sheet with Cancel and Done around an iOS date or time wheel. */
export function PickerSheet({ visible, title, onCancel, onDone, children }: PickerSheetProps) {
  const styles = useStyles();
  const { glass } = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      presentationStyle="overFullScreen"
      onRequestClose={onCancel}
    >
      <View style={styles.backdrop}>
        <Pressable
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
          style={styles.backdropTap}
        />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <BlurView intensity={glass.blurIntensity} tint={glass.blurTint} style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: glass.sheetFill }]} />
          <View style={styles.sheetInner}>
            <View style={styles.sheetHeader}>
              <Pressable
                onPress={onCancel}
                accessibilityRole="button"
                accessibilityLabel={t('common.cancel')}
                style={styles.headerBtn}
              >
                <Text style={styles.cancel}>{t('common.cancel')}</Text>
              </Pressable>
              <Text style={styles.sheetTitle} numberOfLines={1}>
                {title}
              </Text>
              <Pressable
                onPress={onDone}
                accessibilityRole="button"
                accessibilityLabel={t('common.done')}
                style={styles.headerBtn}
              >
                <Text style={styles.done}>{t('common.done')}</Text>
              </Pressable>
            </View>
            {children}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: colors.overlayScrim,
  },
  backdropTap: { flex: 1 },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    overflow: 'hidden',
  },
  sheetInner: {
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  headerBtn: {
    minHeight: touch.min,
    minWidth: 72,
    justifyContent: 'center',
  },
  sheetTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  cancel: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.textMuted,
  },
  done: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
    textAlign: 'right',
  },
}));

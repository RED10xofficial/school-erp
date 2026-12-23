import { Modal, Platform, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChevronRightIcon } from '../icons/TabIcons';
import type { TabItem } from '../../navigation/tabs';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassBackground } from './GlassBackground';
import { GlassCard } from './GlassCard';
import { GlassPressable } from './GlassPressable';

type GlassOverflowSheetProps = {
  visible: boolean;
  title: string;
  items: readonly TabItem[];
  activeRoute?: string;
  onClose: () => void;
  onSelect: (item: TabItem) => void;
};

/** Full-height sheet listing destinations that did not fit in the dock. */
export function GlassOverflowSheet({ visible, title, items, activeRoute, onClose, onSelect }: GlassOverflowSheetProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <GlassBackground>
        {/* iOS pageSheet sits below the status bar; Android presents full-screen. */}
        <View style={[styles.header, { paddingTop: spacing.md + (Platform.OS === 'ios' ? 0 : insets.top) }]}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <GlassPressable onPress={onClose} accessibilityRole="button" style={styles.close}>
            <Text style={styles.closeLabel}>{t('common.close')}</Text>
          </GlassPressable>
        </View>

        <ScrollView contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing.xl }]}>
          {items.map((item) => {
            const selected = item.route === activeRoute;
            const label = t(item.labelKey);
            return (
              <GlassCard
                key={item.route}
                elevation="flat"
                accessibilityLabel={label}
                onPress={() => {
                  onClose();
                  onSelect(item);
                }}
              >
                <View style={styles.row} accessibilityState={{ selected }}>
                  <View style={[styles.iconWell, selected && styles.iconWellActive]}>
                    <item.Icon color={selected ? colors.primaryAccent : colors.text} size={22} />
                  </View>
                  <Text style={[styles.label, selected && styles.labelActive]}>{label}</Text>
                  <ChevronRightIcon color={colors.textMuted} size={20} />
                </View>
              </GlassCard>
            );
          })}
        </ScrollView>
      </GlassBackground>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  title: { flex: 1, fontSize: typeScale.display, fontFamily: fonts.semibold, color: colors.text },
  close: {
    minHeight: touch.min,
    minWidth: touch.min,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    justifyContent: 'center',
    alignItems: 'center',
    // The wash is deep teal in this corner; the pill keeps the teal label readable.
    backgroundColor: glass.fieldFill,
  },
  closeLabel: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.primaryAccent },
  list: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: touch.comfort + 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  iconWell: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.chipFill,
  },
  iconWellActive: { backgroundColor: colors.primaryMuted },
  label: { flex: 1, fontSize: typeScale.input, fontFamily: fonts.semibold, color: colors.text },
  labelActive: { color: colors.primaryAccent },
}));

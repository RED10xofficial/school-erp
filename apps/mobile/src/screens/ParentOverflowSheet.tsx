import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import { ChevronRightIcon } from '../components/TabIcons';
import { MobileAmbientBackground } from '../components/MobileAmbientBackground';
import { PARENT_NAV_ITEMS, type ParentNavId } from '../navigation/parentNav';
import { colors, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentOverflowSheetProps = {
  visible: boolean;
  items: ParentNavId[];
  active: ParentNavId;
  onClose: () => void;
  onSelect: (id: ParentNavId) => void;
};

export function ParentOverflowSheet({
  visible,
  items,
  active,
  onClose,
  onSelect,
}: ParentOverflowSheetProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  function handleSelect(id: ParentNavId) {
    onSelect(id);
    onClose();
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <MobileAmbientBackground>
        <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('parent.tab.overflow')}</Text>
            <GlassPressable
              haptic="light"
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              style={styles.closeHit}
            >
              <Text style={styles.close}>{t('common.close')}</Text>
            </GlassPressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
          >
            {items.map((id) => {
              const { Icon, labelKey } = PARENT_NAV_ITEMS[id];
              const selected = active === id;
              const tint = selected ? colors.primaryAccent : colors.text;

              return (
                <GlassPanel key={id} style={styles.row}>
                  <GlassPressable
                    haptic="light"
                    onPress={() => handleSelect(id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={t(labelKey)}
                    style={styles.rowHit}
                  >
                    <View style={styles.rowLeading}>
                      <View style={[styles.iconWrap, selected && styles.iconWrapActive]}>
                        <Icon color={tint} size={22} />
                      </View>
                      <Text style={[styles.rowLabel, selected && styles.rowLabelActive]}>
                        {t(labelKey)}
                      </Text>
                    </View>
                    <ChevronRightIcon color={colors.textMuted} size={20} />
                  </GlassPressable>
                </GlassPanel>
              );
            })}
          </ScrollView>
        </View>
      </MobileAmbientBackground>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  closeHit: {
    minHeight: touch.min,
    minWidth: touch.min,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  close: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryAccent,
  },
  scroll: { flex: 1 },
  list: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  row: { padding: 0, overflow: 'hidden' },
  rowHit: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: touch.comfort,
    gap: spacing.sm,
  },
  rowLeading: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
    borderCurve: 'continuous',
  },
  iconWrapActive: {
    backgroundColor: 'rgba(0, 117, 110, 0.12)',
  },
  rowLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  rowLabelActive: {
    color: colors.primaryAccent,
  },
});

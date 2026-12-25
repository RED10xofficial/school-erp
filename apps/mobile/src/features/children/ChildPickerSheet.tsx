import { Modal, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassPressable } from '../../ui/glass/GlassPressable';
import { GlassSurface } from '../../ui/glass/GlassSurface';
import type { LinkedChildSummary } from '../../api/parent';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { ParentSwitchScreen } from './ParentSwitchScreen';

type ChildPickerSheetProps = {
  visible: boolean;
  searchEnabled: boolean;
  onClose: () => void;
  onSelected: (child: LinkedChildSummary) => void;
};

export function ChildPickerSheet({
  visible,
  searchEnabled,
  onClose,
  onSelected,
}: ChildPickerSheetProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <GlassSurface material="chrome" borderRadius={radius.xl} style={styles.panel}>
          <View style={[styles.panelInner, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
            <View style={styles.header}>
              <Text style={styles.headerTitle}>{t('parent.switch.title')}</Text>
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
            <ParentSwitchScreen
              embedded
              searchEnabled={searchEnabled}
              onSelected={(child) => {
                onSelected(child);
                onClose();
              }}
            />
          </View>
        </GlassSurface>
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
  panel: {
    maxHeight: '80%',
  },
  panelInner: {
    padding: spacing.md,
    minHeight: 360,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  headerTitle: {
    flex: 1,
    fontSize: typeScale.title,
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
}));

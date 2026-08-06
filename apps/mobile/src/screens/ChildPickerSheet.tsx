import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useTranslation } from 'react-i18next';

import type { LinkedChildSummary } from '../lib/api';
import { colors, glassLight, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';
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
  const { t } = useTranslation();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.panel}>
          {Platform.OS === 'ios' ? (
            <BlurView intensity={glassLight.blurIntensity} tint="light" style={StyleSheet.absoluteFill} />
          ) : null}
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor:
                  Platform.OS === 'ios' ? glassLight.sheetFill : glassLight.chromeFillAndroid,
              },
            ]}
          />
          <View style={styles.panelInner}>
            <View style={styles.header}>
              <Text style={styles.headerTitle}>{t('parent.switch.title')}</Text>
              <Pressable onPress={onClose} accessibilityRole="button">
                <Text style={styles.close}>{t('common.close')}</Text>
              </Pressable>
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
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: colors.overlayScrim,
  },
  panel: {
    maxHeight: '80%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    overflow: 'hidden',
  },
  panelInner: {
    flex: 1,
    padding: spacing.md,
    minHeight: 360,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  headerTitle: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  close: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryAccent,
    minHeight: touch.min,
    textAlignVertical: 'center',
  },
});

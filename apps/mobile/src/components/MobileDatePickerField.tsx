import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useState } from 'react';
import {
  Keyboard,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatDateLabel, isoToLocalDate, localDateToIso } from '../lib/dates';
import { colors, glass, glassLight, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type MobileDatePickerFieldProps = {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  minimumDate?: Date;
  maximumDate?: Date;
  accessibilityLabel?: string;
};

function pickerLocale(language: string): string | undefined {
  if (language === 'ml') return 'ml-IN';
  if (language === 'en') return 'en-IN';
  return undefined;
}

export function MobileDatePickerField({
  label,
  value,
  onChange,
  minimumDate,
  maximumDate,
  accessibilityLabel,
}: MobileDatePickerFieldProps) {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => isoToLocalDate(value));

  const displayLabel = formatDateLabel(value, i18n.language);
  const locale = pickerLocale(i18n.language);

  function openPicker() {
    Keyboard.dismiss();
    setDraft(isoToLocalDate(value));
    setOpen(true);
  }

  function closePicker() {
    setOpen(false);
  }

  function confirmIosPicker() {
    onChange(localDateToIso(draft));
    closePicker();
  }

  function handleIosChange(_event: DateTimePickerEvent, selected?: Date) {
    if (selected) setDraft(selected);
  }

  function handleAndroidChange(event: DateTimePickerEvent, selected?: Date) {
    closePicker();
    if (event.type === 'set' && selected) {
      onChange(localDateToIso(selected));
    }
  }

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={openPicker}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={displayLabel}
        style={({ pressed }) => [styles.trigger, pressed && styles.triggerPressed]}
      >
        <Text style={styles.value}>{displayLabel}</Text>
        <Text style={styles.chevron} accessibilityElementsHidden importantForAccessibility="no">
          ›
        </Text>
      </Pressable>

      {Platform.OS === 'android' && open ? (
        <DateTimePicker
          value={draft}
          mode="date"
          display="default"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onChange={handleAndroidChange}
          {...(locale ? { locale } : {})}
        />
      ) : null}

      {Platform.OS === 'ios' ? (
        <Modal
          visible={open}
          animationType="slide"
          transparent
          presentationStyle="overFullScreen"
          onRequestClose={closePicker}
        >
          <View style={styles.backdrop}>
            <Pressable
              onPress={closePicker}
              accessibilityRole="button"
              accessibilityLabel={t('common.cancel')}
              style={styles.backdropTap}
            />
            <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
              <BlurView intensity={glassLight.blurIntensity} tint="light" style={StyleSheet.absoluteFill} />
              <View
                pointerEvents="none"
                style={[StyleSheet.absoluteFill, { backgroundColor: glassLight.sheetFill }]}
              />
              <View style={styles.sheetInner}>
                <View style={styles.sheetHeader}>
                  <Pressable
                    onPress={closePicker}
                    accessibilityRole="button"
                    accessibilityLabel={t('common.cancel')}
                    style={styles.headerBtn}
                  >
                    <Text style={styles.cancel}>{t('common.cancel')}</Text>
                  </Pressable>
                  <Text style={styles.sheetTitle} numberOfLines={1}>
                    {label}
                  </Text>
                  <Pressable
                    onPress={confirmIosPicker}
                    accessibilityRole="button"
                    accessibilityLabel={t('common.done')}
                    style={styles.headerBtn}
                  >
                    <Text style={styles.done}>{t('common.done')}</Text>
                  </Pressable>
                </View>
                <DateTimePicker
                  value={draft}
                  mode="date"
                  display="inline"
                  minimumDate={minimumDate}
                  maximumDate={maximumDate}
                  onChange={handleIosChange}
                  themeVariant="light"
                  style={styles.picker}
                  {...(locale ? { locale } : {})}
                />
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  label: {
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
    fontSize: typeScale.link,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: touch.comfort,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: glass.fieldFill,
  },
  triggerPressed: { opacity: 0.92 },
  value: {
    flex: 1,
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
  },
  chevron: {
    fontSize: typeScale.title,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    marginLeft: spacing.sm,
  },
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
    minHeight: 420,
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
  picker: {
    alignSelf: 'stretch',
    width: '100%',
    height: 340,
  },
});

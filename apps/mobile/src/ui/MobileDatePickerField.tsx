import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useState } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { formatDateLabel, isoToLocalDate, localDateToIso } from '../lib/dates';
import { radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';
import { createThemedStyles } from '../theme/createThemedStyles';
import { PickerSheet } from './PickerSheet';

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
  const styles = useStyles();
  const { i18n } = useTranslation();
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
      <PickerTrigger
        label={label}
        text={displayLabel}
        onPress={openPicker}
        accessibilityLabel={accessibilityLabel}
      />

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
        <PickerSheet visible={open} title={label} onCancel={closePicker} onDone={confirmIosPicker}>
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
        </PickerSheet>
      ) : null}
    </View>
  );
}

/** Labelled field that opens a picker. */
export function PickerTrigger({
  label,
  text,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  text: string;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const styles = useStyles();
  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={text}
        style={({ pressed }) => [styles.trigger, pressed && styles.triggerPressed]}
      >
        <Text style={styles.value}>{text}</Text>
        <Text style={styles.chevron} accessibilityElementsHidden importantForAccessibility="no">
          ›
        </Text>
      </Pressable>
    </>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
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
  picker: {
    alignSelf: 'stretch',
    width: '100%',
    height: 340,
  },
}));

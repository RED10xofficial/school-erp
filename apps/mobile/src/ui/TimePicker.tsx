import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { timeToLocalDate, toTime } from '../lib/dates';
import { GlassButton } from './glass/GlassButton';
import { PickerSheet } from './PickerSheet';

type TimePickerProps = {
  title: string;
  /** HH:MM shown first. */
  value: string;
  onPick: (time: string) => void;
  onClose: () => void;
  /** An extra choice under the wheel, such as "Not late" (iOS). */
  clear?: { label: string; onPress: () => void };
};

/** Asks for a time of day. Mounted only while it is open, so it always starts at `value`. */
export function TimePicker({ title, value, onPick, onClose, clear }: TimePickerProps) {
  const [draft, setDraft] = useState(() => timeToLocalDate(value));

  if (Platform.OS === 'android') {
    const handleChange = (event: DateTimePickerEvent, selected?: Date) => {
      onClose();
      if (event.type === 'set' && selected) onPick(toTime(selected));
      if (event.type === 'neutralButtonPressed') clear?.onPress();
    };
    return (
      <DateTimePicker
        value={draft}
        mode="time"
        is24Hour
        onChange={handleChange}
        {...(clear ? { neutralButton: { label: clear.label } } : {})}
      />
    );
  }

  return (
    <PickerSheet visible title={title} onCancel={onClose} onDone={() => onPick(toTime(draft))}>
      <View>
        <DateTimePicker
          value={draft}
          mode="time"
          display="spinner"
          // 24-hour wheels, as times are written everywhere else in the app.
          locale="en-GB"
          onChange={(_event, selected) => selected && setDraft(selected)}
          themeVariant="light"
          style={{ alignSelf: 'center' }}
        />
        {clear ? (
          <GlassButton variant="secondary" onPress={clear.onPress}>
            {clear.label}
          </GlassButton>
        ) : null}
      </View>
    </PickerSheet>
  );
}

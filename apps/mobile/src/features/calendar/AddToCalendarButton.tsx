import { useState } from 'react';
import { Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { createEventInCalendarAsync, requestCalendarPermissionsAsync } from 'expo-calendar/legacy';

import { spacing } from '../../theme/tokens';
import { GlassButton } from '../../ui/glass/GlassButton';
import { Notice } from '../../ui/layout/Notice';
import type { PhoneCalendarEntry } from './phone-calendar';

/**
 * F58 — opens the phone's own "new event" page, filled in. The parent saves it there, so the app
 * never reads the calendar. Only iOS before 17 asks for access first.
 */
export function AddToCalendarButton({ entry }: { entry: PhoneCalendarEntry }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);

  async function add() {
    setFailed(false);
    try {
      if (Platform.OS === 'ios' && Number.parseInt(Platform.Version, 10) < 17) await requestCalendarPermissionsAsync();
      await createEventInCalendarAsync(entry);
    } catch {
      setFailed(true);
    }
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <GlassButton size="sm" variant="secondary" onPress={() => void add()}>
        {t('parent.calendar.add')}
      </GlassButton>
      {failed ? <Notice message={t('parent.calendar.addFailed')} /> : null}
    </View>
  );
}

import { useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { confirmEmergencyMobile, type EmergencyMessage } from '../../api/emergency';
import { ApiError, callAuthed } from '../../api/http';
import { colors, radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { refreshEmergencies, useEmergencies, useEmergencyText } from './useEmergencies';

/** F45 — an urgent message stays on top of every page until the person confirms it. */
export function EmergencyBanner() {
  const waiting = useEmergencies().filter((m) => !m.seen_at);
  const first = waiting[0];
  // The key clears an old error when an update takes its place.
  return first ? <Banner key={`${first.id}-${first.version}`} message={first} more={waiting.length - 1} /> : null;
}

function Banner({ message, more }: { message: EmergencyMessage; more: number }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { title, body, sent } = useEmergencyText()(message);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const color = message.state === 'clear' ? colors.successText : colors.errorText;

  async function confirm() {
    setBusy(true);
    setFailed(false);
    try {
      await callAuthed((token) => confirmEmergencyMobile(token, message));
    } catch (error) {
      // 404 and 409: it was updated or has ended, so the new state is shown instead.
      if (!(error instanceof ApiError) || ![404, 409].includes(error.status)) setFailed(true);
    }
    await refreshEmergencies();
    setBusy(false);
  }

  return (
    <View
      style={[styles.banner, { backgroundColor: color, paddingTop: insets.top + spacing.md }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
    >
      <Text style={styles.title}>{title}</Text>
      <ScrollView style={{ maxHeight: height * 0.4 }}>
        <Text style={styles.body}>{body}</Text>
      </ScrollView>
      <Text style={styles.small}>
        {sent}
        {more > 0 ? ` · ${t('emergency.more', { count: more })}` : ''}
      </Text>
      {failed ? <Text style={styles.small}>{t('emergency.error')}</Text> : null}
      <GlassPressable
        haptic="medium"
        onPress={() => void confirm()}
        disabled={busy}
        style={[styles.button, busy && styles.busy]}
        accessibilityRole="button"
        accessibilityLabel={t('emergency.confirm')}
      >
        <Text style={[styles.buttonLabel, { color }]}>{t('emergency.confirm')}</Text>
      </GlassPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100,
    elevation: 12,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.sm,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  title: { fontSize: typeScale.input, fontFamily: fonts.semibold, color: '#FFFFFF' },
  body: { fontSize: typeScale.input, lineHeight: 24, fontFamily: fonts.regular, color: '#FFFFFF' },
  small: { fontSize: typeScale.link, fontFamily: fonts.regular, color: '#FFFFFF' },
  button: {
    minHeight: touch.min,
    borderRadius: radius.lg,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  busy: { opacity: 0.6 },
  buttonLabel: { fontSize: typeScale.input, fontFamily: fonts.semibold },
});

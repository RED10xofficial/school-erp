import { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassPrimaryButton } from '../components/GlassPrimaryButton';
import { GlassSurface } from '../components/GlassSurface';
import type { TeacherAnnouncementCreateResult } from '../lib/api';
import { createTeacherAnnouncementMobile } from '../lib/api';
import { getSessionToken } from '../lib/session';
import { glassFieldStyles } from '../theme/glassFieldStyles';
import { colors, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type TeacherAnnounceComposeScreenProps = {
  onBack: () => void;
  onSent: () => void;
};

export function TeacherAnnounceComposeScreen({ onBack, onSent }: TeacherAnnounceComposeScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSend() {
    if (!title.trim() || !body.trim()) return;
    setSubmitting(true);
    const token = await getSessionToken();
    if (!token) {
      setSubmitting(false);
      Alert.alert(t('teacher.announce.error.send'));
      return;
    }
    const result = await createTeacherAnnouncementMobile(token, {
      title: title.trim(),
      body: body.trim(),
    });
    setSubmitting(false);
    if (result.status === 403) {
      Alert.alert(t('teacher.announce.notClassTeacher'));
      return;
    }
    if (!result.ok) {
      Alert.alert(t('teacher.announce.error.send'));
      return;
    }
    const payload = result.body as TeacherAnnouncementCreateResult;
    const lines = [
      t('teacher.announce.deliveredSummary', { count: payload.delivered_count }),
    ];
    if (payload.skipped_count > 0) {
      lines.push(t('teacher.announce.skippedSummary', { count: payload.skipped_count }));
    }
    Alert.alert(payload.announcement.title, lines.join('\n'), [
      { text: t('common.close'), onPress: onSent },
    ]);
  }

  const canSend = title.trim().length > 0 && body.trim().length > 0 && !submitting;

  return (
    <View style={styles.root}>
      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel={t('teacher.announce.back')}
        hitSlop={12}
        style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
      >
        <Text style={styles.back}>{t('teacher.announce.back')}</Text>
      </Pressable>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + spacing.xl }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>{t('teacher.announce.compose')}</Text>

        <View style={glassFieldStyles.group}>
          <Text style={glassFieldStyles.label}>{t('teacher.announce.fieldTitle')}</Text>
          <GlassSurface variant="field" liquid={false} style={glassFieldStyles.shell}>
            <TextInput
              value={title}
              onChangeText={setTitle}
              style={glassFieldStyles.input}
              placeholderTextColor={colors.fieldPlaceholder}
              accessibilityLabel={t('teacher.announce.fieldTitle')}
            />
          </GlassSurface>
        </View>

        <View style={glassFieldStyles.group}>
          <Text style={glassFieldStyles.label}>{t('teacher.announce.fieldBody')}</Text>
          <GlassSurface variant="field" liquid={false} style={[glassFieldStyles.shell, styles.bodyShell]}>
            <TextInput
              value={body}
              onChangeText={setBody}
              style={[glassFieldStyles.input, styles.bodyInput]}
              multiline
              textAlignVertical="top"
              placeholderTextColor={colors.fieldPlaceholder}
              accessibilityLabel={t('teacher.announce.fieldBody')}
            />
          </GlassSurface>
        </View>

        <GlassPrimaryButton onPress={() => void handleSend()} loading={submitting} disabled={!canSend}>
          {t('teacher.announce.send')}
        </GlassPrimaryButton>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: touch.comfort,
    minWidth: touch.min,
    justifyContent: 'center',
    zIndex: 2,
  },
  scroll: {
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  back: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryOnDark,
  },
  title: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  bodyShell: { minHeight: 160, alignItems: 'flex-start' },
  bodyInput: { minHeight: 120, paddingTop: spacing.sm },
});

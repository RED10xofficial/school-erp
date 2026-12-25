import { useState } from 'react';
import {
  Alert,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AttachmentsField } from '../../ui/files/AttachmentsField';
import { useAttachments } from '../../ui/files/useAttachments';
import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassSurface } from '../../ui/glass/GlassSurface';
import { createTeacherAnnouncementMobile } from '../../api/announcements';
import type { TeacherAnnouncementCreateResult } from '../../api/announcements';
import { getSessionToken } from '../../lib/session';
import { glassScrollInsets } from '../../theme/glassInsets';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type TeacherAnnounceComposeScreenProps = {
  onBack: () => void;
  onSent: () => void;
};

export function TeacherAnnounceComposeScreen({ onBack, onSent }: TeacherAnnounceComposeScreenProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const attachments = useAttachments();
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
      file_ids: attachments.files.map((file) => file.id),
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

  const canSend = title.trim().length > 0 && body.trim().length > 0 && !submitting && !attachments.adding;

  return (
    <View style={styles.root}>
      <GlassPressable
        haptic="light"
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel={t('teacher.announce.back')}
        style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
      >
        <Text style={styles.backLabel}>‹ {t('teacher.announce.back')}</Text>
      </GlassPressable>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={glassScrollInsets({ tabBar: true, logout: false })}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
      >
        <View style={styles.stack}>
          <Text style={styles.title}>{t('teacher.announce.compose')}</Text>

          <GlassCard style={styles.form}>
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{t('teacher.announce.fieldTitle')}</Text>
            <GlassSurface material="field" borderRadius={radius.lg}>
              <TextInput
                value={title}
                onChangeText={setTitle}
                style={styles.input}
                placeholderTextColor={colors.fieldPlaceholder}
                accessibilityLabel={t('teacher.announce.fieldTitle')}
              />
            </GlassSurface>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>{t('teacher.announce.fieldBody')}</Text>
            <GlassSurface
              material="field"
              borderRadius={radius.lg}
              style={styles.bodySurface}
            >
              <TextInput
                value={body}
                onChangeText={setBody}
                style={[styles.input, styles.bodyInput]}
                multiline
                textAlignVertical="top"
                placeholderTextColor={colors.fieldPlaceholder}
                accessibilityLabel={t('teacher.announce.fieldBody')}
              />
            </GlassSurface>
          </View>

          <AttachmentsField attachments={attachments} />

          <GlassButton onPress={() => void handleSend()} loading={submitting} disabled={!canSend}>
            {t('teacher.announce.send')}
          </GlassButton>
          </GlassCard>
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  root: { flex: 1 },
  scroll: { flex: 1 },
  stack: { gap: spacing.md },
  backRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: touch.min,
    justifyContent: 'center',
  },
  backLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.brandText,
  },
  title: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  form: { gap: spacing.lg, padding: spacing.lg },
  fieldGroup: { gap: spacing.sm },
  label: {
    fontFamily: fonts.semibold,
    color: colors.brandText,
    fontSize: typeScale.link,
  },
  input: {
    flex: 1,
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    minHeight: touch.comfort,
  },
  bodySurface: { minHeight: 160 },
  bodyInput: {
    minHeight: 120,
    paddingTop: spacing.md,
  },
}));

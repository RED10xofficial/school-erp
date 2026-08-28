import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassPanel } from './GlassPanel';
import { GlassPressable } from './GlassPressable';
import type { ChatTarget } from '../lib/api';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ClassTeacherChatCardProps = {
  target: ChatTarget;
  busy: boolean;
  onStart: () => void;
};

export function ClassTeacherChatCard({ target, busy, onStart }: ClassTeacherChatCardProps) {
  const { t } = useTranslation();
  const label = `${target.teacher_name} · ${target.subject_name}`;

  return (
    <View style={styles.classSection}>
      <Text style={styles.subsection}>{t('parent.chat.classTeacher')}</Text>
      <GlassPanel style={styles.classCard}>
        <GlassPressable
          haptic="light"
          onPress={onStart}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={label}
        >
          <View style={styles.rolePill}>
            <Text style={styles.rolePillText}>{t('parent.chat.classTeacherRole')}</Text>
          </View>
          <Text style={styles.classTeacherName}>{target.teacher_name}</Text>
          <Text style={styles.classSubjectLine}>
            {t('parent.chat.classTeacherSubject', { subject: target.subject_name })}
          </Text>
          <Text style={styles.classTeacherHint}>
            {t('parent.chat.classTeacherHint', { subject: target.subject_name })}
          </Text>
          <View style={styles.classCardFooter}>
            {busy ? (
              <ActivityIndicator size="small" color={colors.primaryBrand} />
            ) : (
              <Text style={styles.chatActionText}>{t('parent.chat.startAction')}</Text>
            )}
          </View>
        </GlassPressable>
      </GlassPanel>
    </View>
  );
}

type SubjectTeacherListProps = {
  targets: ChatTarget[];
  busySubjectId: string | null;
  onStart: (target: ChatTarget) => void;
};

export function SubjectTeacherList({ targets, busySubjectId, onStart }: SubjectTeacherListProps) {
  const { t } = useTranslation();
  if (targets.length === 0) return null;

  return (
    <View style={styles.subjectSection}>
      <Text style={styles.subsection}>{t('parent.chat.subjectTeachers')}</Text>
      <View style={styles.subjectCardGroup}>
        {targets.map((target) => (
          <GlassPanel key={target.subject_id} style={styles.subjectCard}>
            <GlassPressable
              haptic="light"
              onPress={() => onStart(target)}
              disabled={busySubjectId === target.subject_id}
              accessibilityRole="button"
              accessibilityLabel={targetLabel(target)}
              style={styles.subjectPress}
            >
              <View style={styles.subjectCardBody}>
                <Text style={styles.subjectTeacherName}>{target.teacher_name}</Text>
                <Text style={styles.subjectLabel}>
                  {t('parent.chat.teachesSubject', { subject: target.subject_name })}
                </Text>
              </View>
              {busySubjectId === target.subject_id ? (
                <ActivityIndicator size="small" color={colors.primaryBrand} />
              ) : (
                <Text style={styles.chatActionText}>{t('parent.chat.startAction')}</Text>
              )}
            </GlassPressable>
          </GlassPanel>
        ))}
      </View>
    </View>
  );
}

function targetLabel(target: ChatTarget) {
  return `${target.teacher_name} · ${target.subject_name}`;
}

const styles = StyleSheet.create({
  classSection: { gap: spacing.sm },
  classCard: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  rolePill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primaryBrand,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 4,
  },
  rolePillText: {
    fontSize: typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.primaryForeground,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  classTeacherName: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  classSubjectLine: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
  },
  classTeacherHint: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  classCardFooter: {
    marginTop: spacing.sm,
    alignItems: 'flex-end',
    minHeight: touch.min,
    justifyContent: 'center',
  },
  subjectSection: { gap: spacing.sm, marginTop: spacing.sm },
  subsection: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  subjectCardGroup: { gap: spacing.sm },
  subjectCard: {
    minHeight: touch.comfort,
  },
  subjectPress: {
    minHeight: touch.comfort,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  subjectCardBody: { flex: 1, gap: 2 },
  subjectTeacherName: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  subjectLabel: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  chatActionText: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
  },
});

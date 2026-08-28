import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { UserIcon } from './AuthIcons';
import { GlassPanel } from './GlassPanel';
import { GlassPressable } from './GlassPressable';
import { BookIcon, ChatTabIcon } from './TabIcons';
import type { ChatTarget } from '../lib/api';
import { colors, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type TeacherRowProps = {
  target: ChatTarget;
  busy: boolean;
  onStart: () => void;
  highlighted?: boolean;
};

function TeacherChatRow({ target, busy, onStart, highlighted = false }: TeacherRowProps) {
  const { t } = useTranslation();
  const label = targetLabel(target);
  const iconColor = highlighted ? colors.primaryBrand : colors.textMuted;
  const nameColor = highlighted ? colors.primaryBrand : colors.text;

  return (
    <GlassPanel style={highlighted ? styles.classCard : styles.card}>
      <GlassPressable
        haptic="light"
        onPress={onStart}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${t('parent.chat.startAction')}`}
        style={styles.press}
      >
        <View style={styles.leadIcon}>
          <UserIcon color={iconColor} size={20} />
        </View>
        <View style={styles.copy}>
          <Text style={[styles.teacherName, { color: nameColor }]}>{target.teacher_name}</Text>
          <View style={styles.subjectRow}>
            <BookIcon color={colors.textMuted} size={14} />
            <Text style={styles.subjectName}>{target.subject_name}</Text>
          </View>
        </View>
        {busy ? (
          <ActivityIndicator size="small" color={colors.primaryBrand} />
        ) : (
          <View style={styles.actionIcon}>
            <ChatTabIcon color={colors.primaryBrand} size={22} />
          </View>
        )}
      </GlassPressable>
    </GlassPanel>
  );
}

type ClassTeacherChatCardProps = {
  target: ChatTarget;
  busy: boolean;
  onStart: () => void;
};

export function ClassTeacherChatCard({ target, busy, onStart }: ClassTeacherChatCardProps) {
  return <TeacherChatRow target={target} busy={busy} onStart={onStart} highlighted />;
}

type SubjectTeacherListProps = {
  targets: ChatTarget[];
  busySubjectId: string | null;
  onStart: (target: ChatTarget) => void;
};

export function SubjectTeacherList({ targets, busySubjectId, onStart }: SubjectTeacherListProps) {
  if (targets.length === 0) return null;

  return (
    <View style={styles.list}>
      {targets.map((target) => (
        <TeacherChatRow
          key={target.subject_id}
          target={target}
          busy={busySubjectId === target.subject_id}
          onStart={() => onStart(target)}
        />
      ))}
    </View>
  );
}

function targetLabel(target: ChatTarget) {
  return `${target.teacher_name} · ${target.subject_name}`;
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  classCard: {
    minHeight: touch.comfort,
    borderLeftWidth: 3,
    borderLeftColor: colors.primaryBrand,
    backgroundColor: colors.primaryMuted,
  },
  card: {
    minHeight: touch.comfort,
  },
  press: {
    minHeight: touch.comfort,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  leadIcon: {
    width: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  teacherName: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
  },
  subjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  subjectName: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  actionIcon: {
    width: touch.min,
    height: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

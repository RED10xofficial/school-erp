import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ChildAvatarMark } from './ChildAvatarTile';
import { GlassPressable } from './GlassPressable';
import { GlassSurface } from './GlassSurface';
import type { LinkedChildSummary } from '../lib/api';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ChildSwitcherChipProps = {
  child: LinkedChildSummary | null;
  multiChild: boolean;
  onPress: () => void;
};

function ChipBody({ child, interactive }: { child: LinkedChildSummary; interactive: boolean }) {
  const label = `${child.display_name} · ${child.class_name}`;
  return (
    <>
      <ChildAvatarMark child={child} />
      <Text style={styles.chipText} numberOfLines={1}>
        {label}
      </Text>
      {interactive ? <Text style={styles.chevron}>▾</Text> : null}
    </>
  );
}

export function ChildSwitcherChip({ child, multiChild, onPress }: ChildSwitcherChipProps) {
  const { t } = useTranslation();
  if (!child) return null;

  if (!multiChild) {
    return (
      <GlassSurface variant="chip" liquid style={styles.chipShell} borderRadius={radius.md}>
        <View style={styles.chipInner} accessibilityRole="text">
          <ChipBody child={child} interactive={false} />
        </View>
      </GlassSurface>
    );
  }

  return (
    <GlassPressable
      haptic="selection"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('parent.switch.title')}
    >
      {({ pressed }) => (
        <GlassSurface
          variant="chip"
          liquid
          style={[styles.chipShell, pressed && styles.chipPressed]}
          borderRadius={radius.md}
        >
          <View style={styles.chipInner}>
            <ChipBody child={child} interactive />
          </View>
        </GlassSurface>
      )}
    </GlassPressable>
  );
}

const styles = StyleSheet.create({
  chipShell: {
    maxWidth: '70%',
  },
  chipInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touch.min,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  chipPressed: {
    opacity: 0.94,
  },
  chipText: {
    flexShrink: 1,
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  chevron: {
    fontSize: typeScale.link,
    color: colors.primaryOnDark,
  },
});

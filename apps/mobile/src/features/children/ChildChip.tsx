import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { LinkedChildSummary } from '../../api/parent';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassBackdrop } from '../../ui/glass/GlassBackdrop';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { SwitchChildIcon } from '../../ui/icons/TabIcons';

type ChildChipProps = {
  child: LinkedChildSummary;
  /** Present only when the parent has more than one linked child. */
  onSwitch?: () => void;
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** Active child context: avatar initials, name and class. Opens the picker when switchable. */
export function ChildChip({ child, onSwitch }: ChildChipProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useAppTheme();
  const classLine = `${child.class_name} ${child.division_name}`.trim();

  const body = (
    <View style={styles.chip}>
      <GlassBackdrop material="chip" />
      <View style={styles.avatar}>
        <Text style={styles.initials}>{initials(child.display_name)}</Text>
      </View>
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>
          {child.display_name}
        </Text>
        {classLine ? (
          <Text style={styles.classLine} numberOfLines={1}>
            {classLine}
          </Text>
        ) : null}
      </View>
      {onSwitch ? <SwitchChildIcon color={colors.primaryAccent} size={18} /> : null}
    </View>
  );

  if (!onSwitch) return body;

  return (
    <GlassPressable
      onPress={onSwitch}
      haptic="selection"
      accessibilityRole="button"
      accessibilityLabel={`${child.display_name}, ${t('parent.switch.title')}`}
    >
      {body}
    </GlassPressable>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touch.min + 4,
    paddingLeft: 4,
    paddingRight: 12,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: glass.edgeBorder,
    overflow: 'hidden',
    alignSelf: 'flex-start',
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.primaryAccent },
  text: { flexShrink: 1 },
  name: { fontSize: typeScale.body, fontFamily: fonts.semibold, color: colors.text },
  classLine: { fontSize: typeScale.caption, fontFamily: fonts.regular, color: colors.textMuted },
}));

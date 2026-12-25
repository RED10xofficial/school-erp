import { ScrollView, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { INBOX_KINDS, type InboxFilter } from '../../api/inbox';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../../ui/glass/GlassPressable';

/** Which kind of message to show. Scrolls sideways: there are more than fit on a phone. */
export function KindChips({ value, onChange }: { value: InboxFilter; onChange: (kind: InboxFilter) => void }) {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityRole="tablist"
    >
      {(['all', ...INBOX_KINDS] as const).map((kind) => {
        const selected = kind === value;
        return (
          <GlassPressable
            key={kind}
            haptic="selection"
            onPress={() => onChange(kind)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={t(`parent.inbox.kind.${kind}`)}
            style={[styles.chip, selected && styles.selected]}
          >
            <Text style={[styles.label, selected && styles.labelSelected]}>{t(`parent.inbox.kind.${kind}`)}</Text>
          </GlassPressable>
        );
      })}
    </ScrollView>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  row: { gap: spacing.sm, paddingVertical: 2 },
  chip: {
    minHeight: touch.min,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
    backgroundColor: glass.fieldFill,
  },
  selected: { borderColor: colors.primaryAccent, backgroundColor: colors.primaryAccent },
  label: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.text },
  labelSelected: { color: colors.surfaceElevated },
}));

import { Children, Fragment, type ReactNode } from 'react';
import { View } from 'react-native';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing } from '../../theme/tokens';
import { GlassCard } from '../glass/GlassCard';

/** Inset-grouped list: one glass card, rows divided by hairlines aligned to the text column. */
export function ListGroup({ children, inset = true }: { children: ReactNode; inset?: boolean }) {
  const styles = useStyles();
  const rows = Children.toArray(children).filter(Boolean);

  return (
    <GlassCard>
      {rows.map((row, index) => (
        <Fragment key={index}>
          {index > 0 ? <View style={[styles.divider, inset && styles.dividerInset]} /> : null}
          {row}
        </Fragment>
      ))}
    </GlassCard>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  divider: { height: 1, backgroundColor: colors.border, opacity: 0.7, marginLeft: spacing.md },
  dividerInset: { marginLeft: spacing.md + 36 + spacing.md },
}));

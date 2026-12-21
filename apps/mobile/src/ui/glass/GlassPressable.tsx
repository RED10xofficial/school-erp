import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { tactileImpact, tactilePressStyle, tactileSelection } from '../../theme/tactile';

export type Haptic = 'light' | 'medium' | 'selection' | 'none';

type GlassPressableProps = Omit<PressableProps, 'children' | 'style'> & {
  children: ReactNode | ((state: { pressed: boolean }) => ReactNode);
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  /** Fired on press-in; `selection` suits tabs and toggles. */
  haptic?: Haptic;
};

function fireHaptic(haptic: Haptic) {
  if (haptic === 'selection') void tactileSelection();
  else if (haptic !== 'none') void tactileImpact(haptic);
}

/** Pressable with tactile scale/opacity feedback (skipped under Reduce Motion). */
export function GlassPressable({ children, style, haptic = 'light', onPressIn, ...rest }: GlassPressableProps) {
  return (
    <Pressable
      unstable_pressDelay={64}
      {...rest}
      onPressIn={(event) => {
        fireHaptic(haptic);
        onPressIn?.(event);
      }}
      style={(state) => [typeof style === 'function' ? style(state) : style, tactilePressStyle(state.pressed)]}
    >
      {children}
    </Pressable>
  );
}

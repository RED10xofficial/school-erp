import type { ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import {
  tactileImpact,
  tactilePressStyle,
  tactileSelection,
} from '../theme/tactile';

type GlassPressableProps = Omit<PressableProps, 'children' | 'style'> & {
  children: ReactNode | ((state: { pressed: boolean }) => ReactNode);
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  /** Haptic on press-in; use `selection` for tabs/toggles. */
  haptic?: 'light' | 'medium' | 'selection' | 'none';
};

export function GlassPressable({
  children,
  style,
  haptic = 'light',
  onPressIn,
  ...rest
}: GlassPressableProps) {
  return (
    <Pressable
      {...rest}
      unstable_pressDelay={rest.unstable_pressDelay ?? 64}
      onPressIn={(e) => {
        if (haptic === 'light') void tactileImpact('light');
        else if (haptic === 'medium') void tactileImpact('medium');
        else if (haptic === 'selection') void tactileSelection();
        onPressIn?.(e);
      }}
      style={(state) => {
        const base = typeof style === 'function' ? style(state) : style;
        return [base, tactilePressStyle(state.pressed)];
      }}
    >
      {children}
    </Pressable>
  );
}

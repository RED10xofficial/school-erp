import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import type { ReactElement } from 'react';

import { GlassBackground } from '../ui/glass/GlassBackground';

/** Screens draw their own glass headers; the stack only provides native transitions and gestures. */
export const stackScreenOptions: NativeStackNavigationOptions = {
  headerShown: false,
  animation: 'slide_from_right',
  contentStyle: { backgroundColor: 'transparent' },
};

/** Every stack screen sits on the ambient wash so its glass has something to refract. */
export function glassScreenLayout({ children }: { children: ReactElement }) {
  return <GlassBackground>{children}</GlassBackground>;
}

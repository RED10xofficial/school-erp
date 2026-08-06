import type { ReactNode } from 'react';

import { LiquidGlassAmbientBackground } from './LiquidGlassAmbientBackground';

type MobileAmbientBackgroundProps = {
  children: ReactNode;
};

/** Shared shell wash — light cream + teal blobs (rev 3). */
export function MobileAmbientBackground({ children }: MobileAmbientBackgroundProps) {
  return <LiquidGlassAmbientBackground>{children}</LiquidGlassAmbientBackground>;
}

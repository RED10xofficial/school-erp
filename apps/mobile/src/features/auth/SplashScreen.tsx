import type { SplashWelcomeScreenProps } from './MobileSplashWelcomeScreen';
import { MobileSplashWelcomeScreen } from './MobileSplashWelcomeScreen';

/** Branded splash — same pixel layout as welcome; CTA advances to login. */
export function SplashScreen({ onContinue }: SplashWelcomeScreenProps) {
  return <MobileSplashWelcomeScreen onContinue={onContinue} />;
}

export type { SplashWelcomeScreenProps };

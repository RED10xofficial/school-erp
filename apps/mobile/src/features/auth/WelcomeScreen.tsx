import type { SplashWelcomeScreenProps } from './MobileSplashWelcomeScreen';
import { MobileSplashWelcomeScreen } from './MobileSplashWelcomeScreen';

/** Welcome — identical to splash (post-logout re-entry). */
export function WelcomeScreen({ onContinue }: SplashWelcomeScreenProps) {
  return <MobileSplashWelcomeScreen onContinue={onContinue} />;
}

export type { SplashWelcomeScreenProps };

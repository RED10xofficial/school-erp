import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as tokens from '../../theme/tokens';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readScreen(fileName: string) {
  return readFileSync(path.join(__dirname, fileName), 'utf8');
}

describe('F22 — liquid-glass splash + welcome + login (AC 1–3)', () => {
  it('exposes light-glass tokens (P001)', () => {
    expect(tokens.colors.primaryAccent).toBe('#00756E');
    expect(tokens.colors.surfaceWarm).toBe('#F7F4EF');

    expect(tokens.glassLight).toBeDefined();
    expect(tokens.glassLight.chromeBorder).toBe('rgba(0, 117, 110, 0.12)');
    expect(tokens.glassLight.sheetFill).toBe('rgba(255, 255, 255, 0.62)');
  });

  it('SplashScreen uses shared splash welcome layout with Get started CTA', () => {
    const source = readScreen('SplashScreen.tsx');
    expect(source).toContain('MobileSplashWelcomeScreen');
    const shared = readScreen('MobileSplashWelcomeScreen.tsx');
    expect(shared).toContain('LiquidGlassSplashBase');
    expect(shared).toContain('ClassSyncMark');
    expect(shared).toContain('auth.mobile.wordmark');
    expect(shared).toContain('<GlassButton');
    expect(shared.indexOf('<GlassButton')).toBeLessThan(shared.indexOf('<SplashKids'));
  });

  it('WelcomeScreen reuses splash welcome layout', () => {
    const source = readScreen('WelcomeScreen.tsx');
    expect(source).toContain('MobileSplashWelcomeScreen');
  });

  it('LiquidGlassSplashBase hero has dual rim glow', () => {
    const base = readFileSync(path.join(__dirname, '..', '..', 'ui', 'brand', 'LiquidGlassSplashBase.tsx'), 'utf8');
    expect(base).toContain('glowHaloOuter');
    expect(base).toContain('glowHalo');
  });

  it('LoginScreen uses splash base + form + show-password + language switcher', () => {
    const source = readScreen('LoginScreen.tsx');
    expect(source).toContain('LiquidGlassSplashBase');
    expect(source).toContain('lift="form"');
    expect(source).toContain('showLanguageSwitcher');
    expect(source).toContain('auth.login.identifier');
    expect(source).toContain('auth.login.password');
    expect(source).toContain('auth.password.show');
    expect(source).toContain('auth.login.forgot');
    expect(source).toContain('auth.login.submit');
    expect(source).toContain('accessibilityRole="checkbox"');
  });

  it('ParentSwitchScreen uses splash base + child picker carousel + light tiles', () => {
    const source = readFileSync(path.join(__dirname, '..', 'children', 'ParentSwitchScreen.tsx'), 'utf8');
    const carousel = readFileSync(
      path.join(__dirname, '..', 'children', 'ChildSelectCarousel.tsx'),
      'utf8',
    );
    expect(source).toContain('LiquidGlassSplashBase');
    expect(source).toContain('parent.switch.title');
    expect(source).toContain('ChildSelectCarousel');
    expect(carousel).toContain('ChildPickerCard');
    expect(source).not.toContain('classSyncHeroSource');
    expect(source).not.toContain('SwitchHero');
  });

  it('App sets StatusBar for light surfaces on splash/login (auth stack)', () => {
    const appSource = readFileSync(path.join(__dirname, '..', '..', '..', 'App.tsx'), 'utf8');
    const authStack = readFileSync(path.join(__dirname, '..', '..', 'navigation', 'AuthNavigator.tsx'), 'utf8');

    expect(appSource).toContain("status === 'signedOut' ? 'dark'");
    expect(appSource).toContain('<StatusBar style={statusBarStyle} />');
    expect(authStack.indexOf('name="Splash"')).toBeLessThan(authStack.indexOf('name="Login"'));
  });
});

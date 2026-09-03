import './src/i18n';
import { useCallback, useEffect, useState } from 'react';
import {
  IBMPlexSans_400Regular,
  IBMPlexSans_600SemiBold,
  useFonts,
} from '@expo-google-fonts/ibm-plex-sans';
import { StatusBar } from 'expo-status-bar';
import * as ExpoSplashScreen from 'expo-splash-screen';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import {
  getMeMobile,
  logoutMobile,
  type ActiveMode,
  type MeUser,
} from './src/lib/api';
import { clearSessionToken, getSessionToken } from './src/lib/session';
import { ForgotPasswordScreen } from './src/screens/ForgotPasswordScreen';
import { TeacherShell } from './src/screens/TeacherShell';
import { LoginScreen } from './src/screens/LoginScreen';
import { ModeSelectScreen } from './src/screens/ModeSelectScreen';
import { ParentShell } from './src/screens/ParentShell';
import { ResetPasswordScreen } from './src/screens/ResetPasswordScreen';
import { SplashScreen as AppSplashScreen } from './src/screens/SplashScreen';
import { WelcomeScreen } from './src/screens/WelcomeScreen';
import { ClassSyncHeroImage } from './src/components/ClassSyncHeroImage';
import { GlassShellFrame } from './src/components/GlassShellFrame';
import { MobileAmbientBackground } from './src/components/MobileAmbientBackground';
import { preloadLiquidGlassArt } from './src/assets/preload';
import { colors, spacing } from './src/theme/tokens';
import { ThemeProvider, useAppTheme } from './src/theme/ThemeProvider';
import { glassScrollInsets } from './src/theme/glassInsets';
import { fonts } from './src/theme/typography';

type AuthFlow = 'splash' | 'welcome' | 'login' | 'forgot' | 'reset';

type SessionState = {
  user: MeUser;
  requiresModeSelection: boolean;
  availableModes: ActiveMode[];
};

ExpoSplashScreen.preventAutoHideAsync().catch(() => {});

const BOOTSTRAP_MS = 10_000;

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppRoot />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function AppRoot() {
  const { t } = useTranslation();
  const { statusBarStyle: shellStatusBar } = useAppTheme();
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexSans_400Regular,
    IBMPlexSans_600SemiBold,
  });
  const fontsReady = fontsLoaded || !!fontError;
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<SessionState | null>(null);
  const [authFlow, setAuthFlow] = useState<AuthFlow>('splash');
  const resetToken = '';

  const bootstrap = useCallback(async () => {
    const token = await getSessionToken();
    if (!token) {
      setSession(null);
      return;
    }
    const result = await getMeMobile(token);
    if (result.ok && result.body.user) {
      setSession({
        user: result.body.user,
        requiresModeSelection: result.body.requires_mode_selection ?? false,
        availableModes: result.body.available_modes ?? [],
      });
    } else {
      await clearSessionToken();
      setSession(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const cap = setTimeout(() => {
      if (!cancelled) setReady(true);
    }, BOOTSTRAP_MS);

    Promise.all([bootstrap(), preloadLiquidGlassArt()])
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          clearTimeout(cap);
          setReady(true);
        }
      });

    return () => {
      cancelled = true;
      clearTimeout(cap);
    };
  }, [bootstrap]);

  useEffect(() => {
    if (fontsReady && ready) {
      ExpoSplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsReady, ready]);

  const finishBrandedSplash = useCallback(() => setAuthFlow('login'), []);

  async function handleLogout() {
    const token = await getSessionToken();
    if (token) await logoutMobile(token);
    await clearSessionToken();
    setSession(null);
    setAuthFlow('splash');
  }

  if (!fontsReady) {
    return (
      <View style={styles.boot}>
        <ClassSyncHeroImage />
        <StatusBar style="light" />
      </View>
    );
  }

  if (!ready) {
    return (
      <View style={styles.boot}>
        <ClassSyncHeroImage />
        <StatusBar style="light" />
      </View>
    );
  }

  const user = session?.user ?? null;
  const needsMode = session?.requiresModeSelection ?? false;

  if (user && needsMode) {
    return (
      <View style={styles.app}>
        <MobileAmbientBackground>
          <GlassShellFrame
            header={
              <View style={styles.header}>
                <Text style={styles.headerTitle}>{t('app.name')}</Text>
              </View>
            }
          >
            <View style={styles.content}>
              <ModeSelectScreen availableModes={session!.availableModes} onSuccess={bootstrap} />
            </View>
          </GlassShellFrame>
        </MobileAmbientBackground>
        <StatusBar style={shellStatusBar} />
      </View>
    );
  }

  if (user) {
    const isParent = user.active_mode === 'LinkedContact';
    return (
      <View style={styles.app}>
        {isParent ? (
          <ParentShell
            user={user}
            onLogout={handleLogout}
            onSessionRefresh={bootstrap}
          />
        ) : (
          <TeacherShell user={user} onLogout={handleLogout} />
        )}
        <StatusBar style={shellStatusBar} />
      </View>
    );
  }

  let screen = null;
  if (authFlow === 'splash') {
    screen = <AppSplashScreen onContinue={finishBrandedSplash} />;
  } else if (authFlow === 'welcome') {
    screen = <WelcomeScreen onContinue={() => setAuthFlow('login')} />;
  } else if (authFlow === 'login') {
    screen = (
      <LoginScreen onSuccess={bootstrap} onForgot={() => setAuthFlow('forgot')} />
    );
  } else if (authFlow === 'forgot') {
    screen = <ForgotPasswordScreen onBack={() => setAuthFlow('login')} />;
  } else {
    screen = <ResetPasswordScreen token={resetToken} onBack={() => setAuthFlow('login')} />;
  }

  const statusBarStyle =
    authFlow === 'splash' ||
    authFlow === 'welcome' ||
    authFlow === 'login' ||
    authFlow === 'forgot' ||
    authFlow === 'reset'
      ? 'dark'
      : 'light';

  return (
    <View style={styles.authRoot}>
      {screen}
      <StatusBar style={statusBarStyle} />
    </View>
  );
}

const styles = StyleSheet.create({
  authRoot: { flex: 1, backgroundColor: colors.surfaceWarm },
  boot: {
    flex: 1,
  },
  app: { flex: 1 },
  header: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  content: { flex: 1, ...glassScrollInsets({ tabBar: false, logout: false }) },
});

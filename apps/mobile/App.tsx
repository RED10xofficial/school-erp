import './src/i18n';
import { useCallback, useEffect, useState } from 'react';
import {
  IBMPlexMono_400Regular,
  IBMPlexMono_600SemiBold,
  useFonts,
} from '@expo-google-fonts/ibm-plex-mono';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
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
import { SplashScreen } from './src/screens/SplashScreen';
import { WelcomeScreen } from './src/screens/WelcomeScreen';
import { GlassShellFrame } from './src/components/GlassShellFrame';
import { MobileAmbientBackground } from './src/components/MobileAmbientBackground';
import { colors, spacing } from './src/theme/tokens';
import { glassScrollInsets } from './src/theme/glassInsets';
import { fonts } from './src/theme/typography';

type AuthFlow = 'splash' | 'welcome' | 'login' | 'forgot' | 'reset';

type SessionState = {
  user: MeUser;
  requiresModeSelection: boolean;
  availableModes: ActiveMode[];
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AppRoot />
    </SafeAreaProvider>
  );
}

function AppRoot() {
  const { t } = useTranslation();
  const [fontsLoaded] = useFonts({
    IBMPlexMono_400Regular,
    IBMPlexMono_600SemiBold,
  });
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
    bootstrap().finally(() => setReady(true));
  }, [bootstrap]);

  async function handleLogout() {
    const token = await getSessionToken();
    if (token) await logoutMobile(token);
    await clearSessionToken();
    setSession(null);
    setAuthFlow('login');
  }

  if (!ready || !fontsLoaded) {
    return (
      <SafeAreaView style={styles.boot}>
        <ActivityIndicator color={colors.primaryForeground} size="large" />
        <Text style={styles.bootText}>{t('auth.loading')}</Text>
        <StatusBar style="light" />
      </SafeAreaView>
    );
  }

  const user = session?.user ?? null;
  const needsMode = session?.requiresModeSelection ?? false;

  if (user && needsMode) {
    return (
      <SafeAreaView style={styles.app} edges={['top', 'bottom']}>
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
        <StatusBar style="dark" />
      </SafeAreaView>
    );
  }

  if (user) {
    const isParent = user.active_mode === 'LinkedContact';
    return (
      <SafeAreaView style={styles.app} edges={['top', 'bottom']}>
        {isParent ? (
          <ParentShell
            user={user}
            onLogout={handleLogout}
            onSessionRefresh={bootstrap}
          />
        ) : (
          <TeacherShell user={user} onLogout={handleLogout} />
        )}
        <StatusBar style="dark" />
      </SafeAreaView>
    );
  }

  let screen = null;
  if (authFlow === 'splash') {
    screen = <SplashScreen onFinish={() => setAuthFlow('welcome')} />;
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

  return (
    <View style={styles.authRoot}>
      {screen}
      <StatusBar style="light" />
    </View>
  );
}

const styles = StyleSheet.create({
  authRoot: { flex: 1, backgroundColor: colors.primary },
  boot: {
    flex: 1,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  bootText: {
    fontSize: 14,
    fontFamily: fonts.regular,
    color: colors.primaryForeground,
    opacity: 0.9,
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

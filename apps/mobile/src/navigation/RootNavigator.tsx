import { DarkTheme, DefaultTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { useMemo } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';

import { EmergencyBanner } from '../features/emergency/EmergencyBanner';
import { useJoinLink } from '../features/join/useJoinLink';
import { useSession } from '../providers/SessionProvider';
import { useAppTheme } from '../theme/ThemeProvider';
import { GlassBackground } from '../ui/glass/GlassBackground';
import { AuthNavigator } from './AuthNavigator';
import { ModeSelectGate } from './ModeSelectGate';
import { ParentNavigator } from './ParentNavigator';
import { TeacherNavigator } from './TeacherNavigator';

export function RootNavigator() {
  const { appearance, colors } = useAppTheme();

  const theme = useMemo<Theme>(() => {
    const base = appearance === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.primaryAccent,
        background: colors.surfaceWarm,
        card: colors.surfaceWarm,
        text: colors.text,
        border: colors.border,
      },
    };
  }, [appearance, colors]);

  return (
    <NavigationContainer theme={theme}>
      <SessionSwitch />
    </NavigationContainer>
  );
}

function SessionSwitch() {
  const session = useSession();

  if (session.status === 'loading') return <GlassBackground />;
  if (session.status === 'signedOut') return <AuthNavigator />;
  if (session.requiresModeSelection) return <ModeSelectGate availableModes={session.availableModes} />;
  return (
    <>
      {session.user.active_mode === 'LinkedContact' ? <ParentNavigator /> : <TeacherNavigator />}
      <EmergencyBanner />
      <JoinWhileSignedIn name={session.user.display_name} />
    </>
  );
}

/** A slip is for another account, or already used: never swap accounts without asking (F50). */
function JoinWhileSignedIn({ name }: { name: string }) {
  const { t } = useTranslation();
  useJoinLink(() =>
    Alert.alert(t('join.signedIn.title'), t('join.signedIn.body', { name }), [{ text: t('join.signedIn.ok') }]),
  );
  return null;
}

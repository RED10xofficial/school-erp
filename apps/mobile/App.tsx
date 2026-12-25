import './src/i18n';
import {
  IBMPlexSans_400Regular,
  IBMPlexSans_600SemiBold,
  useFonts,
} from '@expo-google-fonts/ibm-plex-sans';
import { QueryClientProvider } from '@tanstack/react-query';
import * as ExpoSplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { bindQueryFocus, queryClient } from './src/api/query-client';
import { preloadLiquidGlassArt } from './src/assets/preload';
import { clearOpenedFiles } from './src/lib/opened-files';
import { RootNavigator } from './src/navigation/RootNavigator';
import { SessionProvider, useSession } from './src/providers/SessionProvider';
import { ThemeProvider, useAppTheme } from './src/theme/ThemeProvider';

ExpoSplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  useEffect(bindQueryFocus, []);
  useEffect(clearOpenedFiles, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <SessionProvider>
            <AppRoot />
          </SessionProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function AppRoot() {
  const { statusBarStyle: themedStatusBar } = useAppTheme();
  const { status } = useSession();
  // Auth screens are light-only artwork, so they always need dark status-bar icons.
  const statusBarStyle = status === 'signedOut' ? 'dark' : themedStatusBar;
  const [fontsLoaded, fontError] = useFonts({ IBMPlexSans_400Regular, IBMPlexSans_600SemiBold });
  const [artReady, setArtReady] = useState(false);

  const fontsReady = fontsLoaded || !!fontError;
  const ready = fontsReady && artReady && status !== 'loading';

  useEffect(() => {
    preloadLiquidGlassArt()
      .catch(() => {})
      .finally(() => setArtReady(true));
  }, []);

  useEffect(() => {
    if (ready) ExpoSplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // The native splash stays up until fonts, art and the session are resolved.
  if (!ready) return null;

  return (
    <>
      <RootNavigator />
      <StatusBar style={statusBarStyle} />
    </>
  );
}

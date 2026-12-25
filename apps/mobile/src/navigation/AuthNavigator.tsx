import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useSession } from '../providers/SessionProvider';
import { ForgotPasswordScreen } from '../features/auth/ForgotPasswordScreen';
import { LoginScreen } from '../features/auth/LoginScreen';
import { ResetPasswordScreen } from '../features/auth/ResetPasswordScreen';
import { GUEST_HELP } from '../features/help/help-topics';
import { HelpScreen } from '../features/help/HelpScreen';
import { JoinScanScreen } from '../features/join/JoinScanScreen';
import { JoinScreen } from '../features/join/JoinScreen';
import { useJoinLink } from '../features/join/useJoinLink';
import { SplashScreen } from '../features/auth/SplashScreen';
import { LightThemeScope } from '../theme/ThemeProvider';
import { glassScreenLayout } from './stack-options';
import type { AuthScreenProps, AuthStackParamList } from './types';

const Stack = createNativeStackNavigator<AuthStackParamList>();

export function AuthNavigator() {
  return (
    <LightThemeScope>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade' }}>
        <Stack.Screen name="Splash" component={SplashRoute} />
        <Stack.Screen name="Login" component={LoginRoute} options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="ForgotPassword" component={ForgotPasswordRoute} options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="ResetPassword" component={ResetPasswordRoute} options={{ animation: 'slide_from_right' }} />
        <Stack.Group screenOptions={{ animation: 'slide_from_right' }} screenLayout={glassScreenLayout}>
          <Stack.Screen name="Join" component={JoinRoute} />
          <Stack.Screen name="JoinScan" component={JoinScanRoute} />
          <Stack.Screen name="Help" component={HelpRoute} />
        </Stack.Group>
      </Stack.Navigator>
    </LightThemeScope>
  );
}

function SplashRoute({ navigation }: AuthScreenProps<'Splash'>) {
  useJoinLink((code) =>
    navigation.reset({ index: 1, routes: [{ name: 'Login' }, { name: 'Join', params: { code } }] }),
  );
  return <SplashScreen onContinue={() => navigation.replace('Login')} />;
}

function LoginRoute({ navigation }: AuthScreenProps<'Login'>) {
  const { refresh } = useSession();
  // Stays mounted below the other pages, so a slip scanned from any of them opens here.
  useJoinLink((code) => navigation.navigate('Join', { code }));
  return (
    <LoginScreen
      onSuccess={refresh}
      onForgot={() => navigation.navigate('ForgotPassword')}
      onJoin={() => navigation.navigate('Join')}
      onHelp={() => navigation.navigate('Help')}
    />
  );
}

function JoinRoute({ navigation, route }: AuthScreenProps<'Join'>) {
  const { refresh } = useSession();
  const code = route.params?.code ?? '';
  return (
    <JoinScreen
      key={code}
      code={code}
      onScan={() => navigation.navigate('JoinScan')}
      onBack={() => navigation.popTo('Login')}
      onDone={() => void refresh()}
    />
  );
}

function JoinScanRoute({ navigation }: AuthScreenProps<'JoinScan'>) {
  return <JoinScanScreen onCode={(code) => navigation.popTo('Join', { code })} onType={navigation.goBack} />;
}

function HelpRoute({ navigation }: AuthScreenProps<'Help'>) {
  return <HelpScreen topics={GUEST_HELP} onBack={navigation.goBack} />;
}

function ForgotPasswordRoute({ navigation }: AuthScreenProps<'ForgotPassword'>) {
  return <ForgotPasswordScreen onBack={navigation.goBack} />;
}

function ResetPasswordRoute({ navigation, route }: AuthScreenProps<'ResetPassword'>) {
  return <ResetPasswordScreen token={route.params?.token ?? ''} onBack={() => navigation.navigate('Login')} />;
}

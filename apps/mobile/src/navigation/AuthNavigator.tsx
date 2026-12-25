import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useSession } from '../providers/SessionProvider';
import { ForgotPasswordScreen } from '../features/auth/ForgotPasswordScreen';
import { LoginScreen } from '../features/auth/LoginScreen';
import { ResetPasswordScreen } from '../features/auth/ResetPasswordScreen';
import { SplashScreen } from '../features/auth/SplashScreen';
import { LightThemeScope } from '../theme/ThemeProvider';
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
      </Stack.Navigator>
    </LightThemeScope>
  );
}

function SplashRoute({ navigation }: AuthScreenProps<'Splash'>) {
  return <SplashScreen onContinue={() => navigation.replace('Login')} />;
}

function LoginRoute({ navigation }: AuthScreenProps<'Login'>) {
  const { refresh } = useSession();
  return <LoginScreen onSuccess={refresh} onForgot={() => navigation.navigate('ForgotPassword')} />;
}

function ForgotPasswordRoute({ navigation }: AuthScreenProps<'ForgotPassword'>) {
  return <ForgotPasswordScreen onBack={navigation.goBack} />;
}

function ResetPasswordRoute({ navigation, route }: AuthScreenProps<'ResetPassword'>) {
  return <ResetPasswordScreen token={route.params?.token ?? ''} onBack={() => navigation.navigate('Login')} />;
}

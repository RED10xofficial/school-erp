import { Platform } from 'react-native';

/** Dev API host — override with EXPO_PUBLIC_API_URL (required on a physical device). */
export function resolveApiBase(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
  if (fromEnv) return fromEnv;

  // ponytail: Android emulator loopback; iOS simulator uses localhost
  const host = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
  return `http://${host}:8787`;
}

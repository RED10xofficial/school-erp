import { Platform } from 'react-native';

function readEnvApiBase(): string | undefined {
  const raw = process.env.EXPO_PUBLIC_API_URL ?? process.env.EXPO_PUBLIC_API_BASE_URL;
  if (!raw) return undefined;
  // Accept base with or without /v1 — paths in api.ts always include /v1/...
  return raw.replace(/\/$/, '').replace(/\/v1$/, '');
}

/** Dev API host — set EXPO_PUBLIC_API_URL on a physical device (see credential.md). */
export function resolveApiBase(): string {
  const fromEnv = readEnvApiBase();
  if (fromEnv) return fromEnv;

  // ponytail: Android emulator → host loopback; iOS simulator → Mac localhost
  const host = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
  return `http://${host}:8787`;
}

import { Asset } from 'expo-asset';

import { loginDeskWashSource, splashKidsSource } from './images';

/** Decode atmosphere art before branded screens mount. */
export async function preloadLiquidGlassArt(): Promise<void> {
  await Promise.all([
    Asset.fromModule(loginDeskWashSource).downloadAsync(),
    Asset.fromModule(splashKidsSource).downloadAsync(),
  ]);
}

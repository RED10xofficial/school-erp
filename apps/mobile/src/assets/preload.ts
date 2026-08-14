import { Asset } from 'expo-asset';

import {
  loginDeskWashSource,
  splashBoySource,
  splashGirlSource,
  splashSchoolSource,
} from './images';

/** Decode atmosphere art before branded screens mount. */
export async function preloadLiquidGlassArt(): Promise<void> {
  await Promise.all([
    Asset.fromModule(loginDeskWashSource).downloadAsync(),
    Asset.fromModule(splashBoySource).downloadAsync(),
    Asset.fromModule(splashSchoolSource).downloadAsync(),
    Asset.fromModule(splashGirlSource).downloadAsync(),
  ]);
}

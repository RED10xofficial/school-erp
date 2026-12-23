import { Asset } from 'expo-asset';

import {
  splashBoySource,
  splashGirlSource,
  splashSchoolSource,
  templeWashSource,
} from './images';

/** Decode atmosphere art before branded screens mount. */
export async function preloadLiquidGlassArt(): Promise<void> {
  await Promise.all([
    Asset.fromModule(templeWashSource).downloadAsync(),
    Asset.fromModule(splashBoySource).downloadAsync(),
    Asset.fromModule(splashSchoolSource).downloadAsync(),
    Asset.fromModule(splashGirlSource).downloadAsync(),
  ]);
}

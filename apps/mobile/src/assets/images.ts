/** Bundled hero art — splash, welcome, and cold-start boot. */
// ponytail: RN static asset — require is the supported pattern
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const classSyncHeroSource = require('./classsync-hero.png');

/** Desk wash for splash, welcome, login, and child-select. */
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const loginDeskWashSource = require('./login-desk-wash.png');

export const liquidGlassSplashBaseSource = loginDeskWashSource;

/** Splash bottom row — chibi boy / school / girl from Duck-ai mock (cute-v3). */
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const splashBoySource = require('./splash-boy.png');
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const splashSchoolSource = require('./splash-school.png');
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const splashGirlSource = require('./splash-girl.png');

/** @deprecated Use splashBoySource / splashSchoolSource / splashGirlSource. */
export const splashKidsSource = splashBoySource;

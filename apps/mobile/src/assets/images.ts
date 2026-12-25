/** Bundled hero art — splash, welcome, and cold-start boot. */
// ponytail: RN static asset — require is the supported pattern
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const classSyncHeroSource = require('./classsync-hero.png');

/** Splash bottom row — chibi boy / school / girl from Duck-ai mock (cute-v3). */
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const splashBoySource = require('./splash-boy.png');
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const splashSchoolSource = require('./splash-school.png');
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const splashGirlSource = require('./splash-girl.png');

/** @deprecated Use splashBoySource / splashSchoolSource / splashGirlSource. */
export const splashKidsSource = splashBoySource;

/** Misty temple-and-backwater wash behind every screen, and its night version for the dark look. */
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const templeWashSource = require('./temple-wash.jpg');
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const templeWashDarkSource = require('./temple-wash-dark.jpg');

/** AI helper robot, one looping sheet per mood: 60 frames, 10 across, 15 a second. Licence: ./robot/LICENSE.txt */
export const robotSheets = {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  idle: require('./robot/robot-idle.webp'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  thinking: require('./robot/robot-thinking.webp'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  happy: require('./robot/robot-happy.webp'),
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  error: require('./robot/robot-error.webp'),
};

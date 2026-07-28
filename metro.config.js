const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

/** IDE / root cwd: same Metro graph as `cd apps/mobile && expo start`. */
module.exports = getDefaultConfig(path.join(__dirname, 'apps/mobile'));

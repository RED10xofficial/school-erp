const { getDefaultConfig } = require('expo/metro-config');

/** Expo SDK 54+ configures monorepo + pnpm resolution automatically — do not override nodeModulesPaths. */
module.exports = getDefaultConfig(__dirname);

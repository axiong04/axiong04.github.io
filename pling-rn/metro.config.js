// Learn more: https://docs.expo.dev/guides/customizing-metro/
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

/* Firebase JS SDK (v10) ships a package.json "exports" map that Metro — with package
   exports enabled by default since Expo SDK 53 — resolves to a build that never registers
   the RN auth component. Symptom: "Component auth has not been registered yet" thrown at
   import of firebase/auth, which cascades into "missing default export" for every route.
   Disabling unstable package exports restores the CommonJS resolution Firebase expects. */
config.resolver.unstable_enablePackageExports = false;

module.exports = config;

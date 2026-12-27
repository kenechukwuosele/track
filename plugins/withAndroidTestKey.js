const { withAppBuildGradle } = require("expo/config-plugins");

// Keep the local Maps signing identity across Expo prebuilds.
module.exports = (config) =>
  withAppBuildGradle(config, (mod) => {
    const key = "../../.cache/track-android.keystore";
    if (!mod.modResults.contents.includes(key)) {
      mod.modResults.contents = mod.modResults.contents.replace(
        "storeFile file('debug.keystore')",
        `storeFile (file('${key}').exists() ? file('${key}') : file('debug.keystore'))`,
      );
    }
    return mod;
  });

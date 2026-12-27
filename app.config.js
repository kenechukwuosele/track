module.exports = {
  ...(process.env.TRACK_WEB_PATH
    ? { experiments: { baseUrl: process.env.TRACK_WEB_PATH } }
    : {}),
  name: "Track",
  slug: "track-journeys",
  scheme: "com.trackjourneys.mobile",
  version: "1.0.0",
  orientation: "portrait",
  userInterfaceStyle: "light",
  ios: {
    bundleIdentifier: "com.trackjourneys.mobile",
    config: { googleMapsApiKey: process.env.GOOGLE_MAPS_IOS_KEY },
  },
  android: {
    package: "com.trackjourneys.mobile",
    allowBackup: false,
    blockedPermissions: [
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
      "android.permission.SYSTEM_ALERT_WINDOW",
    ],
    config: { googleMaps: { apiKey: process.env.GOOGLE_MAPS_ANDROID_KEY } },
  },
  plugins: [
    "./plugins/withAndroidTestKey",
    "expo-secure-store",
    ["expo-sqlite", { useSQLCipher: true }],
    "expo-web-browser",
    [
      "expo-location",
      {
        locationWhenInUsePermission:
          "Track uses GPS during your trip to place each song along your route.",
      },
    ],
  ],
  extra: {
    iosMaps: !!process.env.GOOGLE_MAPS_IOS_KEY,
    androidMaps: !!process.env.GOOGLE_MAPS_ANDROID_KEY,
  },
};

import Constants from "expo-constants";
import { Platform } from "react-native";

export const communityMap =
  Platform.OS === "android" && !Constants.expoConfig?.extra?.androidMaps;

export const googlePreview = Platform.OS === "web" && process.env.EXPO_PUBLIC_GOOGLE_PREVIEW === "1";

import { useFonts } from "expo-font";

export const OMNI_FONT_FILES = {
  Cairo_400Regular: require("@/assets/fonts/Cairo_400Regular.ttf"),
  Cairo_600SemiBold: require("@/assets/fonts/Cairo_600SemiBold.ttf"),
  Cairo_700Bold: require("@/assets/fonts/Cairo_700Bold.ttf"),
  Rakkas: require("@/assets/fonts/Rakkas-Regular.ttf"),
  KFGQPC_Hafs: require("@/assets/fonts/KFGQPC_Hafs_V30.ttf"),
};

export function useCairoFonts() {
  const [loaded, error] = useFonts(OMNI_FONT_FILES);
  return { fontsLoaded: loaded || Boolean(error), fontError: error };
}

import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Pressable, StyleSheet } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { D } from "@/lib/design-tokens";

type FixedBackControlProps = {
  isArabic: boolean;
  showAboveTabs: boolean;
  label: string;
  onPress: () => void;
};

export function FixedBackControl({ isArabic, showAboveTabs, label, onPress }: FixedBackControlProps) {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 14) + (showAboveTabs ? 72 : 14);

  return <Pressable onPress={onPress} style={({ pressed }) => [styles.button, { bottom }, isArabic ? styles.right : styles.left, pressed && styles.pressed]}>
    <MaterialIcons name="arrow-back" size={19} color={D.bg} />
    <Text style={styles.label}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  button: { position: "absolute", zIndex: 30, minHeight: 42, paddingHorizontal: 13, borderRadius: 15, backgroundColor: D.accent, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 12, elevation: 8 },
  right: { right: 16 },
  left: { left: 16 },
  label: { color: D.bg, fontSize: 11, fontWeight: "900" },
  pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
});

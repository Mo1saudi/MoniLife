import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { D } from "@/lib/design-tokens";

const colors = { ink: D.ink, muted: D.muted, cyan: D.accent };

type Props = {
  isArabic: boolean;
  icon?: keyof typeof MaterialIcons.glyphMap;
  title: string;
  hint?: string;
  actionLabel?: string;
  onAction?: () => void;
};

/**
 * الحالة الفاضية الموحّدة: نفس الشكل ونفس الصياغة في كل الشاشات،
 * ومعاها إجراء واحد واضح بدل ما كل شاشة تخترع نصّها وزرارها.
 */
export function EmptyState({ isArabic, icon = "inbox", title, hint, actionLabel, onAction }: Props) {
  return (
    <View style={styles.wrap} accessibilityRole="summary">
      <View style={styles.icon}><MaterialIcons name={icon} size={22} color={colors.cyan} /></View>
      <Text style={[styles.title, { textAlign: isArabic ? "right" : "left" }]}>{title}</Text>
      {hint ? <Text style={[styles.hint, { textAlign: isArabic ? "right" : "left" }]}>{hint}</Text> : null}
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} onPress={onAction} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <Text style={styles.actionText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: 7, paddingVertical: 18, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(255,255,255,0.10)", backgroundColor: "rgba(255,255,255,0.02)" },
  icon: { width: 38, height: 38, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.10)" },
  title: { color: colors.ink, fontSize: 13, fontWeight: "900" },
  hint: { color: colors.muted, fontSize: 10.5, lineHeight: 16 },
  action: { marginTop: 4, minHeight: 34, paddingHorizontal: 14, borderRadius: 11, backgroundColor: colors.cyan, alignItems: "center", justifyContent: "center" },
  actionText: { color: "#04121F", fontSize: 11, fontWeight: "900" },
  pressed: { opacity: 0.75 },
});

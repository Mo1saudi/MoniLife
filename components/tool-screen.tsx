import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";

/**
 * الهيكل الموحّد لأي شاشة أدوات جديدة: نفس الخلفية والهيدر والتمرير، عشان كل الشاشات
 * تطلع بنفس الشكل ومفيش حاجة تخرج برا الشاشة.
 */
const C = {
  canvas: D.bgDeep, card: D.panel, raised: "#0A1A2C", cyan: D.accent, ink: D.ink,
  muted: D.muted, gold: D.gold, border: "rgba(255,255,255,0.08)",
};

type Props = {
  visible: boolean;
  isArabic: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
};

export function ToolScreen({ visible, isArabic, title, subtitle, onClose, children }: Props) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.page}>
        <View style={styles.header}>
          <Pressable onPress={onClose} style={styles.closeButton} accessibilityRole="button" accessibilityLabel={isArabic ? "إغلاق" : "Close"}>
            <MaterialIcons name={isArabic ? "arrow-forward" : "arrow-back"} size={21} color={C.ink} />
          </Pressable>
          <View style={styles.headerCopy}>
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
        </View>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

export const toolStyles = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.border, padding: 15, gap: 10 },
  label: { color: C.muted, fontSize: 11, fontWeight: "700", textAlign: "right" },
  input: { backgroundColor: C.raised, borderRadius: 12, borderWidth: 1, borderColor: C.border, color: C.ink, fontSize: 14, paddingHorizontal: 12, paddingVertical: 11 },
  value: { color: C.ink, fontSize: 22, fontWeight: "900" },
  hint: { color: C.muted, fontSize: 11, lineHeight: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  primary: { backgroundColor: C.cyan, borderRadius: 13, paddingVertical: 13, alignItems: "center", justifyContent: "center" },
  primaryText: { color: "#04212A", fontSize: 13, fontWeight: "900" },
  ghost: { borderRadius: 13, borderWidth: 1, borderColor: C.border, paddingVertical: 12, alignItems: "center", justifyContent: "center" },
  ghostText: { color: C.cyan, fontSize: 12, fontWeight: "800" },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, paddingVertical: 7 },
  chipActive: { borderColor: "rgba(45,212,191,0.55)", backgroundColor: "rgba(45,212,191,0.14)" },
  chipText: { color: C.muted, fontSize: 11, fontWeight: "800" },
  chipTextActive: { color: C.cyan },
});

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.canvas },
  header: { flexDirection: "row-reverse", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingTop: 46, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: C.border },
  closeButton: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  headerCopy: { flex: 1, gap: 3 },
  title: { color: C.ink, fontSize: 17, fontWeight: "900", textAlign: "right" },
  subtitle: { color: C.muted, fontSize: 11, textAlign: "right" },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 40, gap: 12 },
});

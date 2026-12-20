import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Modal, Pressable, ScrollView, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import { buildWeeklyReviewScript, type WeeklyVoiceInput } from "@/lib/weekly-voice-review";
import { D } from "@/lib/design-tokens";

const colors = { card: D.panelAlt, border: "rgba(255,255,255,0.10)", ink: D.ink, muted: D.muted, cyan: D.accent, canvas: D.bgDeep };

/**
 * «اقرا مراجعة الأسبوع»: نفس أرقام المراجعة، بس مكتوبة ومنسقة — من غير أي صوت.
 */
export function WeeklyReviewTextView({ visible, isArabic, onClose, input }: { visible: boolean; isArabic: boolean; onClose: () => void; input: WeeklyVoiceInput }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const review = buildWeeklyReviewScript(input);
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <Pressable style={{ flex: 1, backgroundColor: "rgba(3,10,18,0.78)", justifyContent: "center", padding: 20 }} onPress={onClose}>
      <Pressable style={{ backgroundColor: colors.card, borderRadius: 22, borderWidth: 1, borderColor: colors.border, padding: 18, gap: 12 }} onPress={() => undefined}>
        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
          <MaterialIcons name="description" size={20} color={colors.cyan} />
          <Text style={{ flex: 1, color: colors.ink, fontSize: 15, fontWeight: "900", textAlign: "right" }}>{t("مراجعة الأسبوع", "Weekly review")}</Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("إغلاق", "Close")} style={{ padding: 6 }}><MaterialIcons name="close" size={19} color={colors.muted} /></Pressable>
        </View>
        <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 9 }} showsVerticalScrollIndicator={false}>
          {review.lines.map((line, index) => <View key={index} style={{ flexDirection: "row-reverse", gap: 8, alignItems: "flex-start" }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.cyan, marginTop: 7 }} />
            <Text style={{ flex: 1, color: colors.ink, fontSize: 12.5, lineHeight: 21, textAlign: "right" }}>{line}</Text>
          </View>)}
          <View style={{ marginTop: 4, padding: 11, borderRadius: 12, backgroundColor: "rgba(45,212,191,0.10)", borderWidth: 1, borderColor: "rgba(45,212,191,0.28)" }}>
            <Text style={{ color: colors.cyan, fontSize: 10.5, fontWeight: "900", textAlign: "right", marginBottom: 3 }}>{t("تركيز الأسبوع الجاي", "Next week’s focus")}</Text>
            <Text style={{ color: colors.ink, fontSize: 12, lineHeight: 20, textAlign: "right" }}>{review.focus}</Text>
          </View>
        </ScrollView>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("تمام", "Done")} style={{ minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: colors.cyan }}>
          <Text style={{ color: colors.canvas, fontSize: 12.5, fontWeight: "900" }}>{t("تمام", "Done")}</Text>
        </Pressable>
      </Pressable>
    </Pressable>
  </Modal>;
}

import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Modal, Pressable, ScrollView, TextInput, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import { buildWeeklyReviewScript, type WeeklyVoiceInput } from "@/lib/weekly-voice-review";
import { D } from "@/lib/design-tokens";
import { useEffect, useRef, useState } from "react";
import { loadWeeklyReflection, saveWeeklyReflection, WEEKLY_REFLECTION_QUESTIONS } from "@/lib/weekly-reflection";

const colors = { card: D.panelAlt, border: "rgba(255,255,255,0.10)", ink: D.ink, muted: D.muted, cyan: D.accent, canvas: D.bgDeep };

/**
 * «اقرا مراجعة الأسبوع»: نفس أرقام المراجعة، بس مكتوبة ومنسقة — من غير أي صوت.
 */
export function WeeklyReviewTextView({ visible, isArabic, onClose, input }: { visible: boolean; isArabic: boolean; onClose: () => void; input: WeeklyVoiceInput }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const review = buildWeeklyReviewScript(input);
  useEffect(() => {
    if (visible) console.log("[weekly-review] sheet visible");
  }, [visible]);
  const canDismiss = useRef(false);
  useEffect(() => {
    if (!visible) {
      canDismiss.current = false;
      return;
    }
    const timer = setTimeout(() => {
      canDismiss.current = true;
    }, 400);
    return () => clearTimeout(timer);
  }, [visible]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [savedNote, setSavedNote] = useState("");

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    void loadWeeklyReflection().then((saved) => {
      if (!alive) return;
      setAnswers(saved.answers);
      setSavedNote(saved.savedAt ? t("آخر إجابات محفوظة من الأسبوع اللي فات", "Your answers from last week are here") : "");
    });
    return () => {
      alive = false;
    };
  }, [visible]);

  const setAnswer = (key: string, value: string) => {
    setAnswers((current) => {
      const next = { ...current, [key]: value };
      void saveWeeklyReflection(next).then(() => setSavedNote(t("اتحفظت", "Saved"))).catch(() => setSavedNote(t("ماحفظتش", "Not saved")));
      return next;
    });
  };
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <Pressable style={{ flex: 1, backgroundColor: "rgba(3,10,18,0.78)", justifyContent: "center", padding: 20 }} onPress={() => { if (canDismiss.current) onClose(); }}>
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
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.muted, fontSize: 10.5, fontWeight: "900", textAlign: "right" }}>{t("مراجعتك انت — 3 أسئلة", "Your own review — 3 questions")}</Text>
          {WEEKLY_REFLECTION_QUESTIONS.map((question) => (
            <View key={question.key} style={{ gap: 4 }}>
              <Text style={{ color: colors.ink, fontSize: 11.5, textAlign: "right" }}>{isArabic ? question.ar : question.en}</Text>
              <TextInput
                value={answers[question.key] ?? ""}
                onChangeText={(value) => setAnswer(question.key, value)}
                placeholder={t("اكتب باختصار…", "A short answer…")}
                placeholderTextColor={colors.muted}
                multiline
                style={{ minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, color: colors.ink, paddingHorizontal: 10, paddingVertical: 8, textAlign: "right", fontSize: 12 }}
              />
            </View>
          ))}
          <Text style={{ color: colors.muted, fontSize: 9.5, textAlign: "right" }}>{savedNote}</Text>
        </View>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("تمام", "Done")} style={{ minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: colors.cyan }}>
          <Text style={{ color: colors.canvas, fontSize: 12.5, fontWeight: "900" }}>{t("تمام", "Done")}</Text>
        </Pressable>
      </Pressable>
    </Pressable>
  </Modal>;
}

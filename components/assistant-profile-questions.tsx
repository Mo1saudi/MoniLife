import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import {
  ASSISTANT_PROFILE_KEY,
  ASSISTANT_QUESTIONS,
  normalizeProfile,
  profileComplete,
  type AssistantProfile,
} from "@/lib/assistant-profile";
import { D } from "@/lib/design-tokens";

const C = { canvas: D.bgDeep, panel: D.panel, ink: D.ink, muted: D.muted, accent: D.accent, gold: D.gold, border: "rgba(255,255,255,0.08)" };

type Props = {
  visible: boolean;
  isArabic: boolean;
  onClose: () => void;
  onSaved?: (profile: AssistantProfile) => void;
};

/** أسئلة تعريف المستخدم: 5 أسئلة اختيارات، بتتحفظ مرة واحدة وبتتعدل من الإعدادات. */
export function AssistantProfileQuestions({ visible, isArabic, onClose, onSaved }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<AssistantProfile>({});

  useEffect(() => {
    if (!visible) return;
    setStep(0);
    void AsyncStorage.getItem(ASSISTANT_PROFILE_KEY).then((raw) => {
      if (!raw) return;
      try {
        setAnswers(normalizeProfile(JSON.parse(raw)));
      } catch {
        setAnswers({});
      }
    });
  }, [visible]);

  const question = ASSISTANT_QUESTIONS[step];
  const isLast = step === ASSISTANT_QUESTIONS.length - 1;

  const save = useCallback(
    async (next: AssistantProfile) => {
      await AsyncStorage.setItem(ASSISTANT_PROFILE_KEY, JSON.stringify(next)).catch(() => null);
      onSaved?.(next);
      onClose();
    },
    [onClose, onSaved],
  );

  const pick = useCallback(
    (optionId: string) => {
      const next = { ...answers, [question.id]: optionId };
      setAnswers(next);
      if (isLast) void save(next);
      else setStep((current) => current + 1);
    },
    [answers, isLast, question.id, save],
  );

  const progress = (step + 1) / ASSISTANT_QUESTIONS.length;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.page}>
        <View style={styles.header}>
          <Text style={{ color: C.ink, fontSize: 19, fontWeight: "900", flex: 1, textAlign: "right" }}>{t("خلّينا نتعرف عليك", "Let's get to know you")}</Text>
          <Pressable onPress={onClose} hitSlop={8} style={styles.skip} accessibilityRole="button">
            <Text style={{ color: C.muted, fontSize: 12, fontWeight: "800" }}>{t("تخطّي", "Skip")}</Text>
          </Pressable>
        </View>

        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
        <Text style={{ color: C.muted, fontSize: 11, fontWeight: "700", textAlign: "right", paddingHorizontal: 18 }}>
          {t(`سؤال ${step + 1} من ${ASSISTANT_QUESTIONS.length}`, `Question ${step + 1} of ${ASSISTANT_QUESTIONS.length}`)}
        </Text>

        <ScrollView contentContainerStyle={{ padding: 18, gap: 10 }} showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <Text style={{ color: C.ink, fontSize: 15, fontWeight: "800", lineHeight: 24, textAlign: "right" }}>
              {isArabic ? question.ar : question.en}
            </Text>
            <Text style={{ color: C.muted, fontSize: 11, fontWeight: "600", marginTop: 4, lineHeight: 18, textAlign: "right" }}>
              {t("الاختيار ده بيحدد اقتراحات المساعد ليك: مهامك، عاداتك، وأهدافك.", "This choice shapes what the assistant suggests: tasks, habits and goals.")}
            </Text>
            <View style={{ gap: 8, marginTop: 12 }}>
              {question.options.map((option) => {
                const on = answers[question.id] === option.id;
                return (
                  <Pressable
                    key={option.id}
                    onPress={() => pick(option.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={[styles.option, on && styles.optionOn]}
                  >
                    <View style={{ flex: 1, alignItems: "flex-end" }}>
                      <Text style={{ color: C.ink, fontSize: 13, fontWeight: "800" }}>{isArabic ? option.ar : option.en}</Text>
                      {option.noteAr ? (
                        <Text style={{ color: C.muted, fontSize: 11, fontWeight: "600", marginTop: 2, textAlign: "right" }}>
                          {isArabic ? option.noteAr : option.noteEn}
                        </Text>
                      ) : null}
                    </View>
                    <View style={[styles.dot, on && styles.dotOn]}>{on ? <Text style={{ color: D.bgDeep, fontSize: 12, fontWeight: "900" }}>✓</Text> : null}</View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.note}>
            <Text style={{ color: C.gold, fontSize: 11.5, fontWeight: "800", textAlign: "right" }}>{t("ليه بسألك؟", "Why ask?")}</Text>
            <Text style={{ color: C.muted, fontSize: 11, fontWeight: "600", marginTop: 3, lineHeight: 18, textAlign: "right" }}>
              {t("عشان المساعد يبني اقتراحاته على شخصيتك ويومك، مش اقتراحات عامة بتتكرر.", "So suggestions fit your life instead of generic advice that repeats.")}
            </Text>
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            onPress={() => (step === 0 ? onClose() : setStep((current) => current - 1))}
            style={[styles.button, styles.ghost]}
            accessibilityRole="button"
          >
            <Text style={{ color: C.muted, fontSize: 12.5, fontWeight: "800" }}>{t("رجوع", "Back")}</Text>
          </Pressable>
          <Pressable
            onPress={() => (profileComplete(answers) ? void save(answers) : onClose())}
            style={[styles.button, styles.primary]}
            accessibilityRole="button"
          >
            <Text style={{ color: D.bgDeep, fontSize: 12.5, fontWeight: "900" }}>
              {profileComplete(answers) ? t("خلاص", "Done") : t("أكمل بعدين", "Finish later")}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.canvas },
  header: { flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingHorizontal: 18, paddingTop: 54, paddingBottom: 10 },
  skip: { borderWidth: 1, borderColor: C.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  track: { height: 6, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.08)", marginHorizontal: 18, overflow: "hidden" },
  fill: { height: 6, borderRadius: 999, backgroundColor: C.accent },
  card: { backgroundColor: C.panel, borderWidth: 1, borderColor: C.border, borderRadius: 18, padding: 14 },
  option: { flexDirection: "row-reverse", alignItems: "center", gap: 10, borderRadius: 14, borderWidth: 1, borderColor: C.border, backgroundColor: D.panel, paddingHorizontal: 12, paddingVertical: 11 },
  optionOn: { borderColor: C.accent, backgroundColor: "rgba(45,212,191,0.12)" },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: D.border, alignItems: "center", justifyContent: "center" },
  dotOn: { borderColor: C.accent, backgroundColor: C.accent },
  note: { backgroundColor: D.panelAlt, borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 11 },
  footer: { flexDirection: "row-reverse", gap: 8, paddingHorizontal: 18, paddingBottom: 28, paddingTop: 6 },
  button: { flex: 1, borderRadius: 13, paddingVertical: 12, alignItems: "center" },
  ghost: { backgroundColor: D.panel, borderWidth: 1, borderColor: C.border },
  primary: { flex: 1.6, backgroundColor: C.accent },
});

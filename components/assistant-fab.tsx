import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";

import { AssistantProfileQuestions } from "@/components/assistant-profile-questions";
import { OmniText as Text } from "@/components/omni-text";
import { ASSISTANT_PROFILE_KEY, normalizeProfile, profileComplete, profilePromptLine, type AssistantProfile } from "@/lib/assistant-profile";
import { D } from "@/lib/design-tokens";
import { useGoalCoachAvailability, useRunGoalCoach, type GoalCoachResult } from "@/lib/goal-coach";

const C = { panel: D.panel, ink: D.ink, muted: D.muted, accent: D.accent, gold: D.gold, border: "rgba(255,255,255,0.08)" };

export type AssistantFabKind = "task" | "habit" | "goal";

type Props = {
  isArabic: boolean;
  kind: AssistantFabKind;
  /** سياق الشاشة اللي الزر واقف عليها، عشان الاقتراح يبقى مبني على اللي قدامه. */
  context?: { title?: string; outcome?: string; steps?: string[]; habits?: string[] };
  onAccept?: (result: GoalCoachResult) => void;
  bottomOffset?: number;
  /** «header» بيحط الزر في الهيدر بدل ما يعوم فوق المحتوى، فمفيش عنصر بيتغطى. */
  variant?: "fab" | "header";
};

function suggestionLines(result: GoalCoachResult, isArabic: boolean): string[] {
  const data = result as unknown as {
    title?: string;
    outcome?: string;
    steps?: string[];
    habits?: { title?: string; why?: string; daysPerWeek?: number }[];
    detail?: string;
  };
  const lines: string[] = [];
  if (data.title) lines.push(data.title);
  if (data.outcome) lines.push(data.outcome);
  if (data.detail) lines.push(data.detail);
  (data.steps ?? []).slice(0, 6).forEach((step) => lines.push(`• ${step}`));
  (data.habits ?? []).slice(0, 4).forEach((habit) => {
    const days = habit.daysPerWeek ? (isArabic ? ` · ${habit.daysPerWeek} أيام` : ` · ${habit.daysPerWeek} days`) : "";
    lines.push(`• ${habit.title ?? ""}${days}${habit.why ? ` — ${habit.why}` : ""}`);
  });
  return lines.filter(Boolean);
}

/** زر المساعد العائم: موجود في أي شاشة، بيفتح شيت صغير باقتراح مبني على البروفايل. */
export function AssistantFab({ isArabic, kind, context, onAccept, bottomOffset = 96, variant = "fab" }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [open, setOpen] = useState(false);
  const [questionsOpen, setQuestionsOpen] = useState(false);
  const [profile, setProfile] = useState<AssistantProfile>({});
  const [result, setResult] = useState<GoalCoachResult | null>(null);
  const availability = useGoalCoachAvailability();
  const { pending, run } = useRunGoalCoach();

  useEffect(() => {
    void AsyncStorage.getItem(ASSISTANT_PROFILE_KEY).then((raw) => {
      if (!raw) return;
      try {
        setProfile(normalizeProfile(JSON.parse(raw)));
      } catch {
        setProfile({});
      }
    });
  }, [questionsOpen]);

  const ask = useCallback(async () => {
    setResult(null);
    const next = await run({
      action: kind === "habit" ? "suggest_habits" : "draft_goal",
      title: context?.title,
      outcome: context?.outcome,
      steps: context?.steps,
      habits: context?.habits,
    });
    setResult(next);
  }, [context, kind, run]);

  const openSheet = useCallback(() => {
    if (!profileComplete(profile)) {
      setQuestionsOpen(true);
      return;
    }
    setOpen(true);
    void ask();
  }, [ask, profile]);

  if (availability.loading) return null;
  if (!availability.available) return null;

  const lines = result?.ok ? suggestionLines(result, isArabic) : [];
  const subtitle = profilePromptLine(profile);

  return (
    <>
      <Pressable
        onPress={openSheet}
        accessibilityRole="button"
        accessibilityLabel={t("مساعد OMNI", "OMNI assistant")}
        style={({ pressed }) => variant === "header" ? [styles.headerButton, pressed && styles.fabPressed] : [styles.fab, { bottom: bottomOffset }, pressed && styles.fabPressed]}
      >
        <Text style={{ color: variant === "header" ? D.accent : D.bgDeep, fontSize: variant === "header" ? 17 : 22, fontWeight: "900" }}>✦</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <View style={styles.grabber} />
            <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
              <View style={styles.badge}>
                <Text style={{ color: C.accent, fontSize: 16, fontWeight: "900" }}>✦</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.ink, fontSize: 13, fontWeight: "800", textAlign: "right" }}>
                  {kind === "habit" ? t("مساعد العادات", "Habits assistant") : kind === "task" ? t("مساعد المهام", "Tasks assistant") : t("مساعد الأهداف", "Goals assistant")}
                </Text>
                <Text style={{ color: C.muted, fontSize: 10, fontWeight: "600", marginTop: 1, textAlign: "right" }} numberOfLines={2}>
                  {subtitle ? t(`بيقرا بروفايلك: ${subtitle}`, `Reading your profile: ${subtitle}`) : t("مبني على بروفايلك", "Based on your profile")}
                </Text>
              </View>
              <View style={styles.pill}>
                <Text style={{ color: C.accent, fontSize: 9.5, fontWeight: "800" }}>{t("مبني على بروفايلك", "From your profile")}</Text>
              </View>
            </View>

            <View style={styles.body}>
              {pending ? <Text style={styles.muted}>{t("بيفكر…", "Thinking…")}</Text> : null}
              {!pending && result && !result.ok ? <Text style={styles.muted}>{t("المساعد مش متاح دلوقتي — جرّب تاني بعد شوية.", "Assistant is unavailable right now — try again shortly.")}</Text> : null}
              {!pending && lines.length
                ? lines.map((line, index) => (
                    <Text key={`${index}-${line.slice(0, 8)}`} style={[styles.line, index === 0 && styles.lineTitle]}>
                      {line}
                    </Text>
                  ))
                : null}
            </View>

            <Pressable
              onPress={() => {
                setOpen(false);
                setQuestionsOpen(true);
              }}
              accessibilityRole="button"
              style={{ alignSelf: "flex-end" }}
            >
              <Text style={{ color: C.muted, fontSize: 11, fontWeight: "800", textDecorationLine: "underline" }}>{t("عدّل إجاباتك", "Edit your answers")}</Text>
            </Pressable>

            <View style={{ flexDirection: "row-reverse", gap: 8 }}>
              <Pressable onPress={() => void ask()} style={[styles.button, styles.ghost]} accessibilityRole="button">
                <Text style={{ color: C.muted, fontSize: 12, fontWeight: "800" }}>{t("اقترح تاني", "Suggest again")}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (result) onAccept?.(result);
                  setOpen(false);
                }}
                style={[styles.button, styles.primary]}
                accessibilityRole="button"
              >
                <Text style={{ color: D.bgDeep, fontSize: 12.5, fontWeight: "900" }}>
                  {kind === "habit" ? t("ضيف العادة", "Add habit") : t("ضيفهم للمهام", "Add to tasks")}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <AssistantProfileQuestions
        visible={questionsOpen}
        isArabic={isArabic}
        onClose={() => setQuestionsOpen(false)}
        onSaved={(next) => {
          setProfile(next);
          setOpen(true);
          void ask();
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: "absolute",
    left: 14,
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: C.accent,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  fabPressed: { transform: [{ scale: 0.94 }] },
  headerButton: { width: 34, height: 32, borderRadius: 10, borderWidth: 1, borderColor: "rgba(45,212,191,0.35)", backgroundColor: "rgba(45,212,191,0.14)", alignItems: "center", justifyContent: "center" },
  backdrop: { flex: 1, backgroundColor: "rgba(3,10,18,0.78)", justifyContent: "flex-end" },
  sheet: { backgroundColor: D.panelAlt, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: C.border, padding: 14, paddingBottom: 24, gap: 10 },
  grabber: { width: 38, height: 4, borderRadius: 99, backgroundColor: D.border, alignSelf: "center", marginBottom: 2 },
  badge: { width: 30, height: 30, borderRadius: 10, backgroundColor: "rgba(45,212,191,0.14)", alignItems: "center", justifyContent: "center" },
  pill: { borderWidth: 1, borderColor: "rgba(45,212,191,0.4)", backgroundColor: "rgba(45,212,191,0.12)", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  body: { backgroundColor: C.panel, borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 11, gap: 5, minHeight: 60 },
  line: { color: C.ink, fontSize: 11.5, fontWeight: "700", lineHeight: 19, textAlign: "right" },
  lineTitle: { fontSize: 13, fontWeight: "900" },
  muted: { color: C.muted, fontSize: 11.5, fontWeight: "700", textAlign: "right" },
  button: { flex: 1, borderRadius: 13, paddingVertical: 11, alignItems: "center" },
  ghost: { backgroundColor: C.panel, borderWidth: 1, borderColor: C.border },
  primary: { flex: 1.4, backgroundColor: C.accent },
});

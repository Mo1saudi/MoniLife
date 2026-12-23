import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";
import { useRunGoalCoach, type GoalCoachAction, type GoalCoachInput, type GoalCoachResult } from "@/lib/goal-coach";

const palette = { panelAlt: D.panelAlt, border: D.border, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, gold: D.gold, danger: D.danger };

type Suggestion = Extract<GoalCoachResult, { ok: true }>["suggestion"];

/**
 * بلوك المساعد جوه شيت الهدف: بيشتغل لوحده، ولو فشل بيقول للمستخدم يكمّل يدوي
 * والفورم تحتيه بيفضل شغال زي ما هو.
 */
export function GoalCoachBlock({ t, action, seed, onApply, onCancel }: {
  t: (ar: string, en: string) => string;
  action: GoalCoachAction;
  seed: Omit<GoalCoachInput, "action" | "identity">;
  onApply: (suggestion: Suggestion) => void;
  onCancel: () => void;
}) {
  const { run: runCoach } = useRunGoalCoach();
  const [state, setState] = useState<{ status: "loading" | "ready" | "error"; suggestion?: Suggestion; code?: string }>({ status: "loading" });

  const seedKey = JSON.stringify(seed);
  const run = useCallback(async () => {
    setState({ status: "loading" });
    const result = await runCoach({ action, ...(JSON.parse(seedKey) as typeof seed) });
    if (result.ok) setState({ status: "ready", suggestion: result.suggestion });
    else setState({ status: "error", code: result.code });
  }, [action, seedKey, runCoach]);

  useEffect(() => { void run(); }, [run]);

  const title = action === "draft_goal" ? t("صياغة الهدف", "Draft the goal") : action === "split_steps" ? t("تقسيم الخطوات", "Split into steps") : t("اقتراح عادات", "Suggest habits");

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <MaterialIcons name="auto-awesome" size={15} color={palette.emerald} />
        <Text style={styles.headText}>{title}</Text>
        <View style={{ flex: 1 }} />
        <Pressable onPress={onCancel} accessibilityRole="button" accessibilityLabel={t("إلغاء", "Cancel")} hitSlop={8}>
          <MaterialIcons name="close" size={16} color={palette.muted} />
        </Pressable>
      </View>

      {state.status === "loading" ? (
        <View style={styles.row}>
          <ActivityIndicator color={palette.cyan} size="small" />
          <Text style={styles.muted}>{t("بكتب الاقتراح…", "Writing the suggestion…")}</Text>
        </View>
      ) : null}

      {state.status === "error" ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.muted}>
            {state.code === "rate_limited"
              ? t("المساعد مستخدم كتير دلوقتي — جرّب بعد دقيقة، أو كمّل بنفسك.", "The helper is busy — try again in a minute, or continue by hand.")
              : t("المساعد مش متاح دلوقتي — كمّل بنفسك عادي، الفورم شغال.", "The helper is unavailable — continue by hand, the form still works.")}
          </Text>
          <Pressable onPress={() => { void run(); }} accessibilityRole="button" style={({ pressed }) => [styles.ghostBtn, pressed && styles.pressed]}>
            <Text style={styles.ghostText}>{t("جرّب تاني", "Try again")}</Text>
          </Pressable>
        </View>
      ) : null}

      {state.status === "ready" && state.suggestion ? (
        <View style={{ gap: 8 }}>
          <SuggestionPreview t={t} suggestion={state.suggestion} />
          <View style={styles.actions}>
            <Pressable onPress={() => onApply(state.suggestion as Suggestion)} accessibilityRole="button" style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}>
              <MaterialIcons name="check" size={15} color={D.bgDeep} />
              <Text style={styles.primaryText}>{t("استخدم الاقتراح", "Use this")}</Text>
            </Pressable>
            <Pressable onPress={() => { void run(); }} accessibilityRole="button" style={({ pressed }) => [styles.ghostBtn, pressed && styles.pressed]}>
              <Text style={styles.ghostText}>{t("جرّب تاني", "Again")}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function SuggestionPreview({ t, suggestion }: { t: (ar: string, en: string) => string; suggestion: Suggestion }) {
  if (suggestion.kind === "goal") {
    return (
      <View style={{ gap: 6 }}>
        <Text style={styles.previewTitle}>{suggestion.title}</Text>
        {suggestion.outcome ? <Text style={styles.muted}>{suggestion.outcome}</Text> : null}
        {suggestion.steps.map((step, index) => (
          <View key={`${index}-${step}`} style={styles.stepRow}>
            <Text style={styles.stepIndex}>{index + 1}</Text>
            <Text style={styles.stepText}>{step}</Text>
          </View>
        ))}
      </View>
    );
  }
  if (suggestion.kind === "steps") {
    return (
      <View style={{ gap: 6 }}>
        {suggestion.steps.map((step, index) => (
          <View key={`${index}-${step}`} style={styles.stepRow}>
            <Text style={styles.stepIndex}>{index + 1}</Text>
            <Text style={styles.stepText}>{step}</Text>
          </View>
        ))}
      </View>
    );
  }
  if (suggestion.kind === "habits") {
    return (
      <View style={{ gap: 6 }}>
        {suggestion.habits.map((habit) => (
          <View key={habit.title} style={{ gap: 1 }}>
            <Text style={styles.stepText}>{habit.title} · {t(`${habit.daysPerWeek} أيام في الأسبوع`, `${habit.daysPerWeek} days a week`)}</Text>
            {habit.why ? <Text style={styles.muted}>{habit.why}</Text> : null}
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.previewTitle}>{suggestion.title}</Text>
      <Text style={styles.muted}>{suggestion.detail} · {t(`${suggestion.daysPerWeek} أيام في الأسبوع`, `${suggestion.daysPerWeek} days a week`)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 9, borderRadius: 16, borderWidth: 1, borderColor: "rgba(45,212,191,0.4)", backgroundColor: "rgba(45,212,191,0.08)", padding: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 6 },
  headText: { fontSize: 11.5, fontWeight: "900", color: palette.emerald },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  muted: { fontSize: 10.5, fontWeight: "700", color: "#9FB3C2", lineHeight: 16, flexShrink: 1 },
  previewTitle: { fontSize: 13, fontWeight: "900", color: palette.ink },
  stepRow: { flexDirection: "row", alignItems: "flex-start", gap: 7 },
  stepIndex: { fontSize: 10, fontWeight: "900", color: palette.cyan, marginTop: 2 },
  stepText: { flex: 1, fontSize: 11.5, fontWeight: "700", color: palette.ink, lineHeight: 18 },
  actions: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  primaryBtn: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 12, backgroundColor: palette.cyan, paddingHorizontal: 14, paddingVertical: 9 },
  primaryText: { fontSize: 11.5, fontWeight: "900", color: D.bgDeep },
  ghostBtn: { alignItems: "center", justifyContent: "center", borderRadius: 12, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 14, paddingVertical: 9 },
  ghostText: { fontSize: 11.5, fontWeight: "900", color: palette.cyan },
  pressed: { opacity: 0.85 },
});

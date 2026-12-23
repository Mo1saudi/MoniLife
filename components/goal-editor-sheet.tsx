import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { GoalCoachBlock } from "@/components/goal-coach-block";
import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";
import type { GoalCoachAction, GoalCoachResult } from "@/lib/goal-coach";
import type { Project } from "@/lib/projects-store";

const palette = { canvas: D.bgDeep, panel: D.panel, panelAlt: D.panelAlt, border: D.border, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, gold: D.gold, purple: D.purple };

type Suggestion = Extract<GoalCoachResult, { ok: true }>["suggestion"];

export type GoalDraft = { name: string; outcome: string; year: number | null; steps: string[]; habitIds: string[] };

/** شيت هدف جديد أو تعديل هدف: الاسم، النتيجة، السنة (اختياري)، الخطوات، والعادات اللي بتخدمه. */
export function GoalEditorSheet({ visible, t, goal, habits, year, coachAvailable, autoCoach, onClose, onSave, onCreateHabits }: {
  visible: boolean;
  t: (ar: string, en: string) => string;
  goal: Project | null;
  habits: { id: string; title: string }[];
  year: number;
  coachAvailable: boolean;
  autoCoach?: GoalCoachAction | null;
  onClose: () => void;
  onSave: (draft: GoalDraft) => void;
  onCreateHabits?: (habits: { title: string; detail: string; daysPerWeek: number }[]) => string[];
}) {
  const [name, setName] = useState("");
  const [outcome, setOutcome] = useState("");
  const [yearValue, setYearValue] = useState<number | null>(year);
  const [steps, setSteps] = useState<string[]>([]);
  const [habitIds, setHabitIds] = useState<string[]>([]);
  const [stepDraft, setStepDraft] = useState("");
  const [coachAction, setCoachAction] = useState<GoalCoachAction | null>(null);

  useEffect(() => {
    if (!visible) return;
    setName(goal?.name ?? "");
    setOutcome(goal?.outcome ?? "");
    setYearValue(goal ? goal.year ?? null : year);
    setSteps((goal?.steps ?? []).map((step) => step.title));
    setHabitIds(goal?.habitIds ?? []);
    setStepDraft("");
    setCoachAction(autoCoach ?? null);
  }, [visible, goal, year, autoCoach]);

  const seed = useMemo(() => ({ title: name, outcome, steps, habits: habits.map((habit) => habit.title), year: yearValue }), [name, outcome, steps, habits, yearValue]);

  const applySuggestion = (suggestion: Suggestion) => {
    if (suggestion.kind === "goal") {
      if (suggestion.title) setName(suggestion.title);
      if (suggestion.outcome) setOutcome(suggestion.outcome);
      if (suggestion.steps.length) setSteps(suggestion.steps);
    } else if (suggestion.kind === "steps") {
      setSteps(suggestion.steps);
    } else if (suggestion.kind === "habits") {
      if (onCreateHabits) {
        const created = onCreateHabits(suggestion.habits.map((habit) => ({ title: habit.title, detail: habit.why || t("عادة بتخدم هدف", "Habit serving a goal"), daysPerWeek: habit.daysPerWeek })));
        setHabitIds((current) => [...new Set([...current, ...created])]);
      }
    }
    setCoachAction(null);
  };

  const addStep = () => {
    const clean = stepDraft.trim();
    if (!clean) return;
    setSteps((current) => [...current, clean]);
    setStepDraft("");
  };

  const canSave = name.trim().length > 0;
  const save = () => {
    if (!canSave) return;
    onSave({ name: name.trim(), outcome: outcome.trim(), year: yearValue, steps: steps.filter((step) => step.trim().length > 0), habitIds });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <Text style={styles.title}>{goal ? t("تعديل الهدف", "Edit goal") : t("هدف جديد", "New goal")}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("إغلاق", "Close")} hitSlop={10}>
              <MaterialIcons name="close" size={20} color={palette.muted} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {coachAvailable ? (
              coachAction ? (
                <GoalCoachBlock t={t} action={coachAction} seed={seed} onApply={applySuggestion} onCancel={() => setCoachAction(null)} />
              ) : (
                <View style={styles.coachRow}>
                  <CoachChip label={t("ساعدني أصيغ الهدف", "Help me draft it")} onPress={() => setCoachAction("draft_goal")} />
                  <CoachChip label={t("قسّم الخطوات", "Split steps")} onPress={() => setCoachAction("split_steps")} />
                  <CoachChip label={t("اقترح عادات", "Suggest habits")} onPress={() => setCoachAction("suggest_habits")} />
                </View>
              )
            ) : null}

            <View style={styles.field}>
              <Text style={styles.label}>{t("اسم الهدف", "Goal name")}</Text>
              <TextInput value={name} onChangeText={setName} placeholder={t("مثال: أتقن الإنجليزي", "e.g. Get fluent in English")} placeholderTextColor={palette.muted} style={styles.input} textAlign="right" />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>{t("النتيجة النهائية", "The end result")}</Text>
              <TextInput value={outcome} onChangeText={setOutcome} placeholder={t("جملة واحدة: إيه اللي هيبقى موجود لما الهدف يخلص؟", "One line: what exists when this goal is done?")} placeholderTextColor={palette.muted} style={[styles.input, styles.multiline]} multiline textAlign="right" />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>{t("تربطه بسنة؟ (اختياري)", "Link it to a year? (optional)")}</Text>
              <View style={styles.chips}>
                <YearChip label={String(year)} active={yearValue === year} onPress={() => setYearValue(year)} />
                <YearChip label={t("بدون سنة", "No year")} active={yearValue === null} onPress={() => setYearValue(null)} />
                <YearChip label={String(year + 1)} active={yearValue === year + 1} onPress={() => setYearValue(year + 1)} />
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>{t("خطوات مبدئية", "Starting steps")}</Text>
              {steps.map((step, index) => (
                <View key={`${index}-${step}`} style={styles.stepRow}>
                  <Text style={styles.stepText}>{step}</Text>
                  <Pressable onPress={() => setSteps((current) => current.filter((_, position) => position !== index))} accessibilityRole="button" accessibilityLabel={t("حذف الخطوة", "Remove step")} hitSlop={8}>
                    <MaterialIcons name="close" size={15} color={palette.muted} />
                  </Pressable>
                </View>
              ))}
              <View style={styles.addRow}>
                <TextInput value={stepDraft} onChangeText={setStepDraft} onSubmitEditing={addStep} placeholder={t("أضف خطوة", "Add a step")} placeholderTextColor={palette.muted} style={styles.input} returnKeyType="done" textAlign="right" />
                <Pressable onPress={addStep} accessibilityRole="button" accessibilityLabel={t("إضافة", "Add")} style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}>
                  <MaterialIcons name="add" size={18} color={palette.canvas} />
                </Pressable>
              </View>
            </View>

            {habits.length > 0 ? (
              <View style={styles.field}>
                <Text style={styles.label}>{t("عادات تخدم الهدف", "Habits serving it")}</Text>
                <View style={styles.chips}>
                  {habits.map((habit) => {
                    const active = habitIds.includes(habit.id);
                    return (
                      <Pressable key={habit.id} onPress={() => setHabitIds((current) => (active ? current.filter((id) => id !== habit.id) : [...current, habit.id]))} accessibilityRole="button" accessibilityState={{ selected: active }} style={({ pressed }) => [styles.habitChip, active && styles.habitChipActive, pressed && styles.pressed]}>
                        <Text style={[styles.habitChipText, active && { color: palette.emerald }]}>{habit.title}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </ScrollView>

          <Pressable onPress={save} disabled={!canSave} accessibilityRole="button" accessibilityLabel={t("حفظ الهدف", "Save goal")} style={({ pressed }) => [styles.save, !canSave && styles.saveDisabled, pressed && styles.pressed]}>
            <Text style={styles.saveText}>{goal ? t("حفظ التعديل", "Save changes") : t("أضف الهدف", "Add goal")}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function CoachChip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.coachChip, pressed && styles.pressed]}>
      <MaterialIcons name="auto-awesome" size={13} color={palette.emerald} />
      <Text style={styles.coachChipText}>{label}</Text>
    </Pressable>
  );
}

function YearChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }} style={({ pressed }) => [styles.yearChip, active && styles.yearChipActive, pressed && styles.pressed]}>
      <Text style={[styles.yearChipText, active && { color: palette.emerald }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(5,15,28,0.78)", justifyContent: "flex-end" },
  sheet: { maxHeight: "92%", backgroundColor: palette.panel, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: palette.border, padding: 15, gap: 10 },
  handle: { width: 42, height: 4, borderRadius: 99, backgroundColor: palette.border, alignSelf: "center" },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 16, fontWeight: "900", color: palette.ink },
  body: { gap: 11, paddingBottom: 6 },
  coachRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  coachChip: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, borderWidth: 1, borderColor: "rgba(45,212,191,0.4)", backgroundColor: "rgba(45,212,191,0.1)", paddingHorizontal: 10, paddingVertical: 6 },
  coachChipText: { fontSize: 10.5, fontWeight: "900", color: palette.emerald },
  field: { gap: 5 },
  label: { fontSize: 10.5, fontWeight: "700", color: palette.muted },
  input: { minHeight: 42, borderRadius: 12, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.panelAlt, paddingHorizontal: 11, color: palette.ink, fontSize: 12.5, fontWeight: "700" },
  multiline: { minHeight: 58, paddingTop: 10, textAlignVertical: "top" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  yearChip: { borderRadius: 999, borderWidth: 1, borderColor: "rgba(126,150,168,0.26)", backgroundColor: "rgba(126,150,168,0.1)", paddingHorizontal: 12, paddingVertical: 7 },
  yearChipActive: { borderColor: "rgba(45,212,191,0.45)", backgroundColor: "rgba(45,212,191,0.16)" },
  yearChipText: { fontSize: 11.5, fontWeight: "900", color: "#9FB3C2" },
  habitChip: { borderRadius: 999, borderWidth: 1, borderColor: "rgba(126,150,168,0.26)", backgroundColor: "rgba(126,150,168,0.1)", paddingHorizontal: 10, paddingVertical: 6 },
  habitChipActive: { borderColor: "rgba(45,212,191,0.45)", backgroundColor: "rgba(45,212,191,0.16)" },
  habitChipText: { fontSize: 10.5, fontWeight: "800", color: "#9FB3C2" },
  stepRow: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: palette.panelAlt, borderWidth: 1, borderColor: palette.border, borderRadius: 11, paddingHorizontal: 10, paddingVertical: 8 },
  stepText: { flex: 1, fontSize: 11.5, fontWeight: "700", color: palette.ink, lineHeight: 17 },
  addRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  addBtn: { width: 42, height: 42, borderRadius: 12, backgroundColor: palette.cyan, alignItems: "center", justifyContent: "center" },
  save: { backgroundColor: palette.cyan, borderRadius: 14, paddingVertical: 13, alignItems: "center" },
  saveDisabled: { opacity: 0.45 },
  saveText: { fontSize: 14, fontWeight: "900", color: palette.canvas },
  pressed: { opacity: 0.85 },
});

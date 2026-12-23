import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import { ProgressRing } from "@/components/progress-ring";
import { D } from "@/lib/design-tokens";
import { projectProgress, type Project } from "@/lib/projects-store";

const palette = { canvas: D.bgDeep, panel: D.panel, panelAlt: D.panelAlt, border: D.border, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, gold: D.gold, purple: D.purple, danger: D.danger };

/** تفاصيل الهدف: شغال بنفس الشكل سواء الهدف مربوط بسنة أو مفتوح. */
export function GoalDetailView({ t, goal, habits, year, coachAvailable, onBack, onToggleStep, onAddStep, onDelete, onEdit, onOpenCoach }: {
  t: (ar: string, en: string) => string;
  goal: Project;
  habits: { id: string; title: string }[];
  year: number;
  coachAvailable: boolean;
  onBack: () => void;
  onToggleStep: (stepId: string) => void;
  onAddStep: (title: string) => void;
  onDelete: () => void;
  onEdit: () => void;
  onOpenCoach: () => void;
}) {
  const [draft, setDraft] = useState("");
  const progress = projectProgress(goal);
  const isYear = goal.year === year;
  const linked = habits.filter((habit) => (goal.habitIds ?? []).includes(habit.id));
  const submit = () => {
    const clean = draft.trim();
    if (!clean) return;
    onAddStep(clean);
    setDraft("");
  };
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={styles.topRow}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t("رجوع", "Back")} style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <MaterialIcons name="arrow-forward" size={18} color={palette.emerald} />
          <Text style={styles.backText}>{t("رجوع", "Back")}</Text>
        </Pressable>
        <View style={[styles.chip, isYear ? styles.chipGold : styles.chipPurple]}>
          <Text style={[styles.chipText, { color: isYear ? palette.gold : palette.purple }]}>
            {isYear ? t(`هدف السنة · ${goal.year}`, `Year goal · ${goal.year}`) : t("هدف مفتوح · بدون سنة", "Open goal · no year")}
          </Text>
        </View>
      </View>

      <View style={styles.titleRow}>
        <Text style={styles.title}>{goal.name}</Text>
        <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={t("تعديل الهدف", "Edit goal")} style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}>
          <MaterialIcons name="edit" size={17} color={palette.cyan} />
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>{t("النتيجة النهائية", "The end result")}</Text>
        <Text style={styles.outcome}>{goal.outcome?.trim() || t("لسه مكتوبة — اضغط تعديل واكتبها في جملة واحدة.", "Not written yet — tap edit and write it in one line.")}</Text>
      </View>

      <View style={[styles.card, styles.progressCard]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.bigPercent, { color: isYear ? palette.emerald : palette.purple }]}>{progress.percent}%</Text>
          <Text style={styles.cardLabel}>{t(`${progress.done} من ${progress.total} خطوات · ${linked.length} عادة بتخدمه`, `${progress.done} of ${progress.total} steps · ${linked.length} habits`)}</Text>
        </View>
        <ProgressRing percent={progress.percent} size={62} color={isYear ? palette.cyan : palette.purple} />
      </View>

      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>{t("الخطوات", "Steps")}</Text>
        {coachAvailable ? (
          <Pressable onPress={onOpenCoach} accessibilityRole="button" accessibilityLabel={t("اقترح خطوات", "Suggest steps")} style={({ pressed }) => [styles.coachChip, pressed && styles.pressed]}>
            <MaterialIcons name="auto-awesome" size={13} color={palette.emerald} />
            <Text style={styles.coachChipText}>{t("اقترح خطوات", "Suggest steps")}</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.card}>
        {goal.steps.length === 0 ? <Text style={styles.cardLabel}>{t("مفيش خطوات لسه — ضيف أول خطوة تحت.", "No steps yet — add the first one below.")}</Text> : null}
        {goal.steps.map((step) => (
          <Pressable key={step.id} onPress={() => onToggleStep(step.id)} accessibilityRole="checkbox" accessibilityState={{ checked: step.done }} style={({ pressed }) => [styles.stepRow, pressed && styles.pressed]}>
            <View style={[styles.checkbox, step.done && styles.checkboxDone]}>
              {step.done ? <MaterialIcons name="check" size={13} color={palette.canvas} /> : null}
            </View>
            <Text style={[styles.stepText, step.done && styles.stepTextDone]}>{step.title}</Text>
          </Pressable>
        ))}
        <View style={styles.addRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={submit}
            placeholder={t("أضف خطوة للهدف", "Add a step")}
            placeholderTextColor={palette.muted}
            style={styles.input}
            returnKeyType="done"
          />
          <Pressable onPress={submit} accessibilityRole="button" accessibilityLabel={t("إضافة خطوة", "Add step")} style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}>
            <MaterialIcons name="add" size={18} color={palette.canvas} />
          </Pressable>
        </View>
      </View>

      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>{t("عادات بتخدم الهدف", "Habits serving this goal")}</Text>
        <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={t("اربط عادة", "Link a habit")} style={({ pressed }) => [pressed && styles.pressed]}>
          <Text style={styles.sectionAction}>{t("اربط عادة", "Link a habit")}</Text>
        </Pressable>
      </View>
      <View style={styles.card}>
        {linked.length === 0 ? (
          <Text style={styles.cardLabel}>{t("مفيش عادة مربوطة — اربط عادة موجودة عشان تتسجّل في الهدف لوحدها.", "No habit linked yet — link one so it counts toward this goal.")}</Text>
        ) : linked.map((habit) => (
          <View key={habit.id} style={styles.habitRow}>
            <MaterialIcons name="repeat" size={15} color={palette.cyan} />
            <Text style={styles.habitText}>{habit.title}</Text>
          </View>
        ))}
      </View>

      <Pressable onPress={onDelete} accessibilityRole="button" accessibilityLabel={t("حذف الهدف", "Delete goal")} style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}>
        <MaterialIcons name="delete-outline" size={16} color={palette.danger} />
        <Text style={styles.deleteText}>{t("حذف الهدف", "Delete goal")}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28, gap: 10 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 5, paddingVertical: 4 },
  backText: { fontSize: 11.5, fontWeight: "900", color: palette.emerald },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 4 },
  chipGold: { borderColor: "rgba(242,193,78,0.42)", backgroundColor: "rgba(242,193,78,0.14)" },
  chipPurple: { borderColor: "rgba(181,156,255,0.42)", backgroundColor: "rgba(181,156,255,0.14)" },
  chipText: { fontSize: 9.5, fontWeight: "900" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { flex: 1, fontSize: 22, fontWeight: "900", color: palette.ink },
  iconBtn: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(45,212,191,0.4)", backgroundColor: "rgba(45,212,191,0.12)" },
  card: { backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.border, borderRadius: 18, padding: 13, gap: 8 },
  progressCard: { flexDirection: "row", alignItems: "center", backgroundColor: palette.panelAlt },
  cardLabel: { fontSize: 10.5, fontWeight: "700", color: palette.muted, lineHeight: 16 },
  outcome: { fontSize: 13, fontWeight: "700", color: palette.ink, lineHeight: 21 },
  bigPercent: { fontSize: 26, fontWeight: "900" },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 2 },
  sectionTitle: { fontSize: 12, fontWeight: "900", color: palette.muted },
  sectionAction: { fontSize: 11, fontWeight: "900", color: palette.cyan },
  coachChip: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, borderWidth: 1, borderColor: "rgba(45,212,191,0.4)", backgroundColor: "rgba(45,212,191,0.12)", paddingHorizontal: 9, paddingVertical: 4 },
  coachChipText: { fontSize: 10, fontWeight: "900", color: palette.emerald },
  stepRow: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 5 },
  checkbox: { width: 19, height: 19, borderRadius: 6, borderWidth: 1.6, borderColor: palette.border, alignItems: "center", justifyContent: "center" },
  checkboxDone: { backgroundColor: palette.cyan, borderColor: palette.cyan },
  stepText: { flex: 1, fontSize: 12.5, fontWeight: "700", color: palette.ink, lineHeight: 19 },
  stepTextDone: { color: palette.muted, textDecorationLine: "line-through" },
  addRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  input: { flex: 1, minHeight: 40, borderRadius: 12, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.panelAlt, paddingHorizontal: 11, color: palette.ink, fontSize: 12, fontWeight: "700", textAlign: "right" },
  addBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: palette.cyan, alignItems: "center", justifyContent: "center" },
  habitRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 3 },
  habitText: { fontSize: 12, fontWeight: "700", color: palette.ink },
  deleteBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 11, borderRadius: 14, borderWidth: 1, borderColor: "rgba(239,83,80,0.4)" },
  deleteText: { fontSize: 11.5, fontWeight: "900", color: palette.danger },
  pressed: { opacity: 0.85 },
});

import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { TASK_PRIORITY_META, normalizeTaskPriority, type TaskPriority } from "@/lib/task-priority";
import { D } from "@/lib/design-tokens";

type HomeTask = {
  id: string;
  title: string;
  detail: string;
  energy: "high" | "medium" | "low";
  priority: TaskPriority;
  done: boolean;
  reschedules: number;
  steps?: { id: string; title: string; done: boolean }[];
  scheduledAt?: string;
};

type HomeTasksWidgetProps = {
  tasks: HomeTask[];
  isArabic: boolean;
  onAddTask: (title: string) => void;
  onToggleTask: (taskId: string) => void;
  onBreakFriction: (taskId: string) => void;
  /** المهمة اللي من غير موعد: التطبيق يقترح لها ساعة فاضية. */
  onSuggestTime?: (taskId: string) => void;
  onOpenTasks: () => void;
};

const colors = {
  obsidian: D.bg,
  glass: D.panelAlt,
  cyan: D.accent,
  emerald: D.accentSoft,
  coral: D.danger,
  amber: D.gold,
  ink: D.ink,
  muted: D.muted,
};

export function HomeTasksWidget({ tasks, isArabic, onAddTask, onToggleTask, onBreakFriction, onOpenTasks, onSuggestTime }: HomeTasksWidgetProps) {
  const [quickTitle, setQuickTitle] = useState("");
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const displayedTasks = useMemo(
    () => tasks.filter((task) => !task.done && task.energy !== "low").slice(0, 3),
    [tasks],
  );
  const completedCount = tasks.filter((task) => task.done).length;

  const submitQuickTask = () => {
    if (!quickTitle.trim()) return;
    onAddTask(quickTitle.trim());
    setQuickTitle("");
  };

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>{t("مهام اليوم", "Today’s tasks")}</Text>
        <Pressable onPress={onOpenTasks} style={({ pressed }) => [styles.allButton, pressed && styles.pressed]}>
          <Text style={styles.allButtonText}>{t("عرض الكل", "View all")}</Text>
          <MaterialIcons name="arrow-back" size={14} color={colors.cyan} />
        </Pressable>
      </View>

      <View style={styles.list}>
        {displayedTasks.length ? displayedTasks.map((task) => (
          <View key={task.id} style={styles.taskRow}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: false }}
              onPress={() => onToggleTask(task.id)}
              style={({ pressed }) => [styles.checkbox, pressed && styles.pressed]}
            >
              <MaterialIcons name="check" size={15} color={colors.cyan} />
            </Pressable>
            <View style={styles.taskCopy}>
              <Text style={styles.taskTitle} numberOfLines={1}>{task.title}</Text>
              {task.detail ? <Text style={styles.taskDetail} numberOfLines={1}>{task.detail}</Text> : null}
            </View>
            <View style={[styles.pill, { borderColor: TASK_PRIORITY_META[normalizeTaskPriority(task.priority)].color }]}>
              <Text style={[styles.pillText, { color: TASK_PRIORITY_META[normalizeTaskPriority(task.priority)].color }]}>
                {t(TASK_PRIORITY_META[normalizeTaskPriority(task.priority)].labelAr, TASK_PRIORITY_META[normalizeTaskPriority(task.priority)].labelEn)}
              </Text>
            </View>
            {!task.steps ? (
              <Pressable onPress={() => onBreakFriction(task.id)} style={({ pressed }) => [styles.frictionButton, pressed && styles.pressed]}>
                <MaterialIcons name="auto-awesome" size={14} color={colors.cyan} />
              </Pressable>
            ) : null}
            {!task.scheduledAt && onSuggestTime ? (
              <Pressable
                onPress={() => onSuggestTime(task.id)}
                style={({ pressed }) => [styles.suggestButton, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={t("اقترح وقت للمهمة", "Suggest a time")}
              >
                <MaterialIcons name="schedule" size={13} color={colors.amber} />
                <Text style={styles.suggestText}>{t("وقت", "Time")}</Text>
              </Pressable>
            ) : null}
          </View>
        )) : <View style={styles.empty}><MaterialIcons name="task-alt" size={22} color={colors.emerald} /><Text style={styles.emptyText}>{t("كل المهام الحرجة تحت السيطرة.", "Your critical tasks are under control.")}</Text></View>}
      </View>

      <View style={styles.footerRow}>
        <View style={styles.quickAdd}>
          <TextInput
            value={quickTitle}
            onChangeText={setQuickTitle}
            placeholder={t("أضف مهمة سريعة…", "Quick add a task…")}
            placeholderTextColor={colors.muted}
            style={styles.input}
            textAlign={isArabic ? "right" : "left"}
            onSubmitEditing={submitQuickTask}
            returnKeyType="done"
          />
          <Pressable onPress={submitQuickTask} style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}>
            <MaterialIcons name="add" size={19} color={colors.obsidian} />
          </Pressable>
        </View>
        <Text style={styles.counter}>{t(`${completedCount}/${tasks.length} خلصت`, `${completedCount}/${tasks.length} done`)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.glass, borderRadius: 20, borderWidth: 1, borderColor: "rgba(45,212,191,0.16)", padding: 14, gap: 11 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  title: { color: colors.ink, fontSize: 16, fontWeight: "900" },
  allButton: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 9, backgroundColor: "rgba(45,212,191,0.10)" },
  allButtonText: { color: colors.cyan, fontSize: 10, fontWeight: "800" },
  list: { gap: 7 },
  taskRow: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 10, paddingVertical: 9, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.035)", borderWidth: 1, borderColor: "rgba(255,255,255,0.05)" },
  checkbox: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: colors.cyan, alignItems: "center", justifyContent: "center", backgroundColor: "transparent" },
  taskCopy: { flex: 1, minWidth: 0, alignItems: "flex-end" },
  taskTitle: { color: colors.ink, fontSize: 12.5, fontWeight: "800", textAlign: "right" },
  taskDetail: { color: colors.muted, fontSize: 9.5, marginTop: 3, textAlign: "right" },
  pill: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, borderWidth: 1 },
  pillHigh: { backgroundColor: "rgba(242,193,78,0.12)", borderColor: "rgba(242,193,78,0.32)" },
  pillNormal: { backgroundColor: "rgba(255,255,255,0.04)", borderColor: "rgba(255,255,255,0.08)" },
  pillText: { fontSize: 9, fontWeight: "800" },
  pillTextHigh: { color: colors.amber },
  pillTextNormal: { color: colors.muted },
  suggestButton: { flexDirection: "row-reverse", alignItems: "center", gap: 3, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: "rgba(242,193,78,0.35)" },
  suggestText: { color: colors.amber, fontSize: 9.5, fontWeight: "900" },
  frictionButton: { width: 26, height: 26, borderRadius: 8, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(45,212,191,0.30)" },
  empty: { minHeight: 62, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  emptyText: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  footerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  quickAdd: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, padding: 5, borderRadius: 13, backgroundColor: "rgba(4,14,26,0.72)", borderWidth: 1, borderColor: "rgba(255,255,255,0.07)" },
  input: { flex: 1, minHeight: 32, paddingHorizontal: 8, color: colors.ink, fontSize: 11.5 },
  addButton: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.cyan },
  counter: { color: colors.muted, fontSize: 9.5, fontWeight: "700" },
  pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
});

import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import { ProgressRing } from "@/components/progress-ring";
import { D } from "@/lib/design-tokens";
import { projectProgress, sortProjects, type Project } from "@/lib/projects-store";

const palette = { canvas: D.bgDeep, panel: D.panel, panelAlt: D.panelAlt, border: D.border, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, gold: D.gold, purple: D.purple };

type Filter = "all" | "year" | "open" | "done";

/** شاشة «الأهداف»: أهداف السنة والأهداف المفتوحة والمخلّصة في قايمة واحدة. */
export function GoalsView({ t, goals, year, onOpenGoal, onAddGoal }: {
  t: (ar: string, en: string) => string;
  goals: Project[];
  year: number;
  onOpenGoal: (id: string) => void;
  onAddGoal: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const ordered = useMemo(() => sortProjects(goals), [goals]);
  const yearGoals = ordered.filter((goal) => goal.year === year && goal.status !== "done");
  const openGoals = ordered.filter((goal) => (goal.year === null || goal.year === undefined) && goal.status !== "done");
  const doneGoals = ordered.filter((goal) => goal.status === "done");
  const filters: { key: Filter; label: string }[] = [
    { key: "all", label: t("الكل", "All") },
    { key: "year", label: t("السنة", "Year") },
    { key: "open", label: t("مفتوحة", "Open") },
    { key: "done", label: t("خلصت", "Done") },
  ];
  const showYear = filter === "all" || filter === "year";
  const showOpen = filter === "all" || filter === "open";
  const showDone = filter === "all" || filter === "done";

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{t("الأهداف", "Goals")}</Text>
          <Text style={styles.sub}>{t("أهداف السنة والأهداف المفتوحة في مكان واحد.", "Year goals and open goals in one place.")}</Text>
        </View>
        <Pressable onPress={onAddGoal} accessibilityRole="button" accessibilityLabel={t("هدف جديد", "New goal")} style={({ pressed }) => [styles.fab, pressed && styles.pressed]}>
          <MaterialIcons name="add" size={22} color={palette.canvas} />
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {filters.map((item) => (
          <Pressable key={item.key} onPress={() => setFilter(item.key)} accessibilityRole="button" accessibilityState={{ selected: filter === item.key }} style={({ pressed }) => [styles.filterChip, filter === item.key && styles.filterChipActive, pressed && styles.pressed]}>
            <Text style={[styles.filterText, filter === item.key && styles.filterTextActive]}>{item.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {showYear ? (
        <>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>{t(`أهداف ${year}`, `${year} goals`)}</Text>
            <View style={styles.chipGold}><Text style={styles.chipGoldText}>{t("مرتبطة بسنة", "Year-linked")}</Text></View>
          </View>
          {yearGoals.length === 0 ? <EmptyLine t={t} text={t("مفيش هدف مربوط بالسنة دي.", "No goal linked to this year.")} /> : yearGoals.map((goal) => (
            <GoalCard key={goal.id} goal={goal} t={t} kind="year" onPress={() => onOpenGoal(goal.id)} />
          ))}
        </>
      ) : null}

      {showOpen ? (
        <>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>{t("أهداف مفتوحة", "Open goals")}</Text>
            <View style={styles.chipPurple}><Text style={styles.chipPurpleText}>{t("بدون سنة", "No year")}</Text></View>
          </View>
          {openGoals.length === 0 ? <EmptyLine t={t} text={t("مفيش أهداف مفتوحة.", "No open goals.")} /> : openGoals.map((goal) => (
            <GoalCard key={goal.id} goal={goal} t={t} kind="open" onPress={() => onOpenGoal(goal.id)} />
          ))}
        </>
      ) : null}

      {showDone ? (
        <>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>{t("خلصت", "Done")}</Text>
            <View style={styles.chipMuted}><Text style={styles.chipMutedText}>{t(`${doneGoals.length} هدف`, `${doneGoals.length} goals`)}</Text></View>
          </View>
          {doneGoals.length === 0 ? <EmptyLine t={t} text={t("لسه مفيش هدف خلص.", "No finished goals yet.")} /> : doneGoals.map((goal) => (
            <GoalCard key={goal.id} goal={goal} t={t} kind="done" onPress={() => onOpenGoal(goal.id)} />
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

function EmptyLine({ t, text }: { t: (ar: string, en: string) => string; text: string }) {
  return (
    <View style={styles.emptyLine}>
      <MaterialIcons name="remove-circle-outline" size={16} color={palette.muted} />
      <Text style={styles.emptyLineText}>{text}</Text>
    </View>
  );
}

function GoalCard({ goal, t, kind, onPress }: { goal: Project; t: (ar: string, en: string) => string; kind: "year" | "open" | "done"; onPress: () => void }) {
  const progress = projectProgress(goal);
  const next = goal.steps.find((step) => !step.done);
  const habits = goal.habitIds?.length ?? 0;
  const accent = kind === "year" ? palette.gold : kind === "open" ? palette.purple : palette.muted;
  const meta = [
    t(`${progress.done} من ${progress.total} خطوات`, `${progress.done} of ${progress.total} steps`),
    habits > 0 ? t(`${habits} عادة`, `${habits} habits`) : t("بدون عادات", "no habits"),
    next ? t(`الجاية: ${next.title}`, `Next: ${next.title}`) : t("كل الخطوات خلصت", "all steps done"),
  ].join(" · ");
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={goal.name} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={[styles.accent, { backgroundColor: accent }]} />
      <View style={styles.cardHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardName}>{goal.name}</Text>
          <Text style={styles.cardMeta} numberOfLines={2}>{meta}</Text>
        </View>
        <ProgressRing percent={progress.percent} size={48} color={kind === "open" ? palette.purple : kind === "done" ? palette.emerald : palette.cyan} muted={kind === "done"} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28, gap: 10 },
  head: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  title: { fontSize: 23, fontWeight: "900", color: palette.ink },
  sub: { fontSize: 11.5, fontWeight: "700", color: palette.muted, marginTop: 2 },
  fab: { width: 38, height: 38, borderRadius: 19, backgroundColor: palette.cyan, alignItems: "center", justifyContent: "center" },
  filters: { flexDirection: "row", gap: 6, paddingVertical: 2 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: "rgba(126,150,168,0.24)", backgroundColor: "rgba(126,150,168,0.1)" },
  filterChipActive: { borderColor: "rgba(45,212,191,0.45)", backgroundColor: "rgba(45,212,191,0.16)" },
  filterText: { fontSize: 11, fontWeight: "900", color: "#9FB3C2" },
  filterTextActive: { color: palette.emerald },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 },
  sectionTitle: { fontSize: 12, fontWeight: "900", color: palette.muted },
  chipGold: { borderRadius: 999, borderWidth: 1, borderColor: "rgba(242,193,78,0.42)", backgroundColor: "rgba(242,193,78,0.14)", paddingHorizontal: 8, paddingVertical: 3 },
  chipGoldText: { fontSize: 9.5, fontWeight: "900", color: palette.gold },
  chipPurple: { borderRadius: 999, borderWidth: 1, borderColor: "rgba(181,156,255,0.42)", backgroundColor: "rgba(181,156,255,0.14)", paddingHorizontal: 8, paddingVertical: 3 },
  chipPurpleText: { fontSize: 9.5, fontWeight: "900", color: palette.purple },
  chipMuted: { borderRadius: 999, borderWidth: 1, borderColor: "rgba(126,150,168,0.26)", backgroundColor: "rgba(126,150,168,0.1)", paddingHorizontal: 8, paddingVertical: 3 },
  chipMutedText: { fontSize: 9.5, fontWeight: "900", color: "#9FB3C2" },
  card: { backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.border, borderRadius: 18, padding: 13, overflow: "hidden" },
  accent: { position: "absolute", top: 0, bottom: 0, right: 0, width: 3 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  cardName: { fontSize: 14.5, fontWeight: "900", color: palette.ink },
  cardMeta: { fontSize: 10.5, fontWeight: "700", color: "#9FB3C2", marginTop: 4, lineHeight: 16 },
  emptyLine: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8 },
  emptyLineText: { fontSize: 11, fontWeight: "700", color: palette.muted },
  pressed: { opacity: 0.85 },
});

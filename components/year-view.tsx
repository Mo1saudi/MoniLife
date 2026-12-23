import AsyncStorage from "@react-native-async-storage/async-storage";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import { ProgressRing } from "@/components/progress-ring";
import { D } from "@/lib/design-tokens";
import type { YearSummary } from "@/lib/goal-year";
import { projectProgress, type Project } from "@/lib/projects-store";

const palette = { canvas: D.bgDeep, panel: D.panel, panelAlt: D.panelAlt, border: D.border, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, gold: D.gold, purple: D.purple };

/** تاب «السنة»: خطة السنة كلها في شاشة واحدة — النسبة، الشهور، وأهداف السنة. */
export function YearView({ t, summary, onOpenGoal, onOpenGoals }: {
  t: (ar: string, en: string) => string;
  summary: YearSummary;
  onOpenGoal: (id: string) => void;
  onOpenGoals: () => void;
}) {
  const [reviewOpen, setReviewOpen] = useState(false);
  const months = summary.months;
  const currentMonth = new Date().getMonth();
  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{t("السنة", "Year")}</Text>
          <Text style={styles.sub}>
            {t(`خطتك لـ ${summary.year} · يوم ${summary.dayNumber} من ${summary.days}`, `Your ${summary.year} plan · day ${summary.dayNumber} of ${summary.days}`)}
          </Text>
        </View>
        <View style={styles.yearPill}>
          <Text style={styles.yearPillText}>{summary.year}</Text>
        </View>
      </View>

      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View>
            <Text style={styles.heroLabel}>{t("إنجاز السنة لحد النهاردة", "Year progress so far")}</Text>
            <Text style={styles.heroValue}>{summary.percent}%</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={styles.heroDays}>{summary.daysLeft}</Text>
            <Text style={styles.heroLabel}>{t("يوم فاضل", "days left")}</Text>
          </View>
        </View>

        <View style={styles.bars}>
          {months.map((month) => (
            <View key={month.index} style={styles.barSlot}>
              <View
                style={[
                  styles.bar,
                  { height: Math.max(4, Math.round((month.share / 100) * 34)) },
                  month.index === currentMonth ? styles.barNow : month.share === 0 ? styles.barEmpty : null,
                ]}
              />
            </View>
          ))}
        </View>
        <View style={styles.barLabels}>
          <Text style={styles.barLabel}>{months[0]?.label}</Text>
          <Text style={styles.barLabel}>{months[3]?.label}</Text>
          <Text style={styles.barLabel}>{months[6]?.label}</Text>
          <Text style={styles.barLabel}>{months[9]?.label}</Text>
          <Text style={styles.barLabel}>{months[11]?.label}</Text>
        </View>

        <View style={styles.stats}>
          <Stat value={String(summary.yearGoals.length)} label={t("أهداف السنة", "year goals")} />
          <Stat value={String(summary.linkedHabits)} label={t("عادات مرتبطة", "linked habits")} />
          <Stat value={String(summary.stepsDone)} label={t("خطوات خلصت", "steps done")} />
        </View>
      </View>

      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>{t("أهداف السنة", "Year goals")}</Text>
        <Pressable onPress={onOpenGoals} accessibilityRole="button" accessibilityLabel={t("كل الأهداف", "All goals")}>
          <Text style={styles.sectionAction}>{t("الكل", "All")}</Text>
        </Pressable>
      </View>

      {summary.yearGoals.length === 0 ? (
        <Pressable onPress={onOpenGoals} accessibilityRole="button" style={({ pressed }) => [styles.emptyCard, pressed && styles.pressed]}>
          <MaterialIcons name="flag" size={22} color={palette.cyan} />
          <Text style={styles.emptyTitle}>{t("لسه مفيش هدف للسنة", "No goal for this year yet")}</Text>
          <Text style={styles.emptyHint}>{t("حدد هدف السنة، وقسّمه خطوات، واربطه بعادات تخدمه.", "Set this year's goal, split it into steps, and link habits that serve it.")}</Text>
        </Pressable>
      ) : (
        summary.yearGoals.slice(0, 3).map((goal) => <YearGoalCard key={goal.id} goal={goal} t={t} onPress={() => onOpenGoal(goal.id)} />)
      )}

      <Pressable onPress={() => setReviewOpen(true)} accessibilityRole="button" accessibilityLabel={t("مراجعة نص السنة", "Mid-year review")} style={({ pressed }) => [styles.reviewCard, pressed && styles.pressed]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.reviewTitle}>{t("مراجعة نص السنة", "Mid-year review")}</Text>
          <Text style={styles.reviewHint}>{t("3 أسئلة قصيرة: إيه اللي ماشي؟ وإيه اللي محتاج يتغيّر؟", "Three short questions: what is working, and what needs to change?")}</Text>
        </View>
        <MaterialIcons name="chevron-left" size={20} color={palette.purple} />
      </Pressable>
      <YearReviewModal t={t} year={summary.year} visible={reviewOpen} onClose={() => setReviewOpen(false)} />
    </ScrollView>
  );
}

/** مراجعة نص السنة: 3 أسئلة بتتحفظ على الجهاز، وبترجع تظهر في يونيو كل سنة. */
function YearReviewModal({ t, year, visible, onClose }: { t: (ar: string, en: string) => string; year: number; visible: boolean; onClose: () => void }) {
  const [answers, setAnswers] = useState({ working: "", change: "", next: "" });
  const storageKey = `omni.year-review.${year}`;
  useEffect(() => {
    if (!visible) return;
    void AsyncStorage.getItem(storageKey).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as Partial<typeof answers>;
        setAnswers({ working: parsed.working ?? "", change: parsed.change ?? "", next: parsed.next ?? "" });
      } catch {
        // مراجعة قديمة بايظة — منعملش حاجة.
      }
    }).catch(() => undefined);
  }, [visible, storageKey]);
  const questions: { key: keyof typeof answers; label: string }[] = [
    { key: "working", label: t("إيه اللي ماشي كويس لحد دلوقتي؟", "What is working so far?") },
    { key: "change", label: t("إيه اللي محتاج يتغيّر في نص السنة التانية؟", "What needs to change in the second half?") },
    { key: "next", label: t("إيه أهم خطوة واحدة الشهر الجاي؟", "What is the one most important step next month?") },
  ];
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.reviewSheet}>
          <View style={styles.reviewHead}>
            <Text style={styles.reviewTitle}>{t(`مراجعة نص ${year}`, `${year} mid-year review`)}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("إغلاق", "Close")} hitSlop={10}>
              <MaterialIcons name="close" size={20} color={palette.muted} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ gap: 10 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {questions.map((question) => (
              <View key={question.key} style={{ gap: 5 }}>
                <Text style={styles.reviewHint}>{question.label}</Text>
                <TextInput
                  value={answers[question.key]}
                  onChangeText={(value) => setAnswers((current) => ({ ...current, [question.key]: value }))}
                  multiline
                  textAlign="right"
                  placeholder={t("اكتب هنا…", "Write here…")}
                  placeholderTextColor={palette.muted}
                  style={styles.reviewInput}
                />
              </View>
            ))}
          </ScrollView>
          <Pressable
            onPress={() => { void AsyncStorage.setItem(storageKey, JSON.stringify(answers)).catch(() => undefined); onClose(); }}
            accessibilityRole="button"
            accessibilityLabel={t("حفظ المراجعة", "Save review")}
            style={({ pressed }) => [styles.reviewSave, pressed && styles.pressed]}
          >
            <Text style={styles.reviewSaveText}>{t("حفظ المراجعة", "Save review")}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function YearGoalCard({ goal, t, onPress }: { goal: Project; t: (ar: string, en: string) => string; onPress: () => void }) {
  const progress = projectProgress(goal);
  const next = goal.steps.find((step) => !step.done);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={goal.name} style={({ pressed }) => [styles.goalCard, pressed && styles.pressed]}>
      <View style={styles.goalAccent} />
      <View style={styles.goalHead}>
        <View style={{ flex: 1 }}>
          <View style={styles.chipGold}><Text style={styles.chipGoldText}>{t("هدف السنة", "Year goal")}</Text></View>
          <Text style={styles.goalName}>{goal.name}</Text>
          <Text style={styles.goalNext} numberOfLines={2}>
            {next ? t(`الخطوة الجاية: ${next.title}`, `Next: ${next.title}`) : t("كل الخطوات خلصت — اقفله وابدأ غيره.", "All steps done — close it and start another.")}
          </Text>
        </View>
        <ProgressRing percent={progress.percent} size={54} />
      </View>
      <Text style={styles.goalMeta}>{t(`${progress.done} من ${progress.total} خطوات`, `${progress.done} of ${progress.total} steps`)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28, gap: 12 },
  head: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  title: { fontSize: 23, fontWeight: "900", color: palette.ink },
  sub: { fontSize: 11.5, fontWeight: "700", color: palette.muted, marginTop: 2 },
  yearPill: { borderRadius: 999, borderWidth: 1, borderColor: "rgba(45,212,191,0.4)", backgroundColor: "rgba(45,212,191,0.12)", paddingHorizontal: 12, paddingVertical: 6 },
  yearPillText: { color: palette.emerald, fontSize: 12, fontWeight: "900" },
  hero: { backgroundColor: palette.panel, borderWidth: 1, borderColor: "rgba(45,212,191,0.32)", borderRadius: 22, padding: 14 },
  heroTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  heroLabel: { fontSize: 10.5, fontWeight: "700", color: palette.muted },
  heroValue: { fontSize: 34, fontWeight: "900", color: palette.emerald, marginTop: 2 },
  heroDays: { fontSize: 20, fontWeight: "900", color: palette.ink },
  bars: { flexDirection: "row", alignItems: "flex-end", height: 38, gap: 5, marginTop: 12 },
  barSlot: { flex: 1, alignItems: "center", justifyContent: "flex-end" },
  bar: { width: "100%", borderRadius: 4, backgroundColor: palette.cyan },
  barNow: { backgroundColor: palette.gold },
  barEmpty: { backgroundColor: "#12283D" },
  barLabels: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 },
  barLabel: { fontSize: 9.5, fontWeight: "700", color: palette.muted },
  stats: { flexDirection: "row", gap: 6, marginTop: 11 },
  stat: { flex: 1, alignItems: "center", paddingVertical: 6, borderRadius: 12, borderWidth: 1, borderColor: "rgba(28,59,86,0.9)", backgroundColor: "rgba(5,15,28,0.5)" },
  statValue: { fontSize: 14, fontWeight: "900", color: palette.ink },
  statLabel: { fontSize: 9, fontWeight: "700", color: palette.muted, marginTop: 1 },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 2 },
  sectionTitle: { fontSize: 12, fontWeight: "900", color: palette.muted },
  sectionAction: { fontSize: 11, fontWeight: "900", color: palette.cyan },
  goalCard: { backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.border, borderRadius: 18, padding: 13, overflow: "hidden" },
  goalAccent: { position: "absolute", top: 0, bottom: 0, right: 0, width: 3, backgroundColor: palette.gold, opacity: 0.9 },
  goalHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  chipGold: { alignSelf: "flex-start", borderRadius: 999, borderWidth: 1, borderColor: "rgba(242,193,78,0.42)", backgroundColor: "rgba(242,193,78,0.14)", paddingHorizontal: 8, paddingVertical: 3 },
  chipGoldText: { fontSize: 9.5, fontWeight: "900", color: palette.gold },
  goalName: { fontSize: 14.5, fontWeight: "900", color: palette.ink, marginTop: 6 },
  goalNext: { fontSize: 10.5, fontWeight: "700", color: "#9FB3C2", marginTop: 4, lineHeight: 16 },
  goalMeta: { fontSize: 10, fontWeight: "700", color: palette.muted, marginTop: 8 },
  emptyCard: { alignItems: "center", gap: 6, padding: 18, borderRadius: 18, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(45,212,191,0.4)", backgroundColor: palette.panelAlt },
  emptyTitle: { fontSize: 13, fontWeight: "900", color: palette.ink },
  emptyHint: { fontSize: 10.5, fontWeight: "700", color: palette.muted, textAlign: "center", lineHeight: 16 },
  reviewCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: 13, borderRadius: 18, borderWidth: 1, borderColor: "rgba(181,156,255,0.35)", backgroundColor: palette.panelAlt },
  reviewTitle: { fontSize: 13, fontWeight: "900", color: palette.ink },
  reviewHint: { fontSize: 10, fontWeight: "700", color: palette.muted, marginTop: 2, lineHeight: 15 },
  pressed: { opacity: 0.85 },
  backdrop: { flex: 1, backgroundColor: "rgba(5,15,28,0.8)", justifyContent: "flex-end" },
  reviewSheet: { maxHeight: "88%", backgroundColor: palette.panel, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderColor: palette.border, padding: 16, gap: 12 },
  reviewHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  reviewInput: { minHeight: 60, borderRadius: 12, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.panelAlt, paddingHorizontal: 11, paddingTop: 9, color: palette.ink, fontSize: 12, fontWeight: "700", textAlignVertical: "top" },
  reviewSave: { backgroundColor: palette.cyan, borderRadius: 14, paddingVertical: 13, alignItems: "center" },
  reviewSaveText: { fontSize: 13.5, fontWeight: "900", color: palette.canvas },
});

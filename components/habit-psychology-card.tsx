import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { habitMomentum, habitMomentumCopy, habitWeek, habitWeekStats, smallestStep, weekdayName, type HabitLike } from "@/lib/habit-psychology";
import { D } from "@/lib/design-tokens";

const colors = { cyan: D.accent, emerald: D.accentSoft, amber: D.gold, muted: D.muted, card: D.panelAlt, panel: D.panel, ink: D.ink, coral: D.danger, purple: D.purple };

const WEEKDAY_LETTERS_AR = ["ح", "ن", "ث", "ر", "خ", "ج", "س"];
const WEEKDAY_LETTERS_EN = ["S", "M", "T", "W", "T", "F", "S"];

type Props = {
  t: (ar: string, en: string) => string;
  isArabic: boolean;
  habits: HabitLike[];
  onComplete: (id: string) => void;
  onReset?: (id: string) => void;
};

/** Keeps one habit in focus: the small step, the week at a glance, and a comeback instead of a guilt trip. */
export function HabitPsychologyCard({ t, isArabic, habits, onComplete, onReset }: Props) {
  const focus = useMemo(() => habits.find((habit) => !habit.emergency) ?? habits[0], [habits]);
  const stats = useMemo(() => habitWeekStats(habits), [habits]);
  const week = useMemo(() => (focus ? habitWeek(focus) : []), [focus]);
  const momentum = useMemo(() => (focus ? habitMomentum(focus) : null), [focus]);

  if (!focus || !momentum) return null;

  const copy = habitMomentumCopy(momentum, isArabic);
  const letters = isArabic ? WEEKDAY_LETTERS_AR : WEEKDAY_LETTERS_EN;
  const days = (value: number) => value.toLocaleString(isArabic ? "ar-EG-u-nu-latn" : "en-US");
  const bestDay = stats.bestWeekday === null ? t("لسه", "not yet") : weekdayName(stats.bestWeekday, isArabic);

  return <View style={styles.wrap}>
    <View style={styles.head}>
      <View style={{ flex: 1 }}>
        <Text style={styles.heading}>{t("عاداتك", "Your habits")}</Text>
        <Text style={styles.subheading}>{t("نظام بيخلي الحفاظ على العادة أسهل.", "A system that makes keeping a habit easier.")}</Text>
      </View>
      <View style={styles.badge}><Text style={styles.badgeText}>{t("مثال: الصلاة", "e.g. prayer")}</Text></View>
    </View>

    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{focus.title}</Text>
          <Text style={styles.streakLine}>{isArabic ? `${days(Math.max(0, focus.streak))} أيام ورا بعض` : `${days(Math.max(0, focus.streak))} days in a row`}</Text>
        </View>
        <View style={styles.streakPill}>
          <Text style={styles.streakNumber}>{days(Math.max(0, focus.streak))}</Text>
        </View>
      </View>

      <View style={styles.week}>
        {week.map((day, index) => <View key={day.key} style={styles.dayColumn}>
          <View style={[styles.dayDot, day.state === "done" && styles.dayDotDone, day.state === "today" && styles.dayDotToday, day.state === "missed" && styles.dayDotMissed]}>
            <Text style={[styles.dayMark, day.state === "done" && styles.dayMarkDone]}>{day.state === "done" ? "✓" : day.state === "missed" ? "·" : ""}</Text>
          </View>
          <Text style={styles.dayLetter}>{letters[(day.weekday + (isArabic ? 0 : 0)) % 7] ?? ""}{index === 6 ? "" : ""}</Text>
        </View>)}
      </View>

      <View style={styles.stepBox}>
        <Text style={styles.stepLabel}>{t("خطوة النهاردة", "Today's step")}</Text>
        <Text style={styles.stepText}>{smallestStep(focus, isArabic)}</Text>
      </View>

      <View style={styles.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("خلصتها", "I did it")} onPress={() => onComplete(focus.id)} style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
          <Text style={styles.primaryText}>{momentum.kind === "celebrate" ? t("سجّلها كمان مرة", "Log it again") : t("خلصتها", "I did it")}</Text>
        </Pressable>
        {momentum.kind === "comeback" && onReset ? <Pressable accessibilityRole="button" accessibilityLabel={t("أبدأ من جديد", "Start again")} onPress={() => onReset(focus.id)} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
          <Text style={styles.secondaryText}>{t("أبدأ من جديد", "Start again")}</Text>
        </Pressable> : null}
      </View>

      <View style={[styles.banner, momentum.kind === "comeback" ? styles.bannerComeback : styles.bannerWin]}>
        <Text style={[styles.bannerTitle, { color: momentum.kind === "comeback" ? colors.purple : colors.emerald }]}>{copy.title}</Text>
        <Text style={styles.bannerBody}>{copy.body}</Text>
      </View>
    </View>

    <View style={styles.summary}>
      <Text style={styles.summaryTitle}>{t("الأسبوع ده", "This week")}</Text>
      <View style={styles.summaryRow}>
        <View style={styles.summaryCell}><Text style={styles.summaryValue}>{isArabic ? `${days(stats.completedOf7)} من 7` : `${days(stats.completedOf7)} of 7`}</Text><Text style={styles.summaryLabel}>{t("أيام اتسجلت", "days logged")}</Text></View>
        <View style={styles.summaryCell}><Text style={styles.summaryValue}>{days(stats.longestStreak)}</Text><Text style={styles.summaryLabel}>{t("أطول سلسلة", "longest streak")}</Text></View>
        <View style={styles.summaryCell}><Text style={styles.summaryValue}>{bestDay}</Text><Text style={styles.summaryLabel}>{t("أفضل يوم", "best day")}</Text></View>
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 9, marginBottom: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  heading: { color: colors.ink, fontSize: 16, fontWeight: "900" },
  subheading: { color: colors.muted, fontSize: 10, marginTop: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: "rgba(242,193,78,0.12)", borderWidth: 1, borderColor: "rgba(242,193,78,0.35)" },
  badgeText: { color: colors.amber, fontSize: 10, fontWeight: "800" },
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(45,212,191,0.28)", borderRadius: 18, padding: 13, gap: 11 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { color: colors.ink, fontSize: 14, fontWeight: "900" },
  streakLine: { color: colors.muted, fontSize: 10, marginTop: 2 },
  streakPill: { minWidth: 34, height: 34, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(242,193,78,0.14)", borderWidth: 1, borderColor: "rgba(242,193,78,0.4)" },
  streakNumber: { color: colors.amber, fontSize: 14, fontWeight: "900" },
  week: { flexDirection: "row", justifyContent: "space-between", gap: 4 },
  dayColumn: { alignItems: "center", gap: 4, flex: 1 },
  dayDot: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", backgroundColor: "rgba(255,255,255,0.03)" },
  dayDotDone: { backgroundColor: "rgba(45,212,191,0.18)", borderColor: "rgba(45,212,191,0.65)" },
  dayDotToday: { borderColor: colors.cyan, borderWidth: 2 },
  dayDotMissed: { borderColor: "rgba(181,156,255,0.35)" },
  dayMark: { color: colors.muted, fontSize: 12, fontWeight: "900" },
  dayMarkDone: { color: colors.emerald },
  dayLetter: { color: colors.muted, fontSize: 10, fontWeight: "800" },
  stepBox: { padding: 10, borderRadius: 12, backgroundColor: "rgba(45,212,191,0.06)", borderWidth: 1, borderColor: "rgba(45,212,191,0.18)", gap: 3 },
  stepLabel: { color: colors.muted, fontSize: 10, fontWeight: "800" },
  stepText: { color: colors.ink, fontSize: 12, fontWeight: "800", lineHeight: 18 },
  actions: { flexDirection: "row", gap: 7 },
  primary: { flex: 1, minHeight: 38, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.18)", borderWidth: 1, borderColor: "rgba(45,212,191,0.6)" },
  primaryText: { color: colors.emerald, fontSize: 12, fontWeight: "900" },
  secondary: { flex: 1, minHeight: 38, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(181,156,255,0.12)", borderWidth: 1, borderColor: "rgba(181,156,255,0.45)" },
  secondaryText: { color: colors.purple, fontSize: 12, fontWeight: "900" },
  banner: { borderRadius: 12, padding: 10, gap: 3, borderWidth: 1 },
  bannerWin: { backgroundColor: "rgba(94,234,212,0.07)", borderColor: "rgba(94,234,212,0.28)" },
  bannerComeback: { backgroundColor: "rgba(181,156,255,0.07)", borderColor: "rgba(181,156,255,0.28)" },
  bannerTitle: { fontSize: 12, fontWeight: "900" },
  bannerBody: { color: colors.muted, fontSize: 10, lineHeight: 16 },
  summary: { backgroundColor: colors.panel, borderRadius: 14, padding: 11, gap: 8, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" },
  summaryTitle: { color: colors.ink, fontSize: 12, fontWeight: "900" },
  summaryRow: { flexDirection: "row", gap: 8 },
  summaryCell: { flex: 1, gap: 2 },
  summaryValue: { color: colors.cyan, fontSize: 14, fontWeight: "900" },
  summaryLabel: { color: colors.muted, fontSize: 10 },
  pressed: { opacity: 0.7, transform: [{ scale: 0.99 }] },
});

import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { D } from "@/lib/design-tokens";

type HomeHabit = { id: string; title: string; category: string; streak: number; emergency: boolean };

type HomeHabitsWidgetProps = {
  habits: HomeHabit[];
  completedIds: string[];
  isArabic: boolean;
  onCompleteHabit: (habitId: string) => void;
  onOpenHabits: () => void;
};

const colors = { glass: D.panelAlt, cyan: D.accent, emerald: D.accentSoft, amber: D.gold, ink: D.ink, muted: D.muted, track: "#123049" };

const HABIT_ICONS: Record<string, keyof typeof MaterialIcons.glyphMap> = {
  "صحة": "favorite-border",
  "تطوير": "menu-book",
  "شخصي": "self-improvement",
  "عمل": "work-outline",
  "مال": "savings",
};

function habitIcon(category: string): keyof typeof MaterialIcons.glyphMap {
  return HABIT_ICONS[category] ?? "self-improvement";
}

export function HomeHabitsWidget({ habits, completedIds, isArabic, onCompleteHabit, onOpenHabits }: HomeHabitsWidgetProps) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const maxStreak = Math.max(0, ...habits.map((habit) => habit.streak));
  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>{t("عادات اليوم", "Today’s habits")}</Text>
        <Pressable onPress={onOpenHabits} style={({ pressed }) => [styles.allButton, pressed && styles.pressed]}>
          <Text style={styles.allButtonText}>{t("عرض الكل", "View all")}</Text>
          <MaterialIcons name="arrow-back" size={14} color={colors.cyan} />
        </Pressable>
      </View>

      <View style={styles.list}>
        {habits.map((habit) => {
          const completed = completedIds.includes(habit.id);
          const filled = Math.max(completed ? 1 : 0, Math.min(7, habit.streak));
          return (
            <Pressable key={habit.id} onPress={() => onCompleteHabit(habit.id)} style={({ pressed }) => [styles.habitRow, pressed && styles.pressed]}>
              <View style={[styles.habitIcon, completed && styles.habitIconComplete]}>
                <MaterialIcons name={completed ? "check" : habitIcon(habit.category)} size={18} color={completed ? D.bg : colors.cyan} />
              </View>
              <View style={styles.habitBody}>
                <Text style={styles.habitTitle} numberOfLines={1}>{habit.title}</Text>
                <Text style={styles.habitMeta}>{completed ? t("تم اليوم", "Done today") : t(`${habit.streak} يوم متواصل`, `${habit.streak}-day streak`)}</Text>
                <View style={styles.dots}>
                  {Array.from({ length: 7 }).map((_, index) => (
                    <View key={index} style={[styles.dot, index < filled && styles.dotFilled]} />
                  ))}
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${Math.round((filled / 7) * 100)}%` }]} />
                </View>
              </View>
              <View style={[styles.streakPill, completed && styles.streakPillDone]}>
                <Text style={[styles.streakText, completed && styles.streakTextDone]}>
                  {completed ? t("تم", "Done") : t(`${habit.streak} يوم`, `${habit.streak}d`)}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.footer}>
        <MaterialIcons name="local-fire-department" size={14} color={colors.amber} />
        <Text style={styles.footerText}>{t(`أطول سلسلة ${maxStreak} يوم`, `Longest streak ${maxStreak} days`)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.glass, borderRadius: 20, borderWidth: 1, borderColor: "rgba(45,212,191,0.16)", padding: 14, gap: 10 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  title: { color: colors.ink, fontSize: 16, fontWeight: "900" },
  allButton: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 9, backgroundColor: "rgba(45,212,191,0.10)" },
  allButtonText: { color: colors.cyan, fontSize: 10, fontWeight: "800" },
  list: { gap: 8 },
  habitRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, paddingVertical: 10, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.035)", borderWidth: 1, borderColor: "rgba(255,255,255,0.05)" },
  habitIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.12)", borderWidth: 1, borderColor: "rgba(45,212,191,0.22)" },
  habitIconComplete: { backgroundColor: colors.cyan, borderColor: colors.cyan },
  habitBody: { flex: 1, minWidth: 0, alignItems: "flex-end", gap: 4 },
  habitTitle: { color: colors.ink, fontSize: 12.5, fontWeight: "800", textAlign: "right" },
  habitMeta: { color: colors.muted, fontSize: 9.5, textAlign: "right" },
  dots: { flexDirection: "row", gap: 4, marginTop: 2 },
  dot: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: colors.track },
  dotFilled: { backgroundColor: colors.cyan },
  track: { width: "100%", height: 4, borderRadius: 3, backgroundColor: colors.track, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 3, backgroundColor: colors.cyan },
  streakPill: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 9, backgroundColor: "rgba(45,212,191,0.10)", borderWidth: 1, borderColor: "rgba(45,212,191,0.24)" },
  streakPillDone: { backgroundColor: "rgba(45,212,191,0.22)", borderColor: "rgba(45,212,191,0.55)" },
  streakText: { color: colors.cyan, fontSize: 9.5, fontWeight: "900" },
  streakTextDone: { color: colors.emerald },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 5, marginTop: 2 },
  footerText: { color: colors.muted, fontSize: 9.5, fontWeight: "700" },
  pressed: { opacity: 0.78, transform: [{ scale: 0.995 }] },
});

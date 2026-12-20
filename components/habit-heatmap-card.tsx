import { useMemo } from "react";
import { View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { buildHabitHeatmap, heatmapWeeks } from "@/lib/habit-heatmap";
import { D } from "@/lib/design-tokens";

/**
 * «خريطة العادات»: ١٢ أسبوع لكل عادة، ونسبة الالتزام وأطول سلسلة.
 */

type Props = {
  isArabic: boolean;
  habits: { id: string; title: string; reminderTimes: string[] }[];
  counts: Record<string, number>;
  isPremium: boolean;
  today?: Date;
};

const LEVEL_COLORS = ["rgba(255,255,255,0.06)", "rgba(45,212,191,0.30)", "rgba(45,212,191,0.62)", D.accent];

export function HabitHeatmapCard({ isArabic, habits, counts, isPremium, today = new Date() }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const maps = useMemo(
    () => habits.map((habit) => ({
      habit,
      map: buildHabitHeatmap({ counts, habitId: habit.id, today, days: 84, dailyTarget: isPremium ? Math.max(1, habit.reminderTimes.length) : 1 }),
    })),
    [counts, habits, isPremium, today],
  );

  if (!habits.length) return null;

  return (
    <View style={{ backgroundColor: D.panel, borderRadius: 18, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", padding: 15, gap: 12 }}>
      <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 7 }}>
        <View style={{ width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.14)" }}>
          <Text style={{ color: D.accent, fontSize: 13, fontWeight: "900" }}>▦</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: D.ink, fontSize: 14, fontWeight: "900", textAlign: "right" }}>{t("خريطة العادات", "Habit map")}</Text>
          <Text style={{ color: D.muted, fontSize: 11, marginTop: 3, textAlign: "right" }}>{t("آخر 12 أسبوع لكل عادة", "The last 12 weeks for every habit")}</Text>
        </View>
      </View>

      {maps.map(({ habit, map }) => {
        const weeks = heatmapWeeks(map.cells);
        return (
          <View key={habit.id} style={{ gap: 7, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.06)", paddingTop: 10 }}>
            <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ flex: 1, color: D.ink, fontSize: 12.5, fontWeight: "800", textAlign: "right" }} numberOfLines={1}>{habit.title}</Text>
              <Text style={{ color: D.accent, fontSize: 12, fontWeight: "900" }}>{map.consistency30}%</Text>
            </View>
            <View style={{ flexDirection: "row-reverse", gap: 3 }}>
              {weeks.map((week, weekIndex) => (
                <View key={`w-${weekIndex}`} style={{ flex: 1, gap: 3 }}>
                  {week.map((cell) => (
                    <View key={cell.day} style={{ height: 9, borderRadius: 2.5, backgroundColor: LEVEL_COLORS[cell.level] }} />
                  ))}
                </View>
              ))}
            </View>
            <Text style={{ color: D.muted, fontSize: 10.5, textAlign: "right" }}>
              {t(`التزام آخر 30 يوم ${map.consistency30}٪ · أطول سلسلة ${map.longestStreak} يوم`, `${map.consistency30}% of the last 30 days · longest streak ${map.longestStreak} days`)}
            </Text>
          </View>
        );
      })}

      <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 6 }}>
        <Text style={{ color: D.muted, fontSize: 9.5 }}>{t("أقل", "Less")}</Text>
        {LEVEL_COLORS.map((color) => <View key={color} style={{ width: 10, height: 10, borderRadius: 2.5, backgroundColor: color }} />)}
        <Text style={{ color: D.muted, fontSize: 9.5 }}>{t("أكتر", "More")}</Text>
      </View>
    </View>
  );
}

import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { OmniText as Text } from "@/components/omni-text";
import { ToolScreen, toolStyles as S } from "@/components/tool-screen";
import { WEEKDAY_LABELS, buildCalendarMonth, tasksOnDay, type CalendarTask } from "@/lib/task-calendar";
import { D } from "@/lib/design-tokens";

/**
 * «كالندر المهام»: شهر كامل، كل يوم فيه عدد المهام اللي عليه، وتضغط اليوم تشوف مهامه.
 * كله من بيانات المهام المحلية — مفيش أي إذن تقويم مطلوب.
 */

type Props = { visible: boolean; isArabic: boolean; onClose: () => void; tasks: CalendarTask[]; today?: Date };

export function TaskCalendarView({ visible, isArabic, onClose, tasks, today = new Date() }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [cursor, setCursor] = useState(() => ({ year: today.getFullYear(), month: today.getMonth() }));
  const [selected, setSelected] = useState<string | null>(null);

  const month = useMemo(() => buildCalendarMonth({ tasks, year: cursor.year, month: cursor.month, today, isArabic }), [cursor.month, cursor.year, isArabic, tasks, today]);
  const dayTasks = selected ? tasksOnDay(tasks, selected) : [];
  const weekdays = isArabic ? WEEKDAY_LABELS.ar : WEEKDAY_LABELS.en;

  const shift = (delta: number) => {
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
    setSelected(null);
  };

  return (
    <ToolScreen visible={visible} isArabic={isArabic} title={t("كالندر المهام", "Task calendar")} subtitle={t("شهر كامل، واضغط اليوم تشوف مهامه", "A whole month; tap a day for its tasks")} onClose={onClose}>
      <View style={[S.card, { gap: 12 }]}>
        <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable onPress={() => shift(-1)} accessibilityRole="button" accessibilityLabel={t("الشهر اللي فات", "Previous month")} style={({ pressed }) => [{ width: 34, height: 34, borderRadius: 11, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" }, pressed && { opacity: 0.7 }]}>
            <MaterialIcons name="chevron-right" size={20} color={D.muted} />
          </Pressable>
          <Text style={{ color: D.ink, fontSize: 14, fontWeight: "900" }}>{month.label}</Text>
          <Pressable onPress={() => shift(1)} accessibilityRole="button" accessibilityLabel={t("الشهر الجاي", "Next month")} style={({ pressed }) => [{ width: 34, height: 34, borderRadius: 11, borderWidth: 1, borderColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" }, pressed && { opacity: 0.7 }]}>
            <MaterialIcons name="chevron-left" size={20} color={D.muted} />
          </Pressable>
        </View>

        <View style={{ flexDirection: "row-reverse" }}>
          {weekdays.map((label) => (
            <Text key={label} style={{ flex: 1, textAlign: "center", color: D.muted, fontSize: 10, fontWeight: "800" }}>{label}</Text>
          ))}
        </View>

        {month.weeks.map((week, weekIndex) => (
          <View key={`week-${weekIndex}`} style={{ flexDirection: "row-reverse", gap: 4 }}>
            {week.map((cell, index) => {
              const active = cell.day !== null && cell.day === selected;
              return (
                <Pressable
                  key={`${weekIndex}-${index}`}
                  disabled={cell.day === null}
                  onPress={() => setSelected(cell.day)}
                  accessibilityRole="button"
                  accessibilityLabel={cell.day ? t(`${cell.dateNumber} — ${cell.total} مهمة`, `${cell.dateNumber} — ${cell.total} tasks`) : ""}
                  style={({ pressed }) => [{ flex: 1, minHeight: 46, borderRadius: 10, borderWidth: 1, borderColor: active ? D.accent : cell.today ? "rgba(45,212,191,0.45)" : "rgba(255,255,255,0.06)", backgroundColor: active ? "rgba(45,212,191,0.16)" : cell.day ? "#0A1A2C" : "transparent", alignItems: "center", justifyContent: "center", gap: 3 }, pressed && { opacity: 0.75 }]}
                >
                  <Text style={{ color: cell.day ? (cell.today ? D.accent : D.ink) : "transparent", fontSize: 12, fontWeight: "900" }}>{cell.dateNumber ?? "·"}</Text>
                  {cell.total > 0 ? (
                    <View style={{ flexDirection: "row", gap: 2 }}>
                      {Array.from({ length: Math.min(3, cell.total) }).map((_, dot) => (
                        <View key={dot} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: cell.done === cell.total ? D.accentSoft : D.gold }} />
                      ))}
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
        <Text style={S.hint}>{t(`${month.total} مهمة في الشهر ده`, `${month.total} tasks this month`)}</Text>
      </View>

      <View style={S.card}>
        <Text style={S.label}>{selected ? t(`مهام ${selected}`, `Tasks on ${selected}`) : t("اختار يوم من الشهر", "Pick a day")}</Text>
        {selected && dayTasks.length === 0 ? <Text style={S.hint}>{t("مفيش مهام على اليوم ده.", "No tasks on that day.")}</Text> : null}
        {dayTasks.map((task) => (
          <View key={task.id} style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.06)", paddingTop: 8, marginTop: 8 }}>
            <MaterialIcons name={task.done ? "check-circle" : "radio-button-unchecked"} size={16} color={task.done ? D.accentSoft : D.muted} />
            <Text style={{ flex: 1, color: task.done ? D.muted : D.ink, fontSize: 12, fontWeight: "800", textAlign: "right" }} numberOfLines={1}>{task.title}</Text>
            <Text style={S.hint}>{new Date(task.scheduledAt ?? "").toLocaleTimeString("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit" })}</Text>
          </View>
        ))}
      </View>
    </ToolScreen>
  );
}

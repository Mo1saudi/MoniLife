import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";

/**
 * «ملخص يومك» بالنص: عناوين وأرقام واضحة، من غير أي صوت.
 * الأرقام لاتينية والعربي محاذاة يمين.
 */
export type DailySummaryRow = { label: string; value: string };

export function DailySummaryText({ isArabic, rows }: { isArabic: boolean; rows: DailySummaryRow[] }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  if (!rows.length) return null;
  return (
    <View style={{ gap: 8, marginTop: 10, padding: 13, borderRadius: 15, borderWidth: 1, borderColor: "rgba(45,212,191,0.28)", backgroundColor: "rgba(45,212,191,0.06)" }}>
      <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 7 }}>
        <MaterialIcons name="summarize" size={16} color={D.accent} />
        <Text style={{ color: D.accent, fontSize: 12, fontWeight: "900" }}>{t("ملخص يومك", "Your day")}</Text>
      </View>
      {rows.map((row) => (
        <View key={row.label} style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <Text style={{ color: D.muted, fontSize: 11, fontWeight: "700", textAlign: "right" }}>{row.label}</Text>
          <Text style={{ color: D.ink, fontSize: 11.5, fontWeight: "900", textAlign: isArabic ? "right" : "left" }}>{row.value}</Text>
        </View>
      ))}
    </View>
  );
}

/** بيبني صفوف الملخص من أرقام اليوم — مفيش أي رقم مخترع. */
export function buildDailySummaryRows(input: {
  isArabic: boolean;
  tasksLeft: number;
  firstTask?: string | null;
  habitsDone: number;
  habitsTotal: number;
  spent: number;
  nextPrayer?: string | null;
}): DailySummaryRow[] {
  const { isArabic } = input;
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const digits = (value: number) => value.toLocaleString(isArabic ? "ar-EG-u-nu-latn" : "en-US");
  const rows: DailySummaryRow[] = [];
  if (input.nextPrayer) rows.push({ label: t("أقرب موعد", "Next up"), value: input.nextPrayer });
  rows.push({
    label: t("مهام مفتوحة", "Open tasks"),
    value: input.tasksLeft > 0
      ? (isArabic ? `${digits(input.tasksLeft)}${input.firstTask ? ` · أولها ${input.firstTask}` : ""}` : `${digits(input.tasksLeft)}${input.firstTask ? ` · first: ${input.firstTask}` : ""}`)
      : t("خلصت كل حاجة", "All done"),
  });
  if (input.habitsTotal > 0) rows.push({ label: t("العادات", "Habits"), value: isArabic ? `${digits(input.habitsDone)} من ${digits(input.habitsTotal)}` : `${digits(input.habitsDone)} of ${digits(input.habitsTotal)}` });
  rows.push({ label: t("مصروف النهاردة", "Spent today"), value: isArabic ? `${digits(input.spent)} ج.م` : `${digits(input.spent)} EGP` });
  return rows;
}

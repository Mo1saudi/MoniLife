import { View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { ToolScreen, toolStyles as S } from "@/components/tool-screen";
import { compareMonths, type MonthEntry } from "@/lib/month-compare";
import { D } from "@/lib/design-tokens";

/**
 * «مقارنة الشهور»: الشهر الحالي مقابل اللي فاته، بند بند، وجملة واحدة فوق.
 */

type Props = {
  visible: boolean;
  isArabic: boolean;
  onClose: () => void;
  current: MonthEntry[];
  previous: MonthEntry[];
  today?: Date;
};

const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const amount = (value: number) => Math.round(value).toLocaleString("en-US");

export function MonthCompareView({ visible, isArabic, onClose, current, previous, today = new Date() }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const months = isArabic ? AR_MONTHS : EN_MONTHS;
  const thisMonth = months[today.getMonth()];
  const previousDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const lastMonth = months[previousDate.getMonth()];
  const result = compareMonths(current, previous);

  return (
    <ToolScreen visible={visible} isArabic={isArabic} title={t("مقارنة الشهور", "Month comparison")} subtitle={t(`${thisMonth} مقابل ${lastMonth}`, `${thisMonth} vs ${lastMonth}`)} onClose={onClose}>
      <View style={S.card}>
        <Text style={{ color: D.accent, fontSize: 14, fontWeight: "900", textAlign: "right", lineHeight: 23 }}>{result.sentence}</Text>
        <Text style={S.hint}>{t(`${amount(result.currentTotal)} ج.م مقابل ${amount(result.previousTotal)} ج.م`, `${amount(result.currentTotal)} EGP vs ${amount(result.previousTotal)} EGP`)}</Text>
      </View>

      <View style={S.card}>
        <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", gap: 6 }}>
          <Text style={[S.label, { flex: 1.5 }]}>{t("البند", "Category")}</Text>
          <Text style={[S.label, { flex: 1, textAlign: "center" }]}>{thisMonth}</Text>
          <Text style={[S.label, { flex: 1, textAlign: "center" }]}>{lastMonth}</Text>
          <Text style={[S.label, { flex: 1, textAlign: "left" }]}>{t("الفرق", "Change")}</Text>
        </View>
        {result.rows.length === 0 ? <Text style={S.hint}>{t("مفيش مصروفات مسجلة في الشهرين.", "No expenses recorded in either month.")}</Text> : null}
        {result.rows.map((row) => (
          <View key={row.category} style={{ flexDirection: "row-reverse", justifyContent: "space-between", gap: 6, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.06)", paddingTop: 9, marginTop: 9 }}>
            <Text style={{ flex: 1.5, color: D.ink, fontSize: 12, fontWeight: "800", textAlign: "right" }} numberOfLines={1}>{row.category}</Text>
            <Text style={{ flex: 1, color: D.ink, fontSize: 12, textAlign: "center" }}>{amount(row.current)}</Text>
            <Text style={{ flex: 1, color: D.muted, fontSize: 12, textAlign: "center" }}>{amount(row.previous)}</Text>
            <Text style={{ flex: 1, fontSize: 12, fontWeight: "900", textAlign: "left", color: row.direction === "up" ? D.gold : row.direction === "down" ? D.accent : D.muted }}>
              {row.changePercent === null ? "—" : `${row.changePercent > 0 ? "+" : ""}${row.changePercent}%`}
            </Text>
          </View>
        ))}
      </View>

      {result.topRiser ? (
        <View style={[S.card, { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }]}>
          <Text style={S.hint}>{t("أعلى بند زاد", "Biggest riser")}</Text>
          <Text style={{ color: D.gold, fontSize: 14, fontWeight: "900" }}>{result.topRiser.category} +{amount(result.topRiser.delta)}</Text>
        </View>
      ) : null}
    </ToolScreen>
  );
}

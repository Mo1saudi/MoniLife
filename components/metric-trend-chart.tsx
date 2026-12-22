import { View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { METRIC_LABELS, metricUnitLabel, type MetricKey } from "@/lib/health-metrics";
import { seriesFor, type MetricHistoryEntry } from "@/lib/metric-history";
import { D } from "@/lib/design-tokens";

/**
 * رسم بسيط لآخر ٣٠ يوم: أعمدة من غير أي مكتبة خارجية، عشان ميبقاش فيه اعتماد جديد.
 * اليوم اللي مفيهوش قراية بيبان فاضي — مش صفر.
 */
type Props = {
  history: MetricHistoryEntry[];
  metric: MetricKey;
  isArabic: boolean;
  days?: number;
};

export function MetricTrendChart({ history, metric, isArabic, days = 30 }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const series = seriesFor(history, metric, days);
  const values = series.map((point) => point.value).filter((value): value is number => typeof value === "number");
  const max = values.length ? Math.max(...values) : 0;
  const average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  const label = METRIC_LABELS[metric];

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ color: D.ink, fontSize: 12, fontWeight: "800" }}>{isArabic ? label.ar : label.en}</Text>
        <Text style={{ color: D.muted, fontSize: 10 }}>
          {values.length
            ? t(`متوسط ${Math.round(average)} ${metricUnitLabel(metric, true)} · أعلى ${Math.round(max)}`, `avg ${Math.round(average)} · max ${Math.round(max)}`)
            : t("مفيش قراءات في الفترة دي", "No readings in this period")}
        </Text>
      </View>

      <View style={{ flexDirection: "row-reverse", alignItems: "flex-end", gap: 2, height: 74 }}>
        {series.map((point) => {
          const height = point.value && max > 0 ? Math.max(3, Math.round((point.value / max) * 70)) : 2;
          return (
            <View
              key={point.date}
              style={{
                flex: 1,
                height,
                borderRadius: 3,
                backgroundColor: point.value ? "rgba(45,212,191,0.85)" : "rgba(255,255,255,0.07)",
              }}
            />
          );
        })}
      </View>

      <View style={{ flexDirection: "row-reverse", justifyContent: "space-between" }}>
        <Text style={{ color: D.mutedDeep, fontSize: 10 }}>{series[0]?.date.slice(5)}</Text>
        <Text style={{ color: D.mutedDeep, fontSize: 10 }}>{t(`آخر ${days} يوم`, `last ${days} days`)}</Text>
        <Text style={{ color: D.mutedDeep, fontSize: 10 }}>{series[series.length - 1]?.date.slice(5)}</Text>
      </View>
    </View>
  );
}

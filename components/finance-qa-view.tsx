import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { answerFinanceQuestion, FINANCE_QA_SUGGESTIONS, type QaAnswer, type QaEntry } from "@/lib/finance-qa";
import { D } from "@/lib/design-tokens";
import { formatNumber } from "@/lib/money-format";

const palette = { canvas: D.bg, card: D.panelAlt, raised: D.panel, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: D.border, amber: D.gold, coral: D.danger, track: "rgba(255,255,255,0.08)" };

/**
 * «اسأل عن فلوسك»: answers come from the entries saved on this device. The parser, the maths and
 * the chart are all local; nothing is sent anywhere and no key is needed.
 */
export function FinanceQaView({ t, entries, money }: { t: (ar: string, en: string) => string; entries: QaEntry[]; money: (amount: number) => string }) {
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const answer: QaAnswer | null = useMemo(() => (asked ? answerFinanceQuestion(asked, entries) : null), [asked, entries]);

  const ask = (value: string) => {
    const trimmed = value.trim();
    if (trimmed.length < 3) return;
    setQuestion(trimmed);
    setAsked(trimmed);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.hero}>
        <View style={styles.heroIcon}><MaterialIcons name="query-stats" size={22} color={palette.cyan} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>{t("اسأل عن فلوسك", "Ask about your money")}</Text>
          <Text style={styles.heroCopy}>{t("إجابات من عملياتك المحفوظة على الجهاز، بدون إنترنت وبدون أي حساب.", "Answers from the entries saved on this device, offline and without any account.")}</Text>
        </View>
      </View>

      <View style={styles.inputRow}>
        <TextInput
          value={question}
          onChangeText={setQuestion}
          onSubmitEditing={() => ask(question)}
          placeholder={t("مثال: صرفت كام على الأكل الشهر ده؟", "e.g. How much did I spend on food this month?")}
          placeholderTextColor={palette.muted}
          style={styles.input}
          textAlign="right"
          accessibilityLabel={t("سؤالك عن المصروفات", "Your money question")}
        />
        <Pressable onPress={() => ask(question)} accessibilityRole="button" accessibilityLabel={t("اسأل", "Ask")} style={({ pressed }) => [styles.askButton, pressed && { opacity: 0.75 }]}>
          <MaterialIcons name="search" size={19} color={palette.canvas} />
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {FINANCE_QA_SUGGESTIONS.map((suggestion) => (
          <Pressable key={suggestion} onPress={() => ask(suggestion)} style={({ pressed }) => [styles.chip, pressed && { opacity: 0.75 }]} accessibilityRole="button">
            <Text style={styles.chipText}>{suggestion}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {answer ? (
        <View style={[styles.answerCard, !answer.ok && styles.answerCardEmpty]}>
          <Text style={styles.answerHeadline}>{answer.headline}</Text>
          {answer.detail ? <Text style={styles.answerDetail}>{answer.detail}</Text> : null}
          {answer.ok ? (
            <View style={styles.statsRow}>
              <View style={styles.stat}><Text style={styles.statValue}>{money(answer.total)}</Text><Text style={styles.statLabel}>{t("الإجمالي", "Total")}</Text></View>
              <View style={styles.stat}><Text style={styles.statValue}>{formatNumber(answer.count)}</Text><Text style={styles.statLabel}>{t("عمليات", "Entries")}</Text></View>
              <View style={styles.stat}><Text style={styles.statValue}>{answer.range.label}</Text><Text style={styles.statLabel}>{t("الفترة", "Period")}</Text></View>
            </View>
          ) : null}
          {answer.chart?.kind === "bars" ? (
            <View style={styles.chart}>
              {answer.chart.items.map((item) => {
                const max = Math.max(...answer.chart!.kind === "bars" ? answer.chart!.items.map((entry) => entry.value) : [1]);
                const width = max > 0 ? Math.max(6, Math.round((item.value / max) * 100)) : 6;
                return (
                  <View key={item.label} style={styles.barRow}>
                    <Text style={styles.barLabel} numberOfLines={1}>{item.label}</Text>
                    <View style={styles.barTrack}><View style={[styles.barFill, { width: `${width}%` }]} /></View>
                    <Text style={styles.barValue}>{money(item.value)}</Text>
                  </View>
                );
              })}
            </View>
          ) : null}
          {answer.chart?.kind === "line" ? (
            <View style={styles.chart}>
              {answer.chart.points.map((point) => {
                const max = Math.max(...(answer.chart!.kind === "line" ? answer.chart!.points.map((entry) => entry.value) : [1]));
                const width = max > 0 ? Math.max(6, Math.round((point.value / max) * 100)) : 6;
                return (
                  <View key={point.label} style={styles.barRow}>
                    <Text style={styles.barLabel}>{point.label}</Text>
                    <View style={styles.barTrack}><View style={[styles.barFillAlt, { width: `${width}%` }]} /></View>
                    <Text style={styles.barValue}>{money(point.value)}</Text>
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.hintCard}>
          <MaterialIcons name="lightbulb-outline" size={18} color={palette.amber} />
          <Text style={styles.hintText}>{t("اسأل عن فترة أو تصنيف أو مقارنة، أو اختار سؤال من اللي فوق.", "Ask about a period, a category or a comparison, or pick one of the questions above.")}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 16, paddingBottom: 118, gap: 12 },
  hero: { flexDirection: "row-reverse", alignItems: "center", gap: 10, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 18, padding: 14 },
  heroIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.13)" },
  heroTitle: { color: palette.ink, fontSize: 15, fontWeight: "900", textAlign: "right" },
  heroCopy: { color: palette.muted, fontSize: 10.5, lineHeight: 16, marginTop: 3, textAlign: "right" },
  inputRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  input: { flex: 1, minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.raised, color: palette.ink, paddingHorizontal: 12, fontSize: 12 },
  askButton: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: palette.cyan },
  chipRow: { gap: 7, paddingVertical: 2 },
  chip: { paddingHorizontal: 11, paddingVertical: 8, borderRadius: 11, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.card },
  chipText: { color: palette.cyan, fontSize: 10.5, fontWeight: "800" },
  answerCard: { backgroundColor: palette.card, borderRadius: 18, borderWidth: 1, borderColor: "rgba(45,212,191,0.30)", padding: 15, gap: 8 },
  answerCardEmpty: { borderColor: "rgba(242,193,78,0.35)" },
  answerHeadline: { color: palette.ink, fontSize: 15, fontWeight: "900", lineHeight: 22, textAlign: "right" },
  answerDetail: { color: palette.muted, fontSize: 11, lineHeight: 17, textAlign: "right" },
  statsRow: { flexDirection: "row-reverse", justifyContent: "space-between", gap: 8, marginTop: 4 },
  stat: { flex: 1, backgroundColor: "rgba(255,255,255,0.035)", borderRadius: 12, paddingVertical: 9, alignItems: "center", gap: 3 },
  statValue: { color: palette.cyan, fontSize: 12.5, fontWeight: "900" },
  statLabel: { color: palette.muted, fontSize: 9, fontWeight: "700" },
  chart: { gap: 8, marginTop: 6 },
  barRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  barLabel: { color: palette.muted, fontSize: 10, width: 88, textAlign: "right" },
  barTrack: { flex: 1, height: 8, borderRadius: 6, backgroundColor: palette.track, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 6, backgroundColor: palette.cyan },
  barFillAlt: { height: "100%", borderRadius: 6, backgroundColor: palette.emerald },
  barValue: { color: palette.ink, fontSize: 10, fontWeight: "800", width: 74, textAlign: "left" },
  hintCard: { flexDirection: "row-reverse", alignItems: "center", gap: 8, backgroundColor: palette.card, borderRadius: 16, borderWidth: 1, borderColor: palette.border, padding: 13 },
  hintText: { flex: 1, color: palette.muted, fontSize: 11, lineHeight: 17, textAlign: "right" },
});

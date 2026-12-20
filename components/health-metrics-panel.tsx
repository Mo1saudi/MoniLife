import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import {
  EMPTY_METRICS,
  METRIC_LABELS,
  METRIC_ORDER,
  isMissing,
  loadManualMetrics,
  mergeMetrics,
  metricSourceLabel,
  metricTileText,
  metricUnitLabel,
  metricValueText,
  parseManualInput,
  saveManualMetric,
  type MetricKey,
  type MetricsState,
} from "@/lib/health-metrics";
import { connectHealthConnect, disconnectHealthConnect, healthConnectInfo, openHealthConnectPermissions, readSleepDetail, readTodayMetrics, resyncHealthConnect, type HealthConnectInfo } from "@/lib/health-connect";
import { describeSleepStages, type SleepSummary } from "@/lib/sleep-summary";
import { MetricTrendChart } from "@/components/metric-trend-chart";
import { loadMetricHistory, recordMetricSnapshot, type MetricHistoryEntry } from "@/lib/metric-history";
import { exportHealthCsv } from "@/lib/health-csv-export";
import { WaterReminderCard } from "@/components/water-reminder-card";
import { updateWaterWidget } from "@/modules/prayer-widget";
import { D } from "@/lib/design-tokens";

const palette = { canvas: D.bg, card: D.panelAlt, raised: D.panel, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: D.border, amber: D.gold, coral: D.danger, purple: "#B7A6FF" };

const ICONS: Record<MetricKey, keyof typeof MaterialIcons.glyphMap> = {
  steps: "directions-walk",
  pulse: "favorite-border",
  water: "water-drop",
  sleep: "bedtime",
  oxygen: "bloodtype",
  calories: "local-fire-department",
  distance: "straighten",
  workout: "fitness-center",
  weight: "monitor-weight",
};

/** مجموعتين بس: النشاط اليومي، وقرايات الجسم — عشان التاب ميبقاش زحمة. */
const GROUPS: Array<{ key: string; ar: string; en: string; keys: MetricKey[] }> = [
  { key: "day", ar: "اليوم", en: "Today", keys: ["steps", "water", "calories", "distance", "workout"] },
  { key: "body", ar: "الجسم", en: "Body", keys: ["pulse", "oxygen", "weight", "sleep"] },
];

/**
 * أول التاب: زر الاتصال بـ Health Connect، وبعده بطاقة لكل نوع — خطوات، نبض، مية، نوم،
 * وأكسجين وسعرات ومسافة وتمرين ووزن لما الساعة تبعتهم.
 *
 * كل بطاقة بتقول رقمها ومصدره، ولو مفيش رقم بتقول «مفيش بيانات» مش صفر. والإدخال اليدوي شغال في
 * كل الحالات: متصل، إذن جزئي، إذن ملغي، أو Health Connect مش موجود أصلًا.
 */
export function HealthMetricsPanel({ t, scope, onOpenWatchGuide }: { t: (ar: string, en: string) => string; scope: string; onOpenWatchGuide?: () => void }) {
  const [info, setInfo] = useState<HealthConnectInfo | null>(null);
  const [manual, setManual] = useState<MetricsState>({ ...EMPTY_METRICS });
  const [connected, setConnected] = useState<MetricsState>({ ...EMPTY_METRICS });
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<MetricKey | null>(null);
  const [draft, setDraft] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [sleepDetail, setSleepDetail] = useState<SleepSummary | null>(null);

  const refresh = useCallback(async () => {
    const nextInfo = await healthConnectInfo();
    setInfo(nextInfo);
    if (nextInfo.status === "connected" || nextInfo.status === "partial") {
      setConnected(await readTodayMetrics());
      setSleepDetail(await readSleepDetail());
    } else {
      setConnected({ ...EMPTY_METRICS });
    }
  }, []);

  useEffect(() => {
    void (async () => {
      setManual(await loadManualMetrics());
      await refresh();
    })();
  }, [refresh]);

  // المستخدم بيمنح الإذن جوه شاشة Health Connect ويرجع للتطبيق؛ لازم الأرقام تتحدّث ساعتها
  // بدل ما الكارت يفضل يقول «مش متصل» لحد ما يقفل التاب ويفتحه تاني.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const metrics = useMemo(() => mergeMetrics(manual, connected), [manual, connected]);

  // سجل يومي عشان الرسم البياني — بنحفظ قرايات النهاردة كل مرة الأرقام تتغيّر.
  const [history, setHistory] = useState<MetricHistoryEntry[]>([]);
  const [trendMetric, setTrendMetric] = useState<MetricKey>("steps");
  const [csvBusy, setCsvBusy] = useState(false);
  const [csvNote, setCsvNote] = useState("");
  useEffect(() => {
    void loadMetricHistory().then(setHistory);
  }, []);
  useEffect(() => {
    void recordMetricSnapshot(metrics).then(setHistory);
  }, [metrics]);

  // ودجت المية بياخد نفس رقم التطبيق، عشان اللي بيزيد من الشاشة الرئيسية والتطبيق يفضلوا متساويين.
  useEffect(() => {
    const water = metrics.water?.value;
    if (typeof water === "number") void updateWaterWidget(water, 2000).catch(() => undefined);
  }, [metrics.water?.value]);

  const connect = async () => {
    setBusy(true);
    try {
      const nextInfo = await connectHealthConnect();
      setInfo(nextInfo);
      setConnected(nextInfo.status === "connected" || nextInfo.status === "partial" ? await readTodayMetrics() : { ...EMPTY_METRICS });
      setSleepDetail(nextInfo.status === "connected" || nextInfo.status === "partial" ? await readSleepDetail() : null);
    } finally {
      setBusy(false);
    }
  };

  const commit = async (key: MetricKey) => {
    const value = parseManualInput(key, draft);
    // الرقم الغلط مينفعش يتقفل بالسكوت: لو مش منطقي بنسيب الخانة مفتوحة ونقول السبب،
    // وإلا المستخدم فاكر إنه حفظ وهو محفظش حاجة.
    if (value === null) {
      setEditError(
        key === "sleep"
          ? t("النوم بالدقايق، من 0 لـ 1440.", "Sleep is in minutes, 0 to 1440.")
          : key === "pulse"
            ? t("النبض من 0 لـ 300.", "Heart rate is 0 to 300.")
            : t("اكتب رقم صحيح أكبر من صفر.", "Enter a valid number above zero."),
      );
      return;
    }
    setEditError(null);
    setManual(await saveManualMetric(key, value));
    setEditing(null);
    setDraft("");
  };

  const status = info?.status ?? "not-connected";
  const unavailable = status === "unavailable";
  const connectedAll = status === "connected";
  const partial = status === "partial";

  const statusLine = unavailable
    ? t("Health Connect مش متاح على الجهاز ده — الأرقام هتتكتب بإيدك.", "Health Connect is not available on this phone — you can add the numbers by hand.")
    : connectedAll
      ? t("متصل — الأرقام بتتقرا من Health Connect على الجهاز.", "Connected — the numbers are read from Health Connect on this device.")
      : partial
        ? t(
            `متصل جزئيًا — ناقص: ${(info?.missing ?? []).map((key) => METRIC_LABELS[key].ar).join("، ")}`,
            `Partly connected — missing: ${(info?.missing ?? []).map((key) => METRIC_LABELS[key].en).join(", ")}`,
          )
        : t("مش متصل — الأرقام هتتكتب بإيدك لحد ما توصل.", "Not connected — the numbers come from what you add by hand.");

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.title}>{t("الصحة من الموبايل", "Health from your phone")}</Text>
          <Text style={styles.muted} numberOfLines={2}>{statusLine}</Text>
        </View>
        {unavailable ? null : (
          <Pressable
            onPress={connectedAll || partial ? () => openHealthConnectPermissions() : connect}
            disabled={busy}
            accessibilityLabel={connectedAll || partial ? t("إدارة أذونات Health Connect", "Manage Health Connect permissions") : t("اتصال بـ Health Connect", "Connect with Health Connect")}
            style={({ pressed }) => [styles.pill, pressed && styles.pressed, busy && styles.disabled]}
          >
            <MaterialIcons name={connectedAll || partial ? "settings" : "link"} size={14} color={palette.canvas} />
            <Text style={styles.pillText}>
              {connectedAll || partial ? t("الأذونات", "Permissions") : t("اتصال", "Connect")}
            </Text>
          </Pressable>
        )}
      </View>

      {onOpenWatchGuide ? (
        <Pressable onPress={onOpenWatchGuide} style={({ pressed }) => [styles.watchInline, pressed && styles.pressed]} accessibilityRole="button">
          <MaterialIcons name="watch" size={14} color={palette.cyan} />
          <Text style={styles.watchInlineText}>{t("مش عارف توصّل ساعتك؟", "Not sure how to connect your watch?")}</Text>
        </Pressable>
      ) : null}

      {/* قايمة هادية: مجموعتين، كل قراية سطر، والمصدر بيظهر جوه التفاصيل. */}
      {GROUPS.map((group) => (
        <View key={group.key} style={styles.group}>
          <Text style={styles.groupTitle}>{t(group.ar, group.en)}</Text>
          {group.keys.map((key) => {
            const reading = metrics[key];
            const missing = isMissing(reading);
            const denied = missing && !unavailable && (info?.missing ?? []).includes(key);
            const notFromWatch = missing && !denied && (connectedAll || partial);
            const open = editing === key;
            const stateText = denied
              ? t("مش مسموح", "Not allowed")
              : notFromWatch
                ? t("مش متاح من ساعتك", "Not sent by your watch")
                : missing
                  ? t("مفيش بيانات", "No data")
                  : null;
            return (
              <View key={key}>
                <Pressable
                  onPress={() => {
                    if (open) {
                      setEditing(null);
                      setEditError(null);
                      return;
                    }
                    setEditing(key);
                    setEditError(null);
                    setDraft(missing ? "" : String(Math.round((reading?.value ?? 0) * 10) / 10));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${t(METRIC_LABELS[key].ar, METRIC_LABELS[key].en)} — ${stateText ?? metricTileText(key, reading?.value ?? null)}`}
                  style={({ pressed }) => [styles.row, open && styles.rowOn, pressed && styles.pressed]}
                >
                  <MaterialIcons name={ICONS[key]} size={18} color={missing ? palette.muted : palette.cyan} />
                  <Text style={styles.rowLabel}>{t(METRIC_LABELS[key].ar, METRIC_LABELS[key].en)}</Text>
                  {missing ? (
                    <Text style={styles.rowMissing} numberOfLines={1}>{stateText}</Text>
                  ) : (
                    <View style={styles.rowValueWrap}>
                      <Text style={styles.rowValue}>{metricTileText(key, reading?.value ?? null)}</Text>
                      <Text style={styles.rowUnit}>{metricUnitLabel(key, true)}</Text>
                    </View>
                  )}
                  <MaterialIcons name={open ? "expand-less" : "expand-more"} size={18} color={palette.muted} />
                </Pressable>
                {open ? (
                  <View style={styles.detail}>
                    <Text style={styles.detailLine}>
                      {denied
                        ? t("إذن النوع ده مقفول في Health Connect. افتح الأذونات واسمح له.", "This type is not allowed in Health Connect. Open permissions and allow it.")
                        : notFromWatch
                          ? t("Health Connect متوصل، بس مفيش قراية من النوع ده. غالبًا تطبيق ساعتك مش بيبعت النوع ده، أو لسه مزامنش النهاردة.", "Health Connect is connected, but nothing recorded this type. Your watch app may not send it, or it has not synced today.")
                          : missing
                            ? t("مفيش مصدر سجّل الرقم. اكتبه بإيدك تحت.", "No source recorded it. Add it yourself below.")
                            : t(`المصدر: ${metricSourceLabel(reading?.source ?? null, true)}`, `Source: ${metricSourceLabel(reading?.source ?? null, false)}`)}
                    </Text>
                    {key === "sleep" && sleepDetail ? (
                      <View style={styles.sleepBox}>
                        <Text style={styles.sleepLine}>
                          {t(`نمت ${Math.floor(sleepDetail.totalMinutes / 60)} ساعة و${sleepDetail.totalMinutes % 60} دقيقة`, `Slept ${Math.floor(sleepDetail.totalMinutes / 60)}h ${sleepDetail.totalMinutes % 60}m`)}
                        </Text>
                        <Text style={styles.sleepStages}>{describeSleepStages(sleepDetail, true)}</Text>
                      </View>
                    ) : null}
                    <View style={styles.editRow}>
                      <TextInput
                        value={draft}
                        onChangeText={(next) => {
                          setDraft(next);
                          if (editError) setEditError(null);
                        }}
                        keyboardType="numeric"
                        placeholder={key === "sleep" ? t("بالدقايق", "in minutes") : t("اكتب الرقم", "Enter the value")}
                        placeholderTextColor={palette.muted}
                        style={styles.input}
                      />
                      <Pressable onPress={() => void commit(key)} style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}>
                        <Text style={styles.saveText}>{t("حفظ", "Save")}</Text>
                      </Pressable>
                    </View>
                    {editError ? <Text style={styles.editError}>{editError}</Text> : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ))}

      <Text style={styles.sectionLabel}>{t("الأجهزة والاتصال", "Devices and connection")}</Text>
      <View style={styles.actions}>
        <Pressable
          onPress={() => { void (async () => { setBusy(true); try { const next = await disconnectHealthConnect(); setInfo(next); setConnected({ ...EMPTY_METRICS }); } finally { setBusy(false); } })(); }}
          disabled={busy || unavailable || status === "not-connected"}
          style={({ pressed }) => [styles.actionBtn, (busy || unavailable || status === "not-connected") && styles.disabled, pressed && styles.pressed]}
        >
          <MaterialIcons name="link-off" size={15} color={palette.coral} />
          <Text style={styles.actionDanger}>{t("فصل الاتصال", "Disconnect")}</Text>
        </Pressable>
        <Pressable
          onPress={() => { void (async () => { setBusy(true); try { const result = await resyncHealthConnect(); setInfo(result.info); setConnected(result.metrics); } finally { setBusy(false); } })(); }}
          disabled={busy || unavailable}
          style={({ pressed }) => [styles.actionBtn, (busy || unavailable) && styles.disabled, pressed && styles.pressed]}
        >
          <MaterialIcons name="sync" size={15} color={palette.cyan} />
          <Text style={styles.actionText}>{t("إعادة المزامنة من الأول", "Full resync")}</Text>
        </Pressable>
      </View>

      {/* الاتجاه: آخر 30 يوم لكل قراية، مع تصدير CSV */}
      <Text style={styles.sectionLabel}>{t("الاتجاه والتصدير", "Trend and export")}</Text>

      <View style={styles.trendCard}>
        <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={styles.trendTitle}>{t("الاتجاه — آخر 30 يوم", "Trend — last 30 days")}</Text>
          <MaterialIcons name="show-chart" size={18} color={palette.cyan} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: "row-reverse", gap: 6 }}>
          {METRIC_ORDER.map((key) => (
            <Pressable key={key} onPress={() => setTrendMetric(key)} style={[styles.trendChip, trendMetric === key && styles.trendChipOn]}>
              <Text style={[styles.trendChipText, trendMetric === key && styles.trendChipTextOn]}>{t(METRIC_LABELS[key].ar, METRIC_LABELS[key].en)}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <MetricTrendChart history={history} metric={trendMetric} isArabic />
        <Pressable
          onPress={() => {
            void (async () => {
              setCsvBusy(true);
              setCsvNote("");
              try {
                const result = await exportHealthCsv(history);
                setCsvNote(result.ok ? t(`الملف جاهز: ${result.filename}`, `File ready: ${result.filename}`) : t("التصدير مش متاح على الجهاز ده.", "Export is not available on this device."));
              } finally {
                setCsvBusy(false);
              }
            })();
          }}
          disabled={csvBusy}
          style={({ pressed }) => [styles.actionBtn, csvBusy && styles.disabled, pressed && styles.pressed]}
        >
          <MaterialIcons name="table-view" size={15} color={palette.cyan} />
          <Text style={styles.actionText}>{csvBusy ? t("بيتصدّر…", "Exporting…") : t("تصدير قراءات الصحة CSV", "Export health CSV")}</Text>
        </Pressable>
        {csvNote ? <Text style={styles.privacy}>{csvNote}</Text> : null}
      </View>

      <WaterReminderCard scope={scope} t={t} />

      <Text style={styles.privacy}>{t("كل الأرقام بتتقرا على تليفونك ومابتتبعتش لأي سيرفر.", "Everything is read on your phone and never sent to a server.")}</Text>
    </View>
  );
}



const styles = StyleSheet.create({
  watchInline: { flexDirection: "row-reverse", alignItems: "center", gap: 5, alignSelf: "flex-end" },
  watchInlineText: { color: palette.cyan, fontSize: 11.5, fontWeight: "800" },
  watchLink: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: palette.border, backgroundColor: "rgba(45,212,191,0.06)" },
  watchLinkText: { color: palette.cyan, fontSize: 12, fontWeight: "800" },
  card: { backgroundColor: palette.card, borderRadius: 18, borderWidth: 1, borderColor: palette.border, padding: 14, gap: 10 },
  headerRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  headerText: { flex: 1, gap: 2 },
  title: { color: palette.ink, fontSize: 14, fontWeight: "800", textAlign: "right" },
  muted: { color: palette.muted, fontSize: 10.5, lineHeight: 15, textAlign: "right" },
  pill: { flexDirection: "row-reverse", alignItems: "center", gap: 5, backgroundColor: palette.cyan, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7 },
  pillText: { color: palette.canvas, fontSize: 11.5, fontWeight: "800" },
  disabled: { opacity: 0.6 },
  pressed: { opacity: 0.85 },
  // تسع بطاقات مش بتدخل في صف واحد على الموبايل، فبتتوزع تلاتة في السطر.
  group: { gap: 6 },
  groupTitle: { color: palette.muted, fontSize: 11, fontWeight: "800", textAlign: "right", marginTop: 2 },
  list: { gap: 6 },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 10, backgroundColor: palette.raised, borderRadius: 13, borderWidth: 1, borderColor: palette.border, paddingVertical: 13, paddingHorizontal: 12 },
  rowOn: { borderColor: palette.cyan },
  rowBody: { flex: 1, gap: 1 },
  rowLabel: { flex: 1, color: palette.ink, fontSize: 13.5, fontWeight: "800", textAlign: "right" },
  rowSource: { color: palette.muted, fontSize: 9.5, textAlign: "right" },
  rowValueWrap: { flexDirection: "row-reverse", alignItems: "baseline", gap: 3 },
  rowValue: { color: palette.emerald, fontSize: 16, fontWeight: "900", textAlign: "right" },
  rowUnit: { color: palette.muted, fontSize: 9 },
  rowMissing: { color: palette.muted, fontSize: 10.5, fontWeight: "700", textAlign: "right" },
  chevronOpen: { transform: [{ rotate: "180deg" }] },
  detail: { marginTop: 4, marginBottom: 2, padding: 10, borderRadius: 11, borderWidth: 1, borderColor: palette.border, backgroundColor: "rgba(45,212,191,0.05)", gap: 8 },
  sleepBox: { gap: 3, paddingBottom: 2 },
  sleepLine: { color: palette.ink, fontSize: 12, fontWeight: "800", textAlign: "right" },
  sleepStages: { color: palette.cyan, fontSize: 10.5, fontWeight: "800", textAlign: "right" },
  detailLine: { color: palette.muted, fontSize: 10.5, lineHeight: 16, textAlign: "right" },
  actions: { flexDirection: "row-reverse", gap: 8 },
  actionBtn: { flex: 1, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: 11, borderWidth: 1, borderColor: palette.border },
  actionText: { color: palette.cyan, fontSize: 11.5, fontWeight: "800" },
  actionDanger: { color: palette.coral, fontSize: 11.5, fontWeight: "800" },
  tile: { flexBasis: "31%", flexGrow: 1, backgroundColor: palette.raised, borderRadius: 11, borderWidth: 1, borderColor: palette.border, paddingVertical: 8, paddingHorizontal: 7, gap: 2 },
  tileOn: { borderColor: palette.cyan },
  tileTop: { flexDirection: "row-reverse", alignItems: "center", gap: 4 },
  tileLabel: { color: palette.ink, fontSize: 10.5, fontWeight: "700" },
  tileValueRow: { flexDirection: "row-reverse", alignItems: "baseline", gap: 3 },
  tileValue: { color: palette.emerald, fontSize: 16, fontWeight: "800", textAlign: "right" },
  tileUnit: { color: palette.muted, fontSize: 9 },
  tileValueMissing: { color: palette.muted, fontSize: 11, fontWeight: "700", textAlign: "right" },
  tileSource: { color: palette.muted, fontSize: 8.5, lineHeight: 12, textAlign: "right" },
  editWrap: { gap: 4 },
  editError: { color: palette.coral, fontSize: 10, textAlign: "right" },
  editRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8, backgroundColor: palette.raised, borderRadius: 10, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 10, paddingVertical: 8 },
  editLabel: { color: palette.ink, fontSize: 11.5, fontWeight: "700" },
  input: { flex: 1, backgroundColor: palette.canvas, borderRadius: 8, borderWidth: 1, borderColor: palette.border, color: palette.ink, fontSize: 12, paddingHorizontal: 8, paddingVertical: 6, textAlign: "right" },
  saveBtn: { backgroundColor: palette.cyan, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7 },
  saveText: { color: palette.canvas, fontSize: 11.5, fontWeight: "800" },
  sectionLabel: { color: palette.muted, fontSize: 10.5, fontWeight: "900", textAlign: "right", marginTop: 4 },
  trendCard: { gap: 10, backgroundColor: palette.card, borderRadius: 18, borderWidth: 1, borderColor: palette.border, padding: 14, marginTop: 14 },
  trendTitle: { color: palette.ink, fontSize: 13, fontWeight: "800" },
  trendChip: { borderRadius: 999, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 11, paddingVertical: 6 },
  trendChipOn: { borderColor: "rgba(45,212,191,0.55)", backgroundColor: "rgba(45,212,191,0.14)" },
  trendChipText: { color: palette.muted, fontSize: 10.5, fontWeight: "800" },
  trendChipTextOn: { color: palette.cyan },
  privacy: { color: palette.muted, fontSize: 9.5, textAlign: "right" },
});

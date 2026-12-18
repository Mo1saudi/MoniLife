import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import {
  EMPTY_METRICS,
  METRIC_LABELS,
  METRIC_ORDER,
  isMissing,
  loadManualMetrics,
  mergeMetrics,
  metricSourceLabel,
  metricValueText,
  parseManualInput,
  saveManualMetric,
  type MetricKey,
  type MetricsState,
} from "@/lib/health-metrics";
import { connectHealthConnect, healthConnectInfo, openHealthConnectPermissions, readTodayMetrics, type HealthConnectInfo } from "@/lib/health-connect";

const palette = { canvas: "#08182B", card: "#0A1D32", raised: "#0D2033", cyan: "#2DD4BF", emerald: "#5EEAD4", ink: "#EAF7F8", muted: "#7E96A8", border: "#1C3B56", amber: "#F2C14E", coral: "#EF5350", purple: "#B7A6FF" };

const ICONS: Record<MetricKey, keyof typeof MaterialIcons.glyphMap> = {
  steps: "directions-walk",
  pulse: "favorite-border",
  water: "water-drop",
  sleep: "bedtime",
};

/**
 * أول التاب: زر الاتصال بـ Health Connect، وبعده أربع بطاقات أرقام — خطوات، نبض، مية، نوم.
 *
 * كل بطاقة بتقول رقمها ومصدره، ولو مفيش رقم بتقول «مفيش بيانات» مش صفر. والإدخال اليدوي شغال في
 * كل الحالات: متصل، إذن جزئي، إذن ملغي، أو Health Connect مش موجود أصلًا.
 */
export function HealthMetricsPanel({ t }: { t: (ar: string, en: string) => string }) {
  const [info, setInfo] = useState<HealthConnectInfo | null>(null);
  const [manual, setManual] = useState<MetricsState>({ ...EMPTY_METRICS });
  const [connected, setConnected] = useState<MetricsState>({ ...EMPTY_METRICS });
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<MetricKey | null>(null);
  const [draft, setDraft] = useState("");

  const refresh = useCallback(async () => {
    const nextInfo = await healthConnectInfo();
    setInfo(nextInfo);
    if (nextInfo.status === "connected" || nextInfo.status === "partial") {
      setConnected(await readTodayMetrics());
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

  const metrics = useMemo(() => mergeMetrics(manual, connected), [manual, connected]);

  const connect = async () => {
    setBusy(true);
    try {
      const nextInfo = await connectHealthConnect();
      setInfo(nextInfo);
      setConnected(nextInfo.status === "connected" || nextInfo.status === "partial" ? await readTodayMetrics() : { ...EMPTY_METRICS });
    } finally {
      setBusy(false);
    }
  };

  const commit = async (key: MetricKey) => {
    const value = parseManualInput(key, draft);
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
          <Text style={styles.muted}>{statusLine}</Text>
        </View>
        <MaterialIcons name="favorite" size={20} color={palette.cyan} />
      </View>

      {unavailable ? null : (
        <Pressable
          onPress={connectedAll || partial ? () => openHealthConnectPermissions() : connect}
          disabled={busy}
          style={({ pressed }) => [styles.connect, pressed && styles.pressed, busy && styles.disabled]}
        >
          <MaterialIcons name={connectedAll || partial ? "settings" : "link"} size={17} color={palette.canvas} />
          <Text style={styles.connectText}>
            {connectedAll || partial
              ? t("إدارة الأذونات في Health Connect", "Manage permissions in Health Connect")
              : t("اتصال بـ Health Connect", "Connect with Health Connect")}
          </Text>
        </Pressable>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.grid}>
        {METRIC_ORDER.map((key) => {
          const reading = metrics[key];
          const missing = isMissing(reading);
          // «مفيش بيانات» و«مش مسموح» مش حاجة واحدة: الأولى معناها مفيش مصدر سجّل الرقم،
          // والتانية معناها إن إذن النوع ده مقفول فمش بنقرا منه أصلًا.
          const denied = missing && !unavailable && (info?.missing ?? []).includes(key);
          return (
            <View key={key} style={styles.tile}>
              <View style={styles.tileTop}>
                <MaterialIcons name={ICONS[key]} size={16} color={missing ? palette.muted : palette.cyan} />
                <Text style={styles.tileLabel}>{t(METRIC_LABELS[key].ar, METRIC_LABELS[key].en)}</Text>
              </View>
              <Text style={[styles.tileValue, missing && styles.tileValueMissing]}>
                {missing ? (denied ? t("مش مسموح", "Not allowed") : t("مفيش بيانات", "No data")) : metricValueText(key, reading?.value ?? null)}
              </Text>
              <Text style={styles.tileSource}>
                {missing
                  ? denied
                    ? t(`إذن ${METRIC_LABELS[key].ar} في Health Connect`, `${METRIC_LABELS[key].en} permission in Health Connect`)
                    : t("مفيش مصدر سجّل الرقم", "No source recorded it")
                  : metricSourceLabel(reading?.source ?? null, true)}
              </Text>
              {editing === key ? (
                <View style={styles.editRow}>
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    keyboardType="numeric"
                    placeholder={key === "sleep" ? t("بالدقايق", "in minutes") : t("الرقم", "value")}
                    placeholderTextColor={palette.muted}
                    style={styles.input}
                    autoFocus
                  />
                  <Pressable onPress={() => void commit(key)} style={styles.saveBtn}>
                    <Text style={styles.saveText}>{t("حفظ", "Save")}</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  onPress={() => {
                    setEditing(key);
                    setDraft(isMissing(reading) ? "" : String(Math.round((reading?.value ?? 0) * 10) / 10));
                  }}
                  style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}
                >
                  <MaterialIcons name="edit" size={13} color={palette.cyan} />
                  <Text style={styles.addText}>{t("أضف بنفسك", "Add it yourself")}</Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </ScrollView>

      <Text style={styles.privacy}>{t("كل الأرقام بتتقرا على تليفونك ومابتتبعتش لأي سيرفر.", "Everything is read on your phone and never sent to a server.")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: palette.card, borderRadius: 16, borderWidth: 1, borderColor: palette.border, padding: 14, gap: 10 },
  headerRow: { flexDirection: "row-reverse", alignItems: "flex-start", gap: 10 },
  headerText: { flex: 1, gap: 3 },
  title: { color: palette.ink, fontSize: 15, fontWeight: "800", textAlign: "right" },
  muted: { color: palette.muted, fontSize: 11.5, lineHeight: 18, textAlign: "right" },
  connect: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: palette.cyan, borderRadius: 12, paddingVertical: 11 },
  connectText: { color: palette.canvas, fontSize: 13, fontWeight: "800" },
  disabled: { opacity: 0.6 },
  pressed: { opacity: 0.85 },
  grid: { flexDirection: "row", gap: 8, paddingVertical: 2 },
  tile: { width: 132, backgroundColor: palette.raised, borderRadius: 12, borderWidth: 1, borderColor: palette.border, padding: 10, gap: 4 },
  tileTop: { flexDirection: "row-reverse", alignItems: "center", gap: 6 },
  tileLabel: { color: palette.ink, fontSize: 12, fontWeight: "700" },
  tileValue: { color: palette.emerald, fontSize: 16, fontWeight: "800", textAlign: "right" },
  tileValueMissing: { color: palette.muted, fontSize: 13, fontWeight: "700" },
  tileSource: { color: palette.muted, fontSize: 10, textAlign: "right" },
  editRow: { flexDirection: "row-reverse", alignItems: "center", gap: 6, marginTop: 2 },
  input: { flex: 1, backgroundColor: palette.canvas, borderRadius: 8, borderWidth: 1, borderColor: palette.border, color: palette.ink, fontSize: 12, paddingHorizontal: 8, paddingVertical: 6, textAlign: "right" },
  saveBtn: { backgroundColor: palette.cyan, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  saveText: { color: palette.canvas, fontSize: 11.5, fontWeight: "800" },
  addBtn: { flexDirection: "row-reverse", alignItems: "center", gap: 4, marginTop: 2 },
  addText: { color: palette.cyan, fontSize: 10.5, fontWeight: "700" },
  privacy: { color: palette.muted, fontSize: 10, textAlign: "right" },
});

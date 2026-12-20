import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import { connectHealthConnect, healthConnectInfo, openHealthConnectPermissions, type HealthConnectInfo } from "@/lib/health-connect";
import { METRIC_LABELS, METRIC_ORDER, type MetricKey } from "@/lib/health-metrics";
import { D } from "@/lib/design-tokens";

const colors = { card: D.panelAlt, ink: D.ink, muted: D.muted, border: D.border, cyan: D.accent, canvas: D.bg, coral: D.danger, gold: D.gold };

type Props = { isArabic: boolean };

/**
 * أذونات الصحة في الإعدادات: حالة كل نوع على حدة، وزرار يفتح إذن Health Connect، وزرار يفتح
 * إعدادات Health Connect على الجهاز. الأنواع اللي مش متاحة على الجهاز بتقول «مش متاح» مش «مقفول».
 */
export function HealthPermissionsCard({ isArabic }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [info, setInfo] = useState<HealthConnectInfo | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setInfo(await healthConnectInfo());
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const status = info?.status ?? "unavailable";
  const unavailable = status === "unavailable";
  const granted = info?.granted ?? [];

  const headline = unavailable
    ? t("Health Connect مش متاح على الجهاز ده", "Health Connect is not available on this phone")
    : status === "connected"
      ? t("كل الأنواع مسموحة", "All types are allowed")
      : status === "partial"
        ? t(`${granted.length} من ${METRIC_ORDER.length} أنواع مسموحة`, `${granted.length} of ${METRIC_ORDER.length} types allowed`)
        : t("لسه ماسمحتش لأي نوع", "No type is allowed yet");

  const describe = (key: MetricKey) => {
    if (unavailable) return t("مش متاح", "Not available");
    return granted.includes(key) ? t("مسموح", "Allowed") : t("مش مسموح", "Not allowed");
  };

  const allow = async () => {
    setBusy(true);
    try {
      setInfo(await connectHealthConnect());
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.icon}><MaterialIcons name="monitor-heart" size={19} color={colors.cyan} /></View>
        <View style={styles.copy}>
          <Text style={styles.title}>{t("أذونات الصحة", "Health permissions")}</Text>
          <Text style={styles.note}>{headline}</Text>
        </View>
      </View>

      <View style={styles.types}>
        {METRIC_ORDER.map((key) => {
          const allowed = !unavailable && granted.includes(key);
          return (
            <View key={key} style={styles.type}>
              <Text style={styles.typeName}>{isArabic ? METRIC_LABELS[key].ar : METRIC_LABELS[key].en}</Text>
              <Text style={[styles.typeState, allowed ? styles.stateOn : unavailable ? styles.stateOff : styles.stateMuted]}>{describe(key)}</Text>
            </View>
          );
        })}
      </View>

      {unavailable ? (
        <Text style={styles.hint}>{t("Health Connect بيشتغل من أندرويد 9. تقدر تكتب أرقامك بإيدك من تاب الصحة عادي.", "Health Connect runs from Android 9. You can still enter your numbers yourself from the Health tab.")}</Text>
      ) : (
        <View style={styles.actions}>
          <Pressable onPress={() => { void allow(); }} disabled={busy} style={({ pressed }) => [styles.primary, (pressed || busy) && styles.pressed]}>
            {busy ? <ActivityIndicator size="small" color={colors.canvas} /> : <MaterialIcons name="check-circle-outline" size={17} color={colors.canvas} />}
            <Text style={styles.primaryText}>{status === "connected" ? t("راجع الأذونات", "Review permissions") : t("اسمح بالأنواع", "Allow the types")}</Text>
          </Pressable>
          <Pressable onPress={openHealthConnectPermissions} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
            <MaterialIcons name="settings" size={16} color={colors.cyan} />
            <Text style={styles.secondaryText}>{t("إعدادات Health Connect", "Health Connect settings")}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 14 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.13)" },
  copy: { flex: 1, gap: 3 },
  title: { color: colors.ink, fontSize: 15, fontWeight: "900", textAlign: "right" },
  note: { color: colors.muted, fontSize: 12.5, lineHeight: 20, textAlign: "right" },
  types: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" },
  type: { flexBasis: "47%", flexGrow: 1, backgroundColor: "rgba(8,24,43,0.65)", borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingVertical: 9, paddingHorizontal: 11, gap: 3 },
  typeName: { color: colors.ink, fontSize: 13, fontWeight: "800", textAlign: "right" },
  typeState: { fontSize: 11.5, fontWeight: "800", textAlign: "right" },
  stateOn: { color: colors.cyan },
  stateMuted: { color: colors.muted },
  stateOff: { color: colors.gold },
  hint: { color: colors.muted, fontSize: 12.5, lineHeight: 21, textAlign: "right" },
  actions: { gap: 9 },
  primary: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.cyan, borderRadius: 14, paddingVertical: 12 },
  primaryText: { color: colors.canvas, fontSize: 13.5, fontWeight: "900" },
  secondary: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingVertical: 11 },
  secondaryText: { color: colors.cyan, fontSize: 13, fontWeight: "800" },
  pressed: { opacity: 0.85 },
});

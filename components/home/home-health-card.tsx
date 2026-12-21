import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { D } from "@/lib/design-tokens";

const colors = { card: D.panelAlt, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, purple: D.purple, border: "rgba(45,212,191,0.22)" };

type Props = {
  isArabic: boolean;
  steps: number | null;
  sleepMinutes: number | null;
  waterLiters: number | null;
  onOpen: () => void;
};

const formatNumber = (value: number, isArabic: boolean) => new Intl.NumberFormat(isArabic ? "ar-EG-u-nu-latn" : "en-US", { maximumFractionDigits: 1 }).format(value);

/**
 * كارت الصحة في شاشة اليوم: الخطوات والنوم والمياه في مكان واحد، ولو مفيش قراية
 * بيوضّح إن الربط محتاج يتظبط بدل ما يعرض صفر مضلل.
 */
export function HomeHealthCard({ isArabic, steps, sleepMinutes, waterLiters, onOpen }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const hasAny = steps !== null || sleepMinutes !== null || waterLiters !== null;
  const sleepHours = sleepMinutes === null ? null : Math.round((sleepMinutes / 60) * 10) / 10;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t("افتح الصحة", "Open health")} onPress={onOpen} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={[styles.head, isArabic && { flexDirection: "row-reverse" }]}>
        <View style={styles.icon}><MaterialIcons name="favorite-border" size={18} color={colors.emerald} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{t("صحتك النهاردة", "Your health today")}</Text>
          <Text style={styles.hint}>{hasAny ? t("من ساعتك وقراياتك اليدوية.", "From your watch and your own entries.") : t("اربط ساعتك أو سجّل قراية عشان الأرقام تظهر هنا.", "Connect your watch or log a reading to see numbers here.")}</Text>
        </View>
        <MaterialIcons name="chevron-left" size={18} color={colors.muted} />
      </View>
      <View style={[styles.row, isArabic && { flexDirection: "row-reverse" }]}>
        <View style={styles.tile}>
          <Text style={styles.tileLabel}>{t("خطوات", "Steps")}</Text>
          <Text style={styles.tileValue}>{steps === null ? "—" : formatNumber(steps, isArabic)}</Text>
        </View>
        <View style={styles.tile}>
          <Text style={styles.tileLabel}>{t("نوم", "Sleep")}</Text>
          <Text style={styles.tileValue}>{sleepHours === null ? "—" : `${formatNumber(sleepHours, isArabic)} ${t("س", "h")}`}</Text>
        </View>
        <View style={styles.tile}>
          <Text style={styles.tileLabel}>{t("مياه", "Water")}</Text>
          <Text style={styles.tileValue}>{waterLiters === null ? "—" : `${formatNumber(waterLiters, isArabic)} ${t("لتر", "L")}`}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 13, gap: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 9 },
  icon: { width: 32, height: 32, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.13)" },
  title: { color: colors.ink, fontSize: 12.5, fontWeight: "900", textAlign: "right" },
  hint: { color: colors.muted, fontSize: 9.5, marginTop: 2, textAlign: "right", lineHeight: 15 },
  row: { flexDirection: "row", gap: 7 },
  tile: { flex: 1, backgroundColor: "rgba(255,255,255,0.035)", borderRadius: 11, paddingVertical: 8, alignItems: "center" },
  tileLabel: { color: colors.muted, fontSize: 9, fontWeight: "700" },
  tileValue: { color: colors.ink, fontSize: 13, fontWeight: "900", marginTop: 3 },
  pressed: { opacity: 0.75 },
});

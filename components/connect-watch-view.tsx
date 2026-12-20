import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { connectHealthConnect, healthConnectInfo, openHealthConnectPermissions, type HealthConnectInfo } from "@/lib/health-connect";
import { D } from "@/lib/design-tokens";

const palette = { canvas: D.bg, card: D.panelAlt, raised: D.panel, cyan: D.accent, ink: D.ink, muted: D.muted, border: D.border, amber: D.gold, emerald: D.accentSoft };

type Props = { isArabic: boolean; onBack: () => void };

/**
 * شاشة «وصّل ساعتك»: أي ساعة بتكتب في Health Connect، التطبيق بيقرا منها. الشاشة بتشرح المسار
 * على تطبيق الساعة نفسه (زي oraimo Health)، وبتفتح إذن Health Connect من هنا، وبتقول بصراحة
 * إن تطبيق الساعة اللي مش بيدعم Health Connect مفيش قدامه غير الإدخال اليدوي.
 */
export function ConnectWatchView({ isArabic, onBack }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [info, setInfo] = useState<HealthConnectInfo | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => setInfo(await healthConnectInfo()), []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const unavailable = (info?.status ?? "unavailable") === "unavailable";
  const allowed = info?.granted.length ?? 0;

  const allow = async () => {
    setBusy(true);
    try {
      setInfo(await connectHealthConnect());
    } finally {
      setBusy(false);
    }
  };

  const steps: { icon: keyof typeof MaterialIcons.glyphMap; title: string; body: string }[] = [
    {
      icon: "watch",
      title: t("1. افتح تطبيق ساعتك", "1. Open your watch app"),
      body: t("زي oraimo Health أو أي تطبيق للساعة عندك، وسجّل دخول وسيب الساعة تتزامن مرة.", "Such as oraimo Health, or whichever app your watch uses. Sign in and let it sync once."),
    },
    {
      icon: "link",
      title: t("2. شغّل Health Connect جوه تطبيق الساعة", "2. Turn on Health Connect inside the watch app"),
      body: t("من «أنا / Me» أو «الإعدادات» دوّر على Health Connect وشغّله، وبعدها اختار «السماح للكل» (Allow all). من غير الخطوة دي الأرقام مش بتخرج من تطبيق الساعة.", "In Me or Settings, find Health Connect and turn it on, then choose Allow all. Without this step the numbers never leave the watch app."),
    },
    {
      icon: "favorite-border",
      title: t("3. شغّل النبض المستمر", "3. Turn on all-day heart rate"),
      body: t("الساعة بتسجل النبض وقت ما تقيسه بس. شغّل القياس المستمر من إعدادات الساعة عشان النبض يوصل طول اليوم.", "A watch only records the pulse it measures. Turn on continuous monitoring in the watch settings so it arrives through the day."),
    },
    {
      icon: "check-circle-outline",
      title: t("4. اسمح هنا", "4. Allow here"),
      body: t("ارجع للشاشة دي واضغط الزرار تحت، ووافق على الأنواع اللي عايزها. كل نوع بإذنه، وتقدر تلغي أي واحد بعدين.", "Come back here, tap the button below, and allow the types you want. Each type has its own permission and you can remove any of them later."),
    },
  ];

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Pressable onPress={onBack} style={({ pressed }) => [styles.back, pressed && styles.pressed]} accessibilityLabel={t("رجوع", "Back")}>
          <MaterialIcons name="arrow-forward" size={20} color={palette.ink} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>{t("الصحة", "Health")}</Text>
          <Text style={styles.title}>{t("وصّل ساعتك", "Connect your watch")}</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.lead}>{t("أي ساعة بتكتب في Health Connect، التطبيق بيقرا منها. مش بنكلّم الساعة نفسها — بنقرا اللي هي بتبعته للتليفون.", "Any watch that writes to Health Connect can feed the app. We never talk to the watch itself; we read what it sends to your phone.")}</Text>
        {unavailable ? (
          <View style={styles.notice}>
            <MaterialIcons name="info-outline" size={17} color={palette.amber} />
            <Text style={styles.noticeText}>{t("Health Connect نفسه بيشتغل من أندرويد 9. على الجهاز ده مفيش Health Connect، فالأرقام بتتكتب بإيدك من تاب الصحة.", "Health Connect itself runs from Android 9. This phone has no Health Connect, so the numbers are typed by hand from the Health tab.")}</Text>
          </View>
        ) : (
          <View style={styles.statusRow}>
            <Text style={styles.statusText}>{allowed ? t(`${allowed} أنواع مسموحة`, `${allowed} types allowed`) : t("لسه ماسمحتش لأي نوع", "No type is allowed yet")}</Text>
            <View style={[styles.dot, allowed ? styles.dotOn : styles.dotOff]} />
          </View>
        )}
      </View>

      <View style={styles.steps}>
        {steps.map((step) => (
          <View key={step.title} style={styles.step}>
            <View style={styles.stepIcon}><MaterialIcons name={step.icon} size={19} color={palette.cyan} /></View>
            <View style={styles.stepCopy}>
              <Text style={styles.stepTitle}>{step.title}</Text>
              <Text style={styles.stepBody}>{step.body}</Text>
            </View>
          </View>
        ))}
      </View>

      {unavailable ? null : (
        <View style={styles.actions}>
          <Pressable onPress={() => { void allow(); }} disabled={busy} style={({ pressed }) => [styles.primary, (pressed || busy) && styles.pressed]}>
            <MaterialIcons name="check-circle-outline" size={17} color={palette.canvas} />
            <Text style={styles.primaryText}>{busy ? t("بيتفتح…", "Opening…") : t("اسمح بالأنواع", "Allow the types")}</Text>
          </Pressable>
          <Pressable onPress={openHealthConnectPermissions} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
            <MaterialIcons name="settings" size={16} color={palette.cyan} />
            <Text style={styles.secondaryText}>{t("إعدادات Health Connect", "Health Connect settings")}</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t("مش لاقي Health Connect في تطبيق ساعتك؟", "No Health Connect switch in your watch app?")}</Text>
        <Text style={styles.body}>{t("بعض إصدارات تطبيقات الساعات مابتوصّلش بياناتها. جرّب تحديث تطبيق الساعة الأول؛ ولو لسه مفيش، اكتب الرقم بإيدك من تاب الصحة — كل رقم بيفضل بيقول مصدره، والفرق بين الاتنين واضح.", "Some watch app versions do not share their data. Try updating the watch app first; if the switch is still missing, type the number by hand from the Health tab — every number keeps its source, so the difference is clear.")}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48, gap: 16 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  back: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border },
  headerCopy: { flex: 1 },
  eyebrow: { color: palette.cyan, fontSize: 12, fontWeight: "800", textAlign: "right" },
  title: { color: palette.ink, fontSize: 25, fontWeight: "900", textAlign: "right", marginTop: 3 },
  card: { backgroundColor: palette.card, borderRadius: 22, borderWidth: 1, borderColor: palette.border, padding: 18, gap: 12 },
  lead: { color: "#D0DCE8", fontSize: 15, lineHeight: 27, textAlign: "right" },
  body: { color: "#D0DCE8", fontSize: 14.5, lineHeight: 25, textAlign: "right" },
  cardTitle: { color: palette.ink, fontSize: 16, fontWeight: "900", textAlign: "right" },
  notice: { flexDirection: "row", alignItems: "flex-start", gap: 8, backgroundColor: "rgba(242,193,78,0.10)", borderRadius: 14, padding: 12 },
  noticeText: { flex: 1, color: palette.amber, fontSize: 12.5, lineHeight: 21, textAlign: "right" },
  statusRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  statusText: { color: palette.muted, fontSize: 13, fontWeight: "800", textAlign: "right" },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dotOn: { backgroundColor: palette.emerald },
  dotOff: { backgroundColor: palette.muted },
  steps: { gap: 10 },
  step: { flexDirection: "row", alignItems: "flex-start", gap: 12, backgroundColor: palette.raised, borderRadius: 18, borderWidth: 1, borderColor: palette.border, padding: 15 },
  stepIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.13)" },
  stepCopy: { flex: 1, gap: 4 },
  stepTitle: { color: palette.ink, fontSize: 14.5, fontWeight: "900", textAlign: "right" },
  stepBody: { color: palette.muted, fontSize: 12.5, lineHeight: 21, textAlign: "right" },
  actions: { gap: 9 },
  primary: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: palette.cyan, borderRadius: 16, paddingVertical: 14 },
  primaryText: { color: palette.canvas, fontSize: 14.5, fontWeight: "900" },
  secondary: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 16, borderWidth: 1, borderColor: palette.border, paddingVertical: 13 },
  secondaryText: { color: palette.cyan, fontSize: 13.5, fontWeight: "800" },
  pressed: { opacity: 0.85 },
});

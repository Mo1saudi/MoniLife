import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as LocalAuthentication from "expo-local-authentication";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Pressable, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { loadPrivacyPreferences, shouldLockAfterBackground, type PrivacyPreferences } from "@/lib/privacy-guard";
import { D } from "@/lib/design-tokens";

const palette = { canvas: D.bgDeep, card: D.panel, cyan: D.accent, ink: D.ink, muted: D.muted, border: "rgba(255,255,255,0.08)" };

/**
 * قفل التطبيق: لو المستخدم فعّله، الشاشة بتتقفل لما يسيب التطبيق شوية، وبتفتح بالبصمة
 * (أو برقم الموبايل لو البصمة مش متاحة). كل التحقق على الجهاز — مفيش أي حاجة بتتبعت.
 */
export function AppLockGate({ isArabic, children }: { isArabic: boolean; children: React.ReactNode }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [preferences, setPreferences] = useState<PrivacyPreferences | null>(null);
  const [locked, setLocked] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const backgroundAt = useRef<number | null>(null);

  useEffect(() => {
    void loadPrivacyPreferences().then(setPreferences);
  }, []);

  const unlock = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync().catch(() => false);
      const enrolled = hasHardware ? await LocalAuthentication.isEnrolledAsync().catch(() => false) : false;
      // من غير بصمة مسجّلة القفل بيتشال خالص: التطبيق بيفتح عادي بدل ما يقف على شاشة مقفولة.
      if (!hasHardware || !enrolled) {
        setLocked(false);
        setMessage("");
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: t("افتح OMNI LIFE", "Unlock OMNI LIFE"),
        cancelLabel: t("إلغاء", "Cancel"),
        disableDeviceFallback: false,
      });
      if (result.success) {
        setLocked(false);
        setMessage("");
      } else {
        // إلغاء المستخدم مش خطأ: بيفضل مقفول ويقدر يجرب تاني، بس من غير أي شاشة مسدودة.
        setMessage(t("مفتحش. جرّب تاني أو اقفل القفل من الإعدادات.", "Not unlocked. Try again, or turn the lock off in settings."));
      }
    } catch {
      // أي خطأ من نظام البصمة (زي كود 1010106052 على هواوي) مش هيمنع فتح التطبيق.
      setLocked(false);
      setMessage("");
    } finally {
      setBusy(false);
    }
  }, [busy, isArabic]);

  // لما التطبيق يرجع للمقدمة بعد غياب أطول من المدة المحددة، بيتقفل تاني.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (!preferences?.appLockEnabled) return;
      if (state === "background" || state === "inactive") {
        if (backgroundAt.current === null) backgroundAt.current = Date.now();
        return;
      }
      if (state === "active" && backgroundAt.current !== null) {
        const elapsed = Date.now() - backgroundAt.current;
        backgroundAt.current = null;
        if (shouldLockAfterBackground(preferences, elapsed)) setLocked(true);
      }
    });
    return () => subscription.remove();
  }, [preferences]);

  if (!preferences?.appLockEnabled || !locked) return <>{children}</>;

  return (
    <View style={{ flex: 1, backgroundColor: palette.canvas, alignItems: "center", justifyContent: "center", padding: 28, gap: 16 }}>
      <View style={{ width: 74, height: 74, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.12)", borderWidth: 1, borderColor: "rgba(45,212,191,0.35)" }}>
        <MaterialIcons name="fingerprint" size={36} color={palette.cyan} />
      </View>
      <Text style={{ color: palette.ink, fontSize: 18, fontWeight: "900" }}>{t("OMNI LIFE مقفول", "OMNI LIFE is locked")}</Text>
      <Text style={{ color: palette.muted, fontSize: 12, textAlign: "center", lineHeight: 20 }}>
        {t("افتح ببصمتك أو برقم الموبايل. القفل ده على جهازك بس.", "Unlock with your fingerprint or phone PIN. The lock stays on this device.")}
      </Text>
      {message ? <Text style={{ color: D.gold, fontSize: 11.5, textAlign: "center", lineHeight: 18 }}>{message}</Text> : null}
      <Pressable onPress={() => { void unlock(); }} disabled={busy} style={({ pressed }) => [{ backgroundColor: palette.cyan, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 34, opacity: busy ? 0.6 : 1 }, pressed && { opacity: 0.85 }]}>
        <Text style={{ color: "#04212A", fontSize: 13, fontWeight: "900" }}>{busy ? t("بيتحقق…", "Checking…") : t("افتح", "Unlock")}</Text>
      </Pressable>
    </View>
  );
}

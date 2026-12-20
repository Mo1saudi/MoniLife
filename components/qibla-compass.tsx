import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { isCompassSupported, startCompass, stopCompass, subscribeHeading, type CompassAccuracy } from "@/lib/qibla-compass";
import { angleDelta, isAligned, needleRotation } from "@/lib/qibla-geometry";
import { D } from "@/lib/design-tokens";

const ACCENT = D.accent;
const EMERALD = "#34D399";
const MUTED = "#8FA6BC";
const WARN = D.gold;

/**
 * The Qibla needle that follows the phone. It reads the device's rotation vector through the app's own
 * bridge, stops the sensor when the screen closes, and says so plainly when the reading cannot be trusted
 * instead of pointing somewhere confidently wrong.
 */
export function QiblaCompass({ t, bearing }: { t: (ar: string, en: string) => string; bearing: number | null }) {
  const [heading, setHeading] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<CompassAccuracy>("unknown");
  const [supported, setSupported] = useState(true);
  const wasAligned = useRef(false);
  const aligned = isAligned(heading, bearing);

  useEffect(() => {
    if (!isCompassSupported()) {
      setSupported(false);
      return;
    }
    let cancelled = false;
    const subscription = subscribeHeading((reading) => {
      if (cancelled) return;
      setHeading(reading.heading);
      setAccuracy(reading.accuracy);
    });
    void startCompass().then((ok) => {
      if (!cancelled && !ok) setSupported(false);
    });
    // Leaving the screen must release the sensor: a live magnetometer is a real battery cost.
    return () => {
      cancelled = true;
      subscription.remove();
      void stopCompass();
    };
  }, []);

  useEffect(() => {
    if (aligned && !wasAligned.current) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    wasAligned.current = aligned;
  }, [aligned]);

  const weak = accuracy === "low" || accuracy === "unreliable";
  const rotation = needleRotation(heading, bearing);
  const delta = heading !== null && bearing !== null ? Math.round(angleDelta(heading, bearing)) : null;
  const needleColor = aligned ? EMERALD : weak ? WARN : ACCENT;

  const status = !supported
    ? t("الجهاز ده مش فيه حساس اتجاه — استخدم الزاوية المكتوبة فوق.", "This device has no direction sensor — use the angle above.")
    : bearing === null
      ? t("محتاجين مكانك عشان نحسب اتجاه القبلة.", "We need your place to compute the Qibla.")
      : aligned
        ? t("اتظبطت على القبلة", "You are facing the Qibla")
        : weak
          ? t("دقة الحساس ضعيفة — حرّك الموبايل على شكل رقم 8 لمعايرته.", "The sensor is not accurate — move the phone in a figure 8 to calibrate it.")
          : t(`لف الموبايل ${Math.abs(delta ?? 0)}° ${(delta ?? 0) > 0 ? "يمين" : "شمال"}`, `Turn ${Math.abs(delta ?? 0)}° ${(delta ?? 0) > 0 ? "right" : "left"}`);

  return (
    <View style={{ alignItems: "center", gap: 10 }}>
      <View style={{ width: 168, height: 168, borderRadius: 84, borderWidth: 1.5, borderColor: aligned ? EMERALD : "rgba(45,212,191,0.35)", alignItems: "center", justifyContent: "center", backgroundColor: aligned ? "rgba(52,211,153,0.10)" : "rgba(45,212,191,0.06)" }}>
        <View style={{ position: "absolute", top: 8 }}>
          <Text style={{ color: MUTED, fontSize: 11, fontWeight: "700" }}>{t("ش", "N")}</Text>
        </View>
        <View style={{ width: 3, height: 66, borderRadius: 3, backgroundColor: needleColor, transform: [{ rotate: `${rotation}deg` }] }} />
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: needleColor, marginTop: 4 }} />
      </View>
      <Text style={{ color: aligned ? EMERALD : weak ? WARN : MUTED, fontSize: 13, fontWeight: "700", textAlign: "center" }}>{status}</Text>
      {bearing !== null && supported ? (
        <Text style={{ color: MUTED, fontSize: 11 }}>
          {t(`القبلة ${bearing}° من الشمال · الموبايل دلوقتي ${Math.round(heading ?? 0)}°`, `Qibla ${bearing}° from north · phone now ${Math.round(heading ?? 0)}°`)}
        </Text>
      ) : null}
    </View>
  );
}

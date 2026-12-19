import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as Speech from "expo-speech";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";

/**
 * «اسمع ملخص يومك»: بيقرا ملخص اليوم بصوت عربي على الجهاز نفسه (محرك الصوت بتاع الموبايل).
 * مفيش أي تسجيل بيتبعت لأي سيرفر.
 */
export function DailySummarySpeak({ isArabic, summary }: { isArabic: boolean; summary: string }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [speaking, setSpeaking] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => () => { void Speech.stop(); }, []);

  const toggle = async () => {
    if (speaking) {
      await Speech.stop();
      setSpeaking(false);
      return;
    }
    setNote("");
    try {
      const voices = await Speech.getAvailableVoicesAsync().catch(() => []);
      const arabicVoice = voices.find((voice) => (voice.language ?? "").toLowerCase().startsWith("ar"));
      if (!arabicVoice && isArabic) {
        setNote(t("مفيش صوت عربي متسجل على الجهاز — التطبيق هيقرا بالإنجليزي أو مايتكلمش. نزّل صوت عربي من إعدادات الموبايل.", "No Arabic voice is installed on this phone, so the summary may read in another language. Add an Arabic voice in the phone settings."));
      }
      setSpeaking(true);
      Speech.speak(summary, {
        language: arabicVoice?.language ?? (isArabic ? "ar-EG" : "en-US"),
        voice: arabicVoice?.identifier,
        rate: 0.95,
        onDone: () => setSpeaking(false),
        onStopped: () => setSpeaking(false),
        onError: () => {
          setSpeaking(false);
          setNote(t("الصوت مش متاح على الجهاز ده.", "Speech is not available on this device."));
        },
      });
    } catch {
      setSpeaking(false);
      setNote(t("الصوت مش متاح على الجهاز ده.", "Speech is not available on this device."));
    }
  };

  return (
    <View style={{ gap: 6, marginTop: 10 }}>
      <Pressable
        accessibilityRole="button"
        onPress={() => { void toggle(); }}
        style={({ pressed }) => [{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 12, borderWidth: 1, borderColor: "rgba(45,212,191,0.45)", backgroundColor: "rgba(45,212,191,0.12)", paddingVertical: 10 }, pressed && { opacity: 0.8 }]}
      >
        <MaterialIcons name={speaking ? "stop-circle" : "volume-up"} size={17} color="#2DD4BF" />
        <Text style={{ color: "#2DD4BF", fontSize: 11.5, fontWeight: "800" }}>{speaking ? t("وقف القراية", "Stop") : t("اسمع ملخص يومك", "Hear your day")}</Text>
      </Pressable>
      {note ? <Text style={{ color: "#F2C14E", fontSize: 10, lineHeight: 16, textAlign: isArabic ? "right" : "left" }}>{note}</Text> : null}
    </View>
  );
}

/** بيبني جملة واحدة مفهومة من أرقام اليوم — مفيش أي رقم مخترع. */
export function buildDailySummaryText(input: { isArabic: boolean; tasksLeft: number; firstTask?: string | null; habitsDone: number; habitsTotal: number; spent: number; nextPrayer?: string | null }): string {
  const { isArabic } = input;
  const parts: string[] = [];
  if (isArabic) {
    parts.push("ملخص يومك في OMNI LIFE.");
    if (input.nextPrayer) parts.push(`الصلاة الجاية ${input.nextPrayer}.`);
    if (input.tasksLeft > 0) parts.push(`فاضل ${input.tasksLeft} مهمة، وأولها ${input.firstTask ?? "مهمة صغيرة"}.`);
    else parts.push("مفيش مهام مفتوحة، خلصت كل حاجة.");
    if (input.habitsTotal > 0) parts.push(`عاداتك ${input.habitsDone} من ${input.habitsTotal}.`);
    parts.push(`مصروف النهاردة ${input.spent} جنيه.`);
    parts.push("ابدأ بأصغر خطوة، وإحنا معاك.");
  } else {
    parts.push("Your OMNI LIFE day.");
    if (input.nextPrayer) parts.push(`Next prayer is ${input.nextPrayer}.`);
    parts.push(input.tasksLeft > 0 ? `${input.tasksLeft} tasks left.` : "No open tasks.");
    if (input.habitsTotal > 0) parts.push(`${input.habitsDone} of ${input.habitsTotal} habits done.`);
    parts.push(`${input.spent} EGP spent today.`);
  }
  return parts.join(" ");
}

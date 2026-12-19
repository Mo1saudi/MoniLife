import * as Speech from "expo-speech";
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { OmniText as Text } from "@/components/omni-text";
import { ToolScreen, toolStyles as S } from "@/components/tool-screen";
import { buildWeeklyReviewScript, type WeeklyVoiceInput } from "@/lib/weekly-voice-review";

/**
 * «مراجعة الأسبوع بالصوت»: نفس صوت «ملخص اليوم» على محرك صوت الموبايل، والنص مكتوب تحت.
 * مفيش أي صوت بيتبعت لأي سيرفر.
 */

type Props = { visible: boolean; isArabic: boolean; onClose: () => void; input: WeeklyVoiceInput };

export function WeeklyVoiceReviewView({ visible, isArabic, onClose, input }: Props) {
  const [speaking, setSpeaking] = useState(false);
  const [note, setNote] = useState("");
  const review = useMemo(() => buildWeeklyReviewScript(input), [input]);
  const t = (ar: string, en: string) => (isArabic ? ar : en);

  useEffect(() => {
    if (visible) return;
    void Speech.stop();
    setSpeaking(false);
  }, [visible]);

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
        setNote(t("مفيش صوت عربي متسجل على الجهاز — نزّل صوت عربي من إعدادات الموبايل.", "No Arabic voice is installed on this phone. Add one in the phone settings."));
      }
      setSpeaking(true);
      Speech.speak(review.text, {
        language: arabicVoice?.language ?? (isArabic ? "ar-EG" : "en-US"),
        voice: arabicVoice?.identifier,
        rate: 0.95,
        onDone: () => setSpeaking(false),
        onStopped: () => setSpeaking(false),
        onError: () => { setSpeaking(false); setNote(t("الصوت مش متاح على الجهاز ده.", "Speech is not available on this device.")); },
      });
    } catch {
      setSpeaking(false);
      setNote(t("الصوت مش متاح على الجهاز ده.", "Speech is not available on this device."));
    }
  };

  return (
    <ToolScreen visible={visible} isArabic={isArabic} title={t("مراجعة الأسبوع", "Weekly review")} subtitle={t("ملخص أسبوعك بالصوت", "Your week, read out loud")} onClose={onClose}>
      <View style={S.card}>
        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12 }}>
          <Pressable onPress={() => { void toggle(); }} accessibilityRole="button" accessibilityLabel={speaking ? t("إيقاف", "Stop") : t("اسمع", "Listen")} style={({ pressed }) => [{ width: 52, height: 52, borderRadius: 26, backgroundColor: "#2DD4BF", alignItems: "center", justifyContent: "center" }, pressed && { opacity: 0.8 }]}>
            <MaterialIcons name={speaking ? "stop" : "play-arrow"} size={26} color="#04212A" />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={{ color: "#EAF7F8", fontSize: 14, fontWeight: "900", textAlign: "right" }}>{t("ملخص الأسبوع", "This week")}</Text>
            <Text style={S.hint}>{t("فلوس · مهام · عادات", "Money · tasks · habits")}</Text>
          </View>
        </View>
        {note ? <Text style={[S.hint, { color: "#F2C14E" }]}>{note}</Text> : null}
      </View>

      <View style={S.card}>
        {review.lines.map((line) => (
          <Text key={line} style={{ color: "#C9D8E2", fontSize: 12, lineHeight: 23, textAlign: "right" }}>{line}</Text>
        ))}
      </View>

      <View style={[S.card, { borderColor: "rgba(45,212,191,0.35)" }]}>
        <Text style={{ color: "#2DD4BF", fontSize: 13, fontWeight: "900", textAlign: "right" }}>{t("ركّز الأسبوع الجاي على", "Focus next week")}</Text>
        <Text style={{ color: "#EAF7F8", fontSize: 12, lineHeight: 23, textAlign: "right" }}>{review.focus}</Text>
      </View>
    </ToolScreen>
  );
}

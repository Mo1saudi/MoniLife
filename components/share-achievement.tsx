import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as Sharing from "expo-sharing";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { captureRef } from "react-native-view-shot";

import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";

/**
 * «شارك إنجازك»: بياخد صورة للكارت اللي جنبه ويبعتها من شيت المشاركة.
 * الكارت هو اللي بيتصوّر — مش الشاشة كلها — فالصورة تطلع نضيفة.
 */
type Props = {
  isArabic: boolean;
  title: string;
  lines: string[];
  caption?: string;
};

export function ShareAchievementCard({ isArabic, title, lines, caption }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const cardRef = useRef<View>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const share = async () => {
    if (busy) return;
    setBusy(true);
    setNote("");
    try {
      const uri = await captureRef(cardRef, { format: "png", quality: 1, result: "tmpfile" });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "OMNI LIFE" });
        setNote(t("الصورة جاهزة.", "The image is ready."));
      } else {
        setNote(t("المشاركة مش متاحة على الجهاز ده.", "Sharing is not available on this device."));
      }
    } catch {
      setNote(t("مقدرتش أصوّر الكارت. جرّب تاني.", "Could not capture the card. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 8, marginTop: 10 }}>
      <View
        ref={cardRef}
        collapsable={false}
        style={{ backgroundColor: D.bg, borderRadius: 18, borderWidth: 1, borderColor: "rgba(45,212,191,0.35)", padding: 16, gap: 8 }}
      >
        <Text style={{ color: D.accent, fontSize: 11, fontWeight: "800", textAlign: isArabic ? "right" : "left" }}>OMNI LIFE</Text>
        <Text style={{ color: D.ink, fontSize: 16, fontWeight: "900", textAlign: isArabic ? "right" : "left" }}>{title}</Text>
        {lines.map((line) => (
          <Text key={line} style={{ color: "#B7CBD8", fontSize: 12, lineHeight: 20, textAlign: isArabic ? "right" : "left" }}>{line}</Text>
        ))}
        {caption ? <Text style={{ color: D.muted, fontSize: 10, textAlign: isArabic ? "right" : "left" }}>{caption}</Text> : null}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => { void share(); }}
        disabled={busy}
        style={({ pressed }) => [{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 12, borderWidth: 1, borderColor: "rgba(242,193,78,0.45)", backgroundColor: "rgba(242,193,78,0.12)", paddingVertical: 10, opacity: busy ? 0.6 : 1 }, pressed && { opacity: 0.8 }]}
      >
        <MaterialIcons name="ios-share" size={17} color={D.gold} />
        <Text style={{ color: D.gold, fontSize: 11.5, fontWeight: "800" }}>{busy ? t("بيتصوّر…", "Capturing…") : t("شارك إنجازك كصورة", "Share as an image")}</Text>
      </Pressable>
      {note ? <Text style={{ color: D.muted, fontSize: 10, textAlign: isArabic ? "right" : "left" }}>{note}</Text> : null}
    </View>
  );
}

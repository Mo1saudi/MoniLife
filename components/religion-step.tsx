import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { RELIGION_OPTIONS, type ReligionChoice } from "@/lib/religion-preference";
import { D } from "@/lib/design-tokens";

const colors = { canvas: D.bg, card: D.panelAlt, panel: D.panel, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: "rgba(45,212,191,0.22)" };

type Props = {
  isArabic: boolean;
  initialChoice?: ReligionChoice | null;
  busy?: boolean;
  onChoose: (choice: ReligionChoice) => void;
  onLater?: () => void;
};

/** Registration step that decides whether the religious parts of the app exist for this account. */
export function ReligionStep({ isArabic, initialChoice = null, busy = false, onChoose, onLater }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [selected, setSelected] = useState<ReligionChoice | null>(initialChoice);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.head}>
          <Text style={styles.step}>{t("اختيار الديانة", "Religion")}</Text>
          <Text style={styles.brand}>OMNI LIFE</Text>
        </View>
        <View style={styles.progress}>
          {[0, 1, 2, 3, 4].map((index) => <View key={index} style={[styles.progressBar, index < 3 && styles.progressOn]} />)}
        </View>

        <Text accessibilityRole="header" style={styles.title}>{t("ديانتك إيه؟", "What is your religion?")}</Text>
        <Text style={styles.subtitle}>{t("بنستخدمها عشان نظهّرلك اللي يخصك بس. مش بتتبعت لأي حد، ومش بتظهر في أي مكان تاني.", "It only decides what you see. It is never shared, and it does not appear anywhere else.")}</Text>

        <View style={styles.options}>
          {RELIGION_OPTIONS.map((option) => {
            const active = selected === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                onPress={() => setSelected(option.value)}
                style={({ pressed }) => [styles.option, active && styles.optionActive, pressed && styles.pressed]}
              >
                <View style={styles.optionCopy}>
                  <Text style={styles.optionTitle}>{isArabic ? option.ar : option.en}</Text>
                  <Text style={styles.optionDetail}>{isArabic ? option.detailAr : option.detailEn}</Text>
                </View>
                <View style={[styles.radio, active && styles.radioActive]} />
              </Pressable>
            );
          })}
        </View>

        <View style={styles.note}>
          <MaterialIcons name="info-outline" size={15} color={colors.emerald} />
          <Text style={styles.noteText}>
            {t("لو مسلم: كل حاجة دينية بتظهر. أي اختيار تاني: مخفية تمامًا — مش معطّلة، مش موجودة في القوايم ولا في الإعدادات.", "Muslim shows everything religious. Any other answer hides it completely: not switched off, simply absent from lists and settings.")}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={!selected || busy}
          onPress={() => { if (selected) onChoose(selected); }}
          style={({ pressed }) => [styles.primary, (!selected || busy) && styles.dim, pressed && styles.pressed]}
        >
          <Text style={styles.primaryText}>{busy ? t("بيتحفظ…", "Saving…") : t("متابعة", "Continue")}</Text>
        </Pressable>
        {onLater ? (
          <Pressable accessibilityRole="button" onPress={onLater} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
            <Text style={styles.secondaryText}>{t("أختار بعدين", "Choose later")}</Text>
          </Pressable>
        ) : null}
        <Text style={styles.footer}>{t("تقدر تغيّرها في أي وقت من الإعدادات › الديانة", "You can change it any time from Settings › Religion")}</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: 20, paddingTop: 26, paddingBottom: 30, gap: 14 },
  head: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  step: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  brand: { color: colors.emerald, fontSize: 12, fontWeight: "900", letterSpacing: 2 },
  progress: { flexDirection: "row-reverse", gap: 6, marginBottom: 6 },
  progressBar: { flex: 1, height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.10)" },
  progressOn: { backgroundColor: colors.cyan },
  title: { color: colors.ink, fontSize: 28, fontWeight: "900", textAlign: "right", writingDirection: "rtl" },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 21, textAlign: "right", writingDirection: "rtl" },
  options: { gap: 10, marginTop: 4 },
  option: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(45,212,191,0.16)" },
  optionActive: { borderColor: colors.cyan, backgroundColor: "rgba(45,212,191,0.10)" },
  optionCopy: { flex: 1, alignItems: "flex-end", gap: 3 },
  optionTitle: { color: colors.ink, fontSize: 14, fontWeight: "900", textAlign: "right", writingDirection: "rtl" },
  optionDetail: { color: colors.muted, fontSize: 10, lineHeight: 16, textAlign: "right", writingDirection: "rtl" },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.6, borderColor: "rgba(45,212,191,0.45)" },
  radioActive: { borderWidth: 6, borderColor: colors.cyan },
  note: { flexDirection: "row-reverse", alignItems: "flex-start", gap: 8, padding: 16, borderRadius: 16, backgroundColor: colors.panel, borderWidth: 1, borderColor: "rgba(45,212,191,0.35)" },
  noteText: { flex: 1, color: colors.ink, fontSize: 12, lineHeight: 19, textAlign: "right", writingDirection: "rtl" },
  primary: { minHeight: 50, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: colors.cyan, marginTop: 4 },
  primaryText: { color: "#06202c", fontSize: 14, fontWeight: "900" },
  secondary: { minHeight: 44, borderRadius: 15, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(45,212,191,0.3)", backgroundColor: "rgba(45,212,191,0.06)" },
  secondaryText: { color: colors.cyan, fontSize: 14, fontWeight: "900" },
  footer: { color: colors.muted, fontSize: 10, textAlign: "center", writingDirection: "rtl", marginTop: 4 },
  dim: { opacity: 0.5 },
  pressed: { opacity: 0.8 },
});

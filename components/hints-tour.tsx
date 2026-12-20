import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { HINT_STEPS } from "@/lib/hints";
import { D } from "@/lib/design-tokens";

const palette = { canvas: D.bg, card: D.panel, cyan: D.accent, ink: D.ink, muted: D.muted, border: D.border };

/**
 * توريال التلميحات: خطوة لكل قسم، جملة عملية واحدة، ويتقفل بعد آخر خطوة أو بـ«تخطي».
 * بيتعرض أول مرة، وبيترجع من الإعدادات.
 */
export function HintsTour({ visible, isArabic, onDone }: { visible: boolean; isArabic: boolean; onDone: () => void }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [index, setIndex] = useState(0);
  const step = HINT_STEPS[Math.min(index, HINT_STEPS.length - 1)];
  const last = index >= HINT_STEPS.length - 1;

  const close = () => {
    setIndex(0);
    onDone();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={[styles.head, isArabic && styles.rowReverse]}>
            <View style={styles.iconPill}>
              <MaterialIcons name={step.icon as keyof typeof MaterialIcons.glyphMap} size={22} color={palette.cyan} />
            </View>
            <Text style={[styles.title, { textAlign: isArabic ? "right" : "left" }]}>{t(step.titleAr, step.titleEn)}</Text>
          </View>
          <Text style={[styles.body, { textAlign: isArabic ? "right" : "left" }]}>{t(step.bodyAr, step.bodyEn)}</Text>

          <View style={[styles.dots, isArabic && styles.rowReverse]}>
            {HINT_STEPS.map((item, position) => (
              <View key={item.id} style={[styles.dot, position === index && styles.dotOn]} />
            ))}
          </View>

          <View style={[styles.actions, isArabic && styles.rowReverse]}>
            <Pressable onPress={close} accessibilityRole="button" style={({ pressed }) => [styles.skip, pressed && styles.pressed]}>
              <Text style={styles.skipText}>{t("تخطي", "Skip")}</Text>
            </Pressable>
            <Pressable
              onPress={() => (last ? close() : setIndex(index + 1))}
              accessibilityRole="button"
              style={({ pressed }) => [styles.next, pressed && styles.pressed]}
            >
              <Text style={styles.nextText}>{last ? t("يلا بينا", "Let’s go") : t("التالي", "Next")}</Text>
              <MaterialIcons name={isArabic ? "chevron-left" : "chevron-right"} size={17} color={palette.canvas} />
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(3,10,20,0.82)", alignItems: "center", justifyContent: "center", padding: 22 },
  sheet: { width: "100%", maxWidth: 420, backgroundColor: palette.card, borderRadius: 20, borderWidth: 1, borderColor: palette.border, padding: 18, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  rowReverse: { flexDirection: "row-reverse" },
  iconPill: { width: 40, height: 40, borderRadius: 12, backgroundColor: "rgba(45,212,191,0.14)", alignItems: "center", justifyContent: "center" },
  title: { flex: 1, color: palette.ink, fontSize: 17, fontWeight: "800" },
  body: { color: palette.muted, fontSize: 13, lineHeight: 22 },
  dots: { flexDirection: "row", gap: 6, justifyContent: "center", marginTop: 4 },
  dot: { width: 7, height: 7, borderRadius: 99, backgroundColor: palette.border },
  dotOn: { backgroundColor: palette.cyan, width: 18 },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 },
  skip: { paddingVertical: 10, paddingHorizontal: 8 },
  skipText: { color: palette.muted, fontSize: 13, fontWeight: "700" },
  next: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: palette.cyan, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 18 },
  nextText: { color: palette.canvas, fontSize: 13.5, fontWeight: "800" },
  pressed: { opacity: 0.85 },
});

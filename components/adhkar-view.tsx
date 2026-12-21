import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";
import { ADHKAR_PERIODS, adhkarProgress, adhkarStorageKey, buildAdhkarList, suggestedAdhkarPeriod, type AdhkarPeriod } from "@/lib/adhkar";

const palette = { card: D.panelAlt, panel: D.panel, border: D.border, ink: D.ink, muted: D.muted, accent: D.accent, gold: D.gold, canvas: D.bgDeep };

/**
 * «الأذكار»: نص كامل وعدّاد لكل ذكر. العدّاد بيتحفظ لكل يوم، وبيتصفّر لوحده أول يوم جديد.
 */
export function AdhkarView({ visible, isArabic, onClose }: { visible: boolean; isArabic: boolean; onClose: () => void }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [period, setPeriod] = useState<AdhkarPeriod>(() => suggestedAdhkarPeriod(new Date()));
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState(false);

  const items = useMemo(() => buildAdhkarList(period), [period]);
  const key = useMemo(() => adhkarStorageKey(period, new Date()), [period]);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setLoaded(false);
    void AsyncStorage.getItem(key)
      .then((raw) => {
        if (!alive) return;
        try {
          const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {};
          setCounts(parsed && typeof parsed === "object" ? parsed : {});
        } catch {
          setCounts({});
        }
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
    return () => {
      alive = false;
    };
  }, [key, visible]);

  const bump = (id: string, max: number) => {
    setCounts((current) => {
      const next = { ...current, [id]: Math.min(max, (current[id] ?? 0) + 1) };
      void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  };

  const reset = () => {
    setCounts({});
    void AsyncStorage.setItem(key, JSON.stringify({})).catch(() => undefined);
  };

  const progress = adhkarProgress(items, counts);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.head}>
            <View style={styles.icon}><MaterialIcons name="auto-stories" size={20} color={palette.accent} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t("الأذكار", "Adhkar")}</Text>
              <Text style={styles.subtitle}>{t(`${progress.done} من ${progress.total} خلصت`, `${progress.done} of ${progress.total} done`)}</Text>
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("إغلاق", "Close")} style={styles.close}>
              <MaterialIcons name="close" size={20} color={palette.muted} />
            </Pressable>
          </View>

          <View style={styles.tabs}>
            {ADHKAR_PERIODS.map((entry) => (
              <Pressable
                key={entry.key}
                onPress={() => setPeriod(entry.key)}
                style={[styles.tab, period === entry.key && styles.tabOn]}
                accessibilityRole="button"
              >
                <Text style={[styles.tabText, period === entry.key && styles.tabTextOn]}>{isArabic ? entry.ar : entry.en}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.round(progress.ratio * 100)}%` }]} />
          </View>

          <ScrollView style={{ maxHeight: 470 }} contentContainerStyle={{ gap: 10, paddingBottom: 6 }} showsVerticalScrollIndicator={false}>
            {!loaded ? <Text style={styles.muted}>{t("بيتحمّل…", "Loading…")}</Text> : null}
            {items.map((item) => {
              const count = counts[item.id] ?? 0;
              const done = count >= item.count;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => bump(item.id, item.count)}
                  style={[styles.item, done && styles.itemDone]}
                  accessibilityRole="button"
                  accessibilityLabel={t(`اذكر: ${item.text.slice(0, 40)}`, `Dhikr: ${item.text.slice(0, 40)}`)}
                  accessibilityHint={t("دوس لتحسب مرة", "Tap to count one")}
                >
                  <View style={styles.itemHead}>
                    <View style={[styles.counter, done && styles.counterDone]}>
                      <Text style={[styles.counterText, done && styles.counterTextDone]}>{count}/{item.count}</Text>
                    </View>
                    {done ? <MaterialIcons name="check-circle" size={17} color={palette.accent} /> : null}
                  </View>
                  <Text style={styles.text}>{item.text}</Text>
                  {item.virtue ? <Text style={styles.virtue}>{item.virtue}</Text> : null}
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable onPress={reset} style={styles.reset} accessibilityRole="button">
            <MaterialIcons name="restart-alt" size={16} color={palette.muted} />
            <Text style={styles.resetText}>{t("ابدأ العدّاد من الأول", "Reset the counters")}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(3,10,18,0.80)", justifyContent: "flex-end" },
  sheet: { backgroundColor: palette.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, borderColor: palette.border, padding: 18, paddingBottom: 26, gap: 12 },
  head: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  icon: { width: 36, height: 36, borderRadius: 12, backgroundColor: "rgba(45,212,191,0.14)", alignItems: "center", justifyContent: "center" },
  title: { color: palette.ink, fontSize: 16, fontWeight: "900", textAlign: "right" },
  subtitle: { color: palette.muted, fontSize: 10.5, textAlign: "right", marginTop: 2 },
  close: { padding: 6 },
  tabs: { flexDirection: "row-reverse", gap: 8 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: palette.border, alignItems: "center" },
  tabOn: { backgroundColor: "rgba(45,212,191,0.14)", borderColor: palette.accent },
  tabText: { color: palette.muted, fontSize: 11, fontWeight: "800" },
  tabTextOn: { color: palette.accent },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: palette.panel, overflow: "hidden" },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: palette.accent },
  item: { backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.border, borderRadius: 16, padding: 13, gap: 8 },
  itemDone: { borderColor: palette.accent },
  itemHead: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  counter: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.06)" },
  counterDone: { backgroundColor: "rgba(45,212,191,0.18)" },
  counterText: { color: palette.muted, fontSize: 10.5, fontWeight: "900" },
  counterTextDone: { color: palette.accent },
  text: { color: palette.ink, fontSize: 13.5, lineHeight: 26, textAlign: "right" },
  virtue: { color: palette.gold, fontSize: 10.5, lineHeight: 18, textAlign: "right" },
  muted: { color: palette.muted, fontSize: 11, textAlign: "right" },
  reset: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 8 },
  resetText: { color: palette.muted, fontSize: 11, fontWeight: "800" },
});

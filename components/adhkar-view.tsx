import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";
import { ADHKAR_FAVOURITES_KEY, ADHKAR_PERIODS, adhkarDailyWird, adhkarProgress, adhkarStorageKey, allAdhkar, buildAdhkarList, searchAdhkar, suggestedAdhkarPeriod, type AdhkarPeriod } from "@/lib/adhkar";

const palette = { card: D.panelAlt, panel: D.panel, border: D.border, ink: D.ink, muted: D.muted, accent: D.accent, gold: D.gold, canvas: D.bgDeep };

/**
 * «الأذكار»: نص كامل وعدّاد لكل ذكر. العدّاد بيتحفظ لكل يوم، وبيتصفّر لوحده أول يوم جديد.
 */
export function AdhkarView({ visible, isArabic, onClose }: { visible: boolean; isArabic: boolean; onClose: () => void }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [period, setPeriod] = useState<AdhkarPeriod>(() => suggestedAdhkarPeriod(new Date()));
  const [countsByKey, setCountsByKey] = useState<Record<string, Record<string, number>>>({});
  const [favourites, setFavourites] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const counts = countsByKey[period] ?? {};
  const key = useMemo(() => adhkarStorageKey(period, new Date()), [period]);
  const searching = query.trim().length > 0 || favouritesOnly;
  const items = useMemo(() => {
    if (favouritesOnly) return allAdhkar().filter((item) => favourites.includes(item.id));
    if (query.trim()) return searchAdhkar(query);
    return buildAdhkarList(period);
  }, [favourites, favouritesOnly, period, query]);
  const wird = useMemo(() => adhkarDailyWird(countsByKey), [countsByKey]);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setLoaded(false);
    void (async () => {
      const keys = ADHKAR_PERIODS.map((entry) => adhkarStorageKey(entry.key, new Date()));
      const [raws, favRaw] = await Promise.all([Promise.all(keys.map((item) => AsyncStorage.getItem(item))), AsyncStorage.getItem(ADHKAR_FAVOURITES_KEY)]);
      if (!alive) return;
      const next: Record<string, Record<string, number>> = {};
      ADHKAR_PERIODS.forEach((entry, index) => {
        try {
          const parsed = raws[index] ? (JSON.parse(raws[index] as string) as Record<string, number>) : {};
          next[entry.key] = parsed && typeof parsed === "object" ? parsed : {};
        } catch {
          next[entry.key] = {};
        }
      });
      setCountsByKey(next);
      try {
        const parsedFav = favRaw ? (JSON.parse(favRaw) as string[]) : [];
        setFavourites(Array.isArray(parsedFav) ? parsedFav.filter((item) => typeof item === "string") : []);
      } catch {
        setFavourites([]);
      }
      setLoaded(true);
    })();
    return () => {
      alive = false;
    };
  }, [key, visible]);

  const bump = (id: string, max: number) => {
    setCountsByKey((current) => {
      const forPeriod = current[period] ?? {};
      const nextPeriod = { ...forPeriod, [id]: Math.min(max, (forPeriod[id] ?? 0) + 1) };
      const next = { ...current, [period]: nextPeriod };
      void AsyncStorage.setItem(key, JSON.stringify(nextPeriod)).catch(() => undefined);
      return next;
    });
  };

  const toggleFavourite = (id: string) => {
    setFavourites((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [id, ...current];
      void AsyncStorage.setItem(ADHKAR_FAVOURITES_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  };

  const reset = () => {
    setCountsByKey((current) => ({ ...current, [period]: {} }));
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
              <Text style={styles.subtitle}>
                {t(
                  `${ADHKAR_PERIODS.find((entry) => entry.key === period)?.ar ?? ""} · ورد النهاردة ${wird.done} من ${wird.total}`,
                  `${ADHKAR_PERIODS.find((entry) => entry.key === period)?.en ?? ""} · today's wird ${wird.done} of ${wird.total}`,
                )}
              </Text>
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

          <View style={{ flexDirection: "row-reverse", gap: 8, alignItems: "center" }}>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t("دوّر على ذكر", "Search adhkar")}
              placeholderTextColor={palette.muted}
              style={styles.search}
            />
            <Pressable
              onPress={() => setFavouritesOnly((current) => !current)}
              accessibilityRole="switch"
              accessibilityState={{ checked: favouritesOnly }}
              style={[styles.favToggle, favouritesOnly && styles.favToggleOn]}
            >
              <MaterialIcons name={favouritesOnly ? "star" : "star-border"} size={17} color={favouritesOnly ? palette.gold : palette.muted} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 430 }} contentContainerStyle={{ gap: 10, paddingBottom: 6 }} showsVerticalScrollIndicator={false}>
            {!loaded ? <Text style={styles.muted}>{t("بيتحمّل…", "Loading…")}</Text> : null}
            {loaded && items.length === 0 ? (
              <Text style={styles.muted}>
                {favouritesOnly ? t("مفيش أذكار في المفضلة لسه — دوس النجمة على أي ذكر.", "No favourites yet — tap the star on any dhikr.") : t("مفيش نتيجة للبحث.", "Nothing matches that search.")}
              </Text>
            ) : null}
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
                    <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
                      {done ? <MaterialIcons name="check-circle" size={17} color={palette.accent} /> : null}
                      <Pressable onPress={() => toggleFavourite(item.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("مفضلة", "Favourite")}>
                        <MaterialIcons name={favourites.includes(item.id) ? "star" : "star-border"} size={17} color={favourites.includes(item.id) ? palette.gold : palette.muted} />
                      </Pressable>
                    </View>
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
  subtitle: { color: palette.muted, fontSize: 10, textAlign: "right", marginTop: 2 },
  close: { padding: 6 },
  tabs: { flexDirection: "row-reverse", gap: 8 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: palette.border, alignItems: "center" },
  tabOn: { backgroundColor: "rgba(45,212,191,0.14)", borderColor: palette.accent },
  tabText: { color: palette.muted, fontSize: 12, fontWeight: "800" },
  tabTextOn: { color: palette.accent },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: palette.panel, overflow: "hidden" },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: palette.accent },
  item: { backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.border, borderRadius: 16, padding: 16, gap: 8 },
  itemDone: { borderColor: palette.accent },
  itemHead: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  counter: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.06)" },
  counterDone: { backgroundColor: "rgba(45,212,191,0.18)" },
  counterText: { color: palette.muted, fontSize: 10, fontWeight: "900" },
  counterTextDone: { color: palette.accent },
  text: { color: palette.ink, fontSize: 14, lineHeight: 26, textAlign: "right" },
  virtue: { color: palette.gold, fontSize: 10, lineHeight: 18, textAlign: "right" },
  muted: { color: palette.muted, fontSize: 12, textAlign: "right" },
  search: { flex: 1, color: palette.ink, fontSize: 12, textAlign: "right", borderWidth: 1, borderColor: palette.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: palette.panel },
  favToggle: { width: 38, height: 36, borderRadius: 12, borderWidth: 1, borderColor: palette.border, alignItems: "center", justifyContent: "center" },
  favToggleOn: { borderColor: palette.gold, backgroundColor: "rgba(242,193,78,0.12)" },
  reset: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 8 },
  resetText: { color: palette.muted, fontSize: 12, fontWeight: "800" },
});

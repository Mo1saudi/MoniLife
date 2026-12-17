import AsyncStorage from "@react-native-async-storage/async-storage";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { OmniText as Text } from "@/components/omni-text";
import { ayahsOnPage } from "@/lib/mushaf-page-map";
import { muyassarFor } from "@/lib/tafsir-data";
import { surahMeta } from "@/lib/quran-data";

import {
  AVERAGE_PAGE_BYTES,
  MUSHAF_PAGE_COUNT,
  cachedPageCount,
  cachedPageUri,
  downloadAllPages,
  ensurePage,
  prefetchAround,
} from "@/lib/mushaf-pages";

const PAGE_KEY = "omni-life:mushaf:page";
const PAPER = "#FBF6EC";

const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
function surahName(id: number) {
  return surahMeta(id)?.name ?? String(id);
}

function arabicNumber(value: number | string) {
  return String(value).replace(/\d/g, (digit) => ARABIC_DIGITS[Number(digit)]);
}

type Props = {
  isArabic?: boolean;
  theme: "light" | "dark";
};

/**
 * المصحف زي المصحف الحقيقي: صفحة كاملة بتتقليب صفحة صفحة، مش سكرول.
 *
 * الصور بتتحمّل عند أول فتح للصفحة، وبتتخزن على الجهاز، فالمرة الجاية بتفتح أوفلاين.
 * فيه زرار لتحميل المصحف كله مرة واحدة لو عايزه على الطيارة.
 */
export function MushafPagesView({ isArabic = true, theme }: Props) {
  const { width, height } = useWindowDimensions();
  const t = useCallback((ar: string, en: string) => (isArabic ? ar : en), [isArabic]);

  const [page, setPage] = useState(1);
  const [uris, setUris] = useState<Record<number, string>>({});
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  const [cached, setCached] = useState(0);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [tafsirOpen, setTafsirOpen] = useState(false);
  const [jumpValue, setJumpValue] = useState("");
  const [bulk, setBulk] = useState<{ running: boolean; done: number } | null>(null);
  const stopBulk = useRef(false);
  const listRef = useRef<FlatList<number> | null>(null);

  const dark = theme === "dark";
  const ink = dark ? "#F2F0E9" : "#14202B";
  const muted = dark ? "#8FA2B4" : "#6E7A85";
  const accent = dark ? "#25E0C4" : "#1F7A6B";
  const panel = dark ? "#0A1524" : "#FFFDF7";
  const border = dark ? "rgba(37,224,196,0.18)" : "rgba(20,32,43,0.10)";

  const pages = useMemo(() => Array.from({ length: MUSHAF_PAGE_COUNT }, (_, index) => index + 1), []);

  const load = useCallback(
    async (target: number, force = false) => {
      if (!force && uris[target]) return;
      const local = await cachedPageUri(target);
      if (local) {
        setUris((current) => ({ ...current, [target]: local }));
        return;
      }
      setFailed((current) => ({ ...current, [target]: false }));
      try {
        const uri = await ensurePage(target);
        setUris((current) => ({ ...current, [target]: uri }));
        void cachedPageCount().then(setCached);
        void prefetchAround(target);
      } catch {
        setFailed((current) => ({ ...current, [target]: true }));
      }
    },
    [uris],
  );

  // آخر صفحة وقف عندها، والصفحات المتخزنة.
  useEffect(() => {
    void AsyncStorage.getItem(PAGE_KEY).then((raw) => {
      const saved = Number(raw);
      if (Number.isFinite(saved) && saved >= 1 && saved <= MUSHAF_PAGE_COUNT) setPage(saved);
    });
    void cachedPageCount().then(setCached);
  }, []);

  useEffect(() => {
    void load(page);
    void AsyncStorage.setItem(PAGE_KEY, String(page));
  }, [page, load]);

  const onViewable = useRef(({ viewableItems }: { viewableItems: Array<{ item: number }> }) => {
    const first = viewableItems[0]?.item;
    if (typeof first === "number" && first !== page) setPage(first);
  }).current;
  const viewConfig = useRef({ viewabilityConfig: { itemVisiblePercentThreshold: 60 } }).current;

  const goTo = useCallback(
    (target: number) => {
      const safe = Math.min(MUSHAF_PAGE_COUNT, Math.max(1, target));
      setPage(safe);
      listRef.current?.scrollToIndex({ index: safe - 1, animated: false });
    },
    [],
  );

  const startBulk = useCallback(async () => {
    stopBulk.current = false;
    setBulk({ running: true, done: 0 });
    const total = await downloadAllPages(
      (done) => setBulk({ running: true, done }),
      () => stopBulk.current,
    );
    setBulk(null);
    setCached(total);
    await load(page, true);
  }, [load, page]);

  const renderPage = useCallback(
    ({ item }: { item: number }) => {
      const uri = uris[item];
      return (
        <View style={{ width, flex: 1, alignItems: "center", justifyContent: "center" }}>
          {uri ? (
            // الصفحة بتترسم على لون الورق في الوضعين: الصور خلفيتها شفافة وخطها غامق، فلو حطيناها
            // على خلفية الدارك مود الغامقة الآيات بتختفي. الوضع الليلي بيغمّق الورقة شوية بس.
            <View style={{ backgroundColor: PAPER, borderRadius: 4, paddingHorizontal: 2, paddingVertical: 2 }}>
              <Image
                source={{ uri }}
                style={{ width: width - 8, height: height - 200, opacity: dark ? 0.86 : 1 }}
                contentFit="contain"
                transition={120}
              />
            </View>
          ) : failed[item] ? (
            <Pressable onPress={() => void load(item, true)} style={{ alignItems: "center", gap: 10 }}>
              <MaterialIcons name="cloud-off" size={26} color={muted} />
              <Text style={{ color: muted, fontSize: 13 }}>{t("الصفحة محتاجة نت عشان تتحمّل", "This page needs a connection")}</Text>
              <View style={{ borderWidth: 1, borderColor: accent, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 7 }}>
                <Text style={{ color: accent, fontSize: 12, fontWeight: "800" }}>{t("إعادة المحاولة", "Try again")}</Text>
              </View>
            </Pressable>
          ) : (
            <View style={{ alignItems: "center", gap: 10 }}>
              <ActivityIndicator color={accent} />
              <Text style={{ color: muted, fontSize: 12 }}>{t("بيحمّل الصفحة…", "Loading page…")}</Text>
            </View>
          )}
        </View>
      );
    },
    [accent, failed, height, load, muted, t, uris, width],
  );

  return (
    <View style={{ flex: 1, backgroundColor: dark ? "#050B18" : "#E7DECB" }}>
      <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: border }}>
        <Pressable onPress={() => setJumpOpen(true)} style={{ flexDirection: "row-reverse", alignItems: "center", gap: 6, borderWidth: 1, borderColor: border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
          <MaterialIcons name="search" size={14} color={accent} />
          <Text style={{ color: ink, fontSize: 12, fontWeight: "700" }}>
            {t(`صفحة ${arabicNumber(page)} من ${arabicNumber(MUSHAF_PAGE_COUNT)}`, `Page ${page} of ${MUSHAF_PAGE_COUNT}`)}
          </Text>
        </Pressable>
        <Pressable onPress={() => setTafsirOpen(true)} style={{ flexDirection: "row-reverse", alignItems: "center", gap: 6, borderWidth: 1, borderColor: border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
          <MaterialIcons name="article" size={14} color={accent} />
          <Text style={{ color: ink, fontSize: 12, fontWeight: "700" }}>{t("تفسير", "Tafsir")}</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => void startBulk()} style={{ flexDirection: "row-reverse", alignItems: "center", gap: 6, borderWidth: 1, borderColor: border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
          <MaterialIcons name="download" size={14} color={accent} />
          <Text style={{ color: muted, fontSize: 11, fontWeight: "700" }}>
            {bulk
              ? t(`${arabicNumber(bulk.done)} / ${arabicNumber(MUSHAF_PAGE_COUNT)}`, `${bulk.done} / ${MUSHAF_PAGE_COUNT}`)
              : t(`متخزن ${arabicNumber(cached)}`, `${cached} saved`)}
          </Text>
        </Pressable>
      </View>

      {bulk ? (
        <View style={{ paddingHorizontal: 14, paddingVertical: 8, gap: 6, backgroundColor: panel }}>
          <View style={{ height: 6, borderRadius: 999, backgroundColor: border, overflow: "hidden" }}>
            <View style={{ height: 6, width: `${(bulk.done / MUSHAF_PAGE_COUNT) * 100}%`, backgroundColor: accent }} />
          </View>
          <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ color: muted, fontSize: 11 }}>
              {t(
                `بينزّل المصحف كله (~${Math.round((AVERAGE_PAGE_BYTES * MUSHAF_PAGE_COUNT) / (1024 * 1024))} م.ب)`,
                `Downloading the whole mushaf (~${Math.round((AVERAGE_PAGE_BYTES * MUSHAF_PAGE_COUNT) / (1024 * 1024))} MB)`,
              )}
            </Text>
            <Pressable onPress={() => { stopBulk.current = true; }}>
              <Text style={{ color: accent, fontSize: 11, fontWeight: "800" }}>{t("إيقاف", "Stop")}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <FlatList
        ref={listRef}
        data={pages}
        horizontal
        inverted
        pagingEnabled
        keyExtractor={(item) => String(item)}
        renderItem={renderPage}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={viewConfig.viewabilityConfig}
        initialScrollIndex={0}
        windowSize={3}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        removeClippedSubviews
        style={{ backgroundColor: dark ? "#050B18" : "#E7DECB" }}
      />

      <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 8 }}>
        <Pressable onPress={() => goTo(page - 1)} disabled={page <= 1} style={{ opacity: page <= 1 ? 0.35 : 1, flexDirection: "row-reverse", alignItems: "center", gap: 4 }}>
          <MaterialIcons name="chevron-right" size={20} color={accent} />
          <Text style={{ color: accent, fontSize: 12, fontWeight: "700" }}>{t("السابقة", "Previous")}</Text>
        </Pressable>
        <Text style={{ color: muted, fontSize: 11 }}>{t("اسحب زي المصحف", "Swipe like the mushaf")}</Text>
        <Pressable onPress={() => goTo(page + 1)} disabled={page >= MUSHAF_PAGE_COUNT} style={{ opacity: page >= MUSHAF_PAGE_COUNT ? 0.35 : 1, flexDirection: "row-reverse", alignItems: "center", gap: 4 }}>
          <Text style={{ color: accent, fontSize: 12, fontWeight: "700" }}>{t("التالية", "Next")}</Text>
          <MaterialIcons name="chevron-left" size={20} color={accent} />
        </Pressable>
      </View>

      <Modal visible={tafsirOpen} transparent animationType="fade" onRequestClose={() => setTafsirOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setTafsirOpen(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: panel, borderColor: border, maxHeight: "80%" }]} onPress={() => undefined}>
            <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ color: accent, fontSize: 14, fontWeight: "800" }}>
                {t(`تفسير صفحة ${arabicNumber(page)}`, `Tafsir of page ${page}`)}
              </Text>
              <Pressable onPress={() => setTafsirOpen(false)} hitSlop={10}>
                <MaterialIcons name="close" size={18} color={muted} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {ayahsOnPage(page).map((ref) => (
                <View key={`${ref.surah}:${ref.ayah}`} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: border, gap: 6 }}>
                  <Text style={{ color: muted, fontSize: 11 }}>
                    {t(`سورة ${surahName(ref.surah)} · آية ${arabicNumber(ref.ayah)}`, `Surah ${surahName(ref.surah)} · ayah ${ref.ayah}`)}
                  </Text>
                  <Text style={{ color: ink, fontSize: 13.5, lineHeight: 24, textAlign: "right" }}>
                    {muyassarFor(ref.surah, ref.ayah) || t("مفيش تفسير محفوظ للآية دي.", "No tafsir stored for this ayah.")}
                  </Text>
                </View>
              ))}
            </ScrollView>
            <Text style={{ color: muted, fontSize: 10.5, textAlign: "right" }}>
              {t("المصدر: تفسير الميسر — مجمع الملك فهد لطباعة المصحف الشريف", "Source: Muyassar tafsir, King Fahd Quran Printing Complex")}
            </Text>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={jumpOpen} transparent animationType="fade" onRequestClose={() => setJumpOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setJumpOpen(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: panel, borderColor: border }]} onPress={() => undefined}>
            <Text style={{ color: ink, fontSize: 15, fontWeight: "800", textAlign: "right" }}>{t("اذهب إلى صفحة", "Go to page")}</Text>
            <TextInput
              value={jumpValue}
              onChangeText={setJumpValue}
              keyboardType="number-pad"
              placeholder={`1 - ${MUSHAF_PAGE_COUNT}`}
              placeholderTextColor={muted}
              style={{ borderWidth: 1, borderColor: border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, color: ink, textAlign: "right" }}
            />
            <Pressable
              onPress={() => {
                const target = Number(jumpValue);
                if (Number.isFinite(target)) goTo(target);
                setJumpValue("");
                setJumpOpen(false);
              }}
              style={{ backgroundColor: accent, borderRadius: 12, paddingVertical: 11, alignItems: "center" }}
            >
              <Text style={{ color: "#08182B", fontWeight: "800" }}>{t("افتح", "Open")}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(2,8,16,0.6)", alignItems: "center", justifyContent: "center", padding: 24 },
  sheet: { width: "100%", maxWidth: 380, borderRadius: 20, borderWidth: 1, padding: 18, gap: 12 },
});

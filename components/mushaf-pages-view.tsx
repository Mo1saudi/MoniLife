import AsyncStorage from "@react-native-async-storage/async-storage";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { OmniText as Text } from "@/components/omni-text";
import {
  MUSHAF_PALETTE,
  MushafTextPage,
  RECITERS,
  ayahLinesForPage,
  arabicNumber,
  pageForSurah,
  reciterName,
  shortSurahName,
  useAyahReciter,
  type AyahLine,
  type MushafTheme,
  type ReciterId,
} from "@/components/mushaf-text-page";
import { muyassarFor } from "@/lib/tafsir-data";
import { QURAN_INDEX, surahMeta } from "@/lib/quran-data";
import { searchQuran } from "@/lib/quran-search";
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
const SAVED_PAGES_KEY = "omni-life:mushaf:saved-pages";
const SAVED_AYAHS_KEY = "omni-life:mushaf:saved-ayahs";
const LAST_KEY = "omni-life:mushaf:last";
const STOP_KEY = "omni-life:mushaf:stop";
const FONT_KEY = "omni-life:mushaf:font-scale";
const FONT_STEPS = [0.85, 1, 1.15, 1.3];
const RECITER_KEY = "omni-life:mushaf:reciter";
const LEGACY_STATE_KEY = "omni-life:mushaf:state";
const PAPER = "#FBF6EC";

type SavedPage = { page: number; at: number };
type SavedAyah = { surah: number; ayah: number; at: number; text?: string };

/** البحث في أسماء السور بيتجاهل التشكيل، عشان «البقرة» تلاقي «سُورَةُ البَقَرَةِ». */
function stripMarks(text: string) {
  return text.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "");
}

function relativeDay(at: number, isArabic: boolean) {
  const then = new Date(at);
  const now = new Date();
  const sameDay = then.toDateString() === now.toDateString();
  const yesterday = new Date(now.getTime() - 86_400_000).toDateString() === then.toDateString();
  const hours = then.getHours();
  const minutes = then.getMinutes();
  const suffix = hours >= 12 ? (isArabic ? "م" : "PM") : (isArabic ? "ص" : "AM");
  const clock = `${arabicNumber(((hours + 11) % 12) + 1)}:${arabicNumber(String(minutes).padStart(2, "0"))} ${suffix}`;
  if (sameDay) return isArabic ? `النهاردة ${clock}` : `today ${clock}`;
  if (yesterday) return isArabic ? `امبارح ${clock}` : `yesterday ${clock}`;
  return `${arabicNumber(then.getDate())}/${arabicNumber(then.getMonth() + 1)} · ${clock}`;
}

type MushafStop = { surah: number; ayah: number; page: number; at: number };

type Props = {
  isArabic?: boolean;
  theme: MushafTheme;
  onToggleTheme?: () => void;
  /** صفحة معيّنة تتفتح أول مرة، من مسار مباشر أو من فهرس. */
  initialPage?: number;
};

/**
 * تاب المصحف: صفحة نص بخط حفص، تقليب صفحة صفحة زي المصحف، مع صورة الصفحة المطبوعة،
 * حفظ الصفحة والآيات، تلاوة آية آية بتظليل، وتفسير الميسر.
 */
export function MushafPagesView({ isArabic = true, theme, onToggleTheme, initialPage }: Props) {
  const { width, height } = useWindowDimensions();
  const t = useCallback((ar: string, en: string) => (isArabic ? ar : en), [isArabic]);
  const palette = MUSHAF_PALETTE[theme];

  const [ready, setReady] = useState(false);
  const [page, setPage] = useState(initialPage ?? 1);
  const [showImage, setShowImage] = useState(false);
  const [uris, setUris] = useState<Record<number, string>>({});
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  const [cached, setCached] = useState(0);
  const [savedPages, setSavedPages] = useState<SavedPage[]>([]);
  const [savedAyahs, setSavedAyahs] = useState<SavedAyah[]>([]);
  const [stop, setStop] = useState<MushafStop | null>(null);
  const [fontScale, setFontScale] = useState(1);
  const [lastOpened, setLastOpened] = useState<{ page: number; at: number } | null>(null);
  const [sheetAyah, setSheetAyah] = useState<AyahLine | null>(null);
  const [tafsirAyah, setTafsirAyah] = useState<AyahLine | null>(null);
  const [savedOpen, setSavedOpen] = useState(false);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [recitersOpen, setRecitersOpen] = useState(false);
  const [reciter, setReciter] = useState<ReciterId>("alafasy");
  const [playing, setPlaying] = useState<{ surah: number; ayah: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const [jumpValue, setJumpValue] = useState("");
  const [surahQuery, setSurahQuery] = useState("");
  const [bulk, setBulk] = useState<{ running: boolean; done: number } | null>(null);
  const stopBulk = useRef(false);
  const listRef = useRef<FlatList<number> | null>(null);
  const reciterEngine = useAyahReciter(reciter, setPlaying);

  const pages = useMemo(() => Array.from({ length: MUSHAF_PAGE_COUNT }, (_, index) => index + 1), []);
  const pageLines = useMemo(() => ayahLinesForPage(page), [page]);
  const pageSurah = pageLines[0];
  const savedPage = savedPages.some((item) => item.page === page);
  const savedAyahKeys = useMemo(() => new Set(savedAyahs.map((item) => `${item.surah}:${item.ayah}`)), [savedAyahs]);

  /* ---------------- تحميل الحالة ---------------- */
  useEffect(() => {
    let alive = true;
    void (async () => {
      const [pageRaw, pagesRaw, ayahsRaw, lastRaw, reciterRaw, legacyRaw, stopRaw, fontRaw] = await Promise.all([
        AsyncStorage.getItem(PAGE_KEY),
        AsyncStorage.getItem(SAVED_PAGES_KEY),
        AsyncStorage.getItem(SAVED_AYAHS_KEY),
        AsyncStorage.getItem(LAST_KEY),
        AsyncStorage.getItem(RECITER_KEY),
        AsyncStorage.getItem(LEGACY_STATE_KEY),
        AsyncStorage.getItem(STOP_KEY),
        AsyncStorage.getItem(FONT_KEY),
      ]);
      if (!alive) return;
      if (!initialPage) {
        const saved = Number(pageRaw);
        if (Number.isFinite(saved) && saved >= 1 && saved <= MUSHAF_PAGE_COUNT) setPage(saved);
      }
      try {
        const parsedPages = pagesRaw ? (JSON.parse(pagesRaw) as SavedPage[]) : [];
        if (Array.isArray(parsedPages)) setSavedPages(parsedPages.filter((item) => typeof item?.page === "number"));
      } catch {
        // حالة قديمة تالفة: نبدأ من غير صفحات محفوظة.
      }
      let ayahs: SavedAyah[] = [];
      try {
        ayahs = ayahsRaw ? (JSON.parse(ayahsRaw) as SavedAyah[]) : [];
        if (!Array.isArray(ayahs)) ayahs = [];
      } catch {
        ayahs = [];
      }
      if (!ayahs.length && legacyRaw) {
        try {
          const legacy = JSON.parse(legacyRaw) as { bookmarks?: Array<{ surah: number; ayah: string; at?: number; text?: string }> };
          ayahs = (legacy.bookmarks ?? []).map((item) => ({
            surah: item.surah,
            ayah: Number(item.ayah),
            at: item.at ?? Date.now(),
            text: item.text,
          }));
          if (ayahs.length) void AsyncStorage.setItem(SAVED_AYAHS_KEY, JSON.stringify(ayahs));
        } catch {
          // مفيش محفوظات قديمة.
        }
      }
      setSavedAyahs(ayahs.filter((item) => Number.isFinite(item.surah) && Number.isFinite(item.ayah)));
      try {
        const parsedLast = lastRaw ? (JSON.parse(lastRaw) as { page: number; at: number }) : null;
        if (parsedLast && Number.isFinite(parsedLast.page)) setLastOpened(parsedLast);
      } catch {
        // مفيش آخر فتح.
      }
      if (reciterRaw && RECITERS.some((item) => item.id === reciterRaw)) setReciter(reciterRaw as ReciterId);
      const parsedFont = Number(fontRaw);
      if (Number.isFinite(parsedFont) && parsedFont >= 0.8 && parsedFont <= 1.5) setFontScale(parsedFont);
      try {
        const parsedStop = stopRaw ? (JSON.parse(stopRaw) as MushafStop) : null;
        if (parsedStop && Number.isFinite(parsedStop.surah) && Number.isFinite(parsedStop.ayah)) setStop(parsedStop);
      } catch {
        // مفيش وقفة محفوظة.
      }
      setReady(true);
      void cachedPageCount().then(setCached);
    })();
    return () => {
      alive = false;
    };
  }, [initialPage]);

  useEffect(() => {
    if (!ready) return;
    void AsyncStorage.setItem(PAGE_KEY, String(page));
    const stamp = { page, at: Date.now() };
    setLastOpened((current) => (current && current.page === page ? current : stamp));
    void AsyncStorage.setItem(LAST_KEY, JSON.stringify(stamp));
    if (showImage) {
      void load(page);
      void prefetchAround(page);
    }
  }, [page, ready, showImage]);

  /* ---------------- صور الصفحات ---------------- */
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

  const goTo = useCallback((target: number) => {
    const safe = Math.min(MUSHAF_PAGE_COUNT, Math.max(1, Math.round(target)));
    setPage(safe);
    listRef.current?.scrollToIndex({ index: safe - 1, animated: false });
  }, []);

  const onViewable = useRef(({ viewableItems }: { viewableItems: Array<{ item: number }> }) => {
    const first = viewableItems[0]?.item;
    if (typeof first === "number") setPage((current) => (first === current ? current : first));
  }).current;
  const viewConfig = useRef({ viewabilityConfig: { itemVisiblePercentThreshold: 60 } }).current;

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

  /* ---------------- الحفظ ---------------- */
  const toggleSavedPage = useCallback(() => {
    setSavedPages((current) => {
      const exists = current.some((item) => item.page === page);
      const next = exists
        ? current.filter((item) => item.page !== page)
        : [{ page, at: Date.now() }, ...current].sort((a, b) => a.page - b.page);
      void AsyncStorage.setItem(SAVED_PAGES_KEY, JSON.stringify(next));
      return next;
    });
  }, [page]);

  const toggleSavedAyah = useCallback((line: AyahLine) => {
    setSavedAyahs((current) => {
      const exists = current.some((item) => item.surah === line.surah && item.ayah === line.ayah);
      const next = exists
        ? current.filter((item) => !(item.surah === line.surah && item.ayah === line.ayah))
        : [{ surah: line.surah, ayah: line.ayah, at: Date.now(), text: line.text }, ...current];
      void AsyncStorage.setItem(SAVED_AYAHS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  /* ---------------- التلاوة ---------------- */
  const playFromAyah = useCallback(
    (line: AyahLine) => {
      const lines = ayahLinesForPage(page);
      const start = Math.max(0, lines.findIndex((item) => item.surah === line.surah && item.ayah === line.ayah));
      setPaused(false);
      reciterEngine.playFrom(lines, start);
    },
    [page, reciterEngine],
  );

  const stopPlayback = useCallback(() => {
    setPaused(false);
    reciterEngine.stop();
  }, [reciterEngine]);

  /* ---------------- علامة الوقوف ---------------- */
  const markStop = useCallback((line: AyahLine, atPage: number) => {
    const next: MushafStop = { surah: line.surah, ayah: line.ayah, page: atPage, at: Date.now() };
    setStop((current) => (current && current.surah === next.surah && current.ayah === next.ayah ? null : next));
    void AsyncStorage.setItem(STOP_KEY, JSON.stringify(next));
  }, []);

  /* ---------------- الرسم ---------------- */
  const renderPage = useCallback(
    ({ item }: { item: number }) => {
      if (!showImage) {
        return (
          <View style={{ width, flex: 1 }}>
            <MushafTextPage
              page={item}
              theme={theme}
              isArabic={isArabic}
              playing={playing}
              stopAt={stop ? { surah: stop.surah, ayah: stop.ayah } : null}
              fontScale={fontScale}
              savedPage={savedPages.some((saved) => saved.page === item)}
              onAyahPress={setSheetAyah}
            />
          </View>
        );
      }
      const uri = uris[item];
      return (
        <View style={{ width, flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: palette.canvas }}>
          {uri ? (
            <View style={{ backgroundColor: PAPER, borderRadius: 4, paddingHorizontal: 2, paddingVertical: 2 }}>
              <Image
                source={{ uri }}
                style={{ width: width - 8, height: height - 230, opacity: theme === "dark" ? 0.9 : 1 }}
                contentFit="contain"
                transition={120}
              />
            </View>
          ) : failed[item] ? (
            <Pressable onPress={() => void load(item, true)} style={{ alignItems: "center", gap: 10 }}>
              <MaterialIcons name="cloud-off" size={26} color={palette.muted} />
              <Text style={{ color: palette.muted, fontSize: 14 }}>{t("الصفحة محتاجة نت عشان تتحمّل", "This page needs a connection")}</Text>
              <View style={{ borderWidth: 1, borderColor: palette.accent, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 7 }}>
                <Text style={{ color: palette.accent, fontSize: 12, fontWeight: "800" }}>{t("إعادة المحاولة", "Try again")}</Text>
              </View>
            </Pressable>
          ) : (
            <View style={{ alignItems: "center", gap: 10 }}>
              <ActivityIndicator color={palette.accent} />
              <Text style={{ color: palette.muted, fontSize: 12 }}>{t("بيحمّل الصفحة…", "Loading page…")}</Text>
            </View>
          )}
        </View>
      );
    },
    [failed, height, isArabic, load, palette, playing, savedAyahKeys, savedPages, showImage, t, theme, uris, width],
  );

  const sheetSaved = sheetAyah ? savedAyahKeys.has(`${sheetAyah.surah}:${sheetAyah.ayah}`) : false;
  const sheetIsStop = sheetAyah && stop ? sheetAyah.surah === stop.surah && sheetAyah.ayah === stop.ayah : false;
  const filteredSurahs = useMemo(() => {
    const term = stripMarks(surahQuery.trim());
    if (!term) return QURAN_INDEX;
    return QURAN_INDEX.filter(
      (item) => stripMarks(item.name).includes(term) || String(item.id) === term || arabicNumber(item.id) === term,
    );
  }, [surahQuery]);

  // بحث في نص المصحف كله (مش أسماء السور بس). محلي بالكامل.
  const [textQuery, setTextQuery] = useState("");
  const textResults = useMemo(() => (textQuery.trim().length >= 2 ? searchQuran(textQuery, 25) : null), [textQuery]);

  const resumeTarget = lastOpened && lastOpened.page !== page ? lastOpened : null;

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: palette.canvas }}>
        <ActivityIndicator color={palette.accent} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: palette.canvas }}>
      {/* شريط الأوضاع: المصحف / احفظ الصفحة / صورة الصفحة */}
      <View style={styles.pillRow}>
        <Pressable
          onPress={() => setShowImage(false)}
          style={[styles.pill, { borderColor: showImage ? palette.border : palette.accent, backgroundColor: showImage ? "transparent" : "rgba(45,212,191,0.12)" }]}
        >
          <Text style={[styles.pillText, { color: showImage ? palette.muted : palette.accent }]}>{t("المصحف", "Mushaf")}</Text>
        </Pressable>
        <Pressable
          onPress={toggleSavedPage}
          style={[styles.pill, { borderColor: savedPage ? palette.gold : palette.border, backgroundColor: savedPage ? "rgba(242,193,78,0.14)" : "transparent" }]}
        >
          <MaterialIcons name={savedPage ? "bookmark" : "bookmark-border"} size={14} color={savedPage ? palette.gold : palette.muted} />
          <Text style={[styles.pillText, { color: savedPage ? palette.gold : palette.muted }]}>{t("احفظ الصفحة", "Save page")}</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            const index = FONT_STEPS.findIndex((step) => Math.abs(step - fontScale) < 0.001);
            const next = FONT_STEPS[Math.min(FONT_STEPS.length - 1, Math.max(0, index + 1))];
            setFontScale(next);
            void AsyncStorage.setItem(FONT_KEY, String(next));
          }}
          accessibilityRole="button"
          accessibilityLabel={t("تكبير الخط", "Bigger text")}
          style={[styles.pill, { borderColor: palette.border }]}
        >
          <MaterialIcons name="format-size" size={14} color={palette.muted} />
          <Text style={[styles.pillText, { color: palette.muted }]}>{t(`الخط ${Math.round(fontScale * 100)}%`, `Text ${Math.round(fontScale * 100)}%`)}</Text>
        </Pressable>
        <Pressable
          onPress={() => setShowImage(true)}
          style={[styles.pill, { borderColor: showImage ? palette.accent : palette.border, backgroundColor: showImage ? "rgba(45,212,191,0.12)" : "transparent" }]}
        >
          <MaterialIcons name="image" size={14} color={showImage ? palette.accent : palette.muted} />
          <Text style={[styles.pillText, { color: showImage ? palette.accent : palette.muted }]}>{t("صورة الصفحة", "Page image")}</Text>
        </Pressable>
      </View>

      {/* المحفوظات · رقم الصفحة · الوضع */}
      <View style={styles.metaRow}>
        <Pressable
          onPress={() => setSavedOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t("المحفوظات", "Saved")}
          style={[styles.iconButton, { borderColor: palette.border }]}
          hitSlop={6}
        >
          <MaterialIcons name="bookmarks" size={15} color={palette.accent} />
        </Pressable>
        <Pressable onPress={() => setJumpOpen(true)} style={[styles.pagePill, { backgroundColor: palette.panel }]}>
          <Text style={[styles.pagePillText, { color: palette.panelInk }]}>
            {t(`صفحة ${arabicNumber(page)} من ${arabicNumber(MUSHAF_PAGE_COUNT)}`, `Page ${page} of ${MUSHAF_PAGE_COUNT}`)}
          </Text>
        </Pressable>
        {onToggleTheme ? (
          <Pressable
            onPress={onToggleTheme}
            accessibilityRole="button"
            accessibilityLabel={t("المظهر", "Theme")}
            style={[styles.iconButton, { borderColor: palette.border }]}
            hitSlop={6}
          >
            <MaterialIcons name={theme === "dark" ? "light-mode" : "dark-mode"} size={15} color={palette.accent} />
          </Pressable>
        ) : null}
      </View>

      {/* كمّل من حيث وقفت */}
      {stop ? (
        <Pressable
          onPress={() => goTo(stop.page)}
          style={[styles.stopChip, { backgroundColor: "rgba(242,193,78,0.12)", borderColor: palette.gold }]}
        >
          <MaterialIcons name="place" size={14} color={palette.gold} />
          <Text style={{ color: palette.gold, fontSize: 12, fontWeight: "800", flex: 1, textAlign: "right" }} numberOfLines={1}>
            {t(
              `وقفت عند ${shortSurahName(surahMeta(stop.surah)?.name ?? String(stop.surah))} · آية ${arabicNumber(stop.ayah)}`,
              `Stopped at ${surahMeta(stop.surah)?.name ?? stop.surah} · ayah ${stop.ayah}`,
            )}
          </Text>
          <Text style={{ color: palette.gold, fontSize: 12, fontWeight: "800" }}>{t("كمّل", "Resume")}</Text>
        </Pressable>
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
        initialScrollIndex={Math.min(MUSHAF_PAGE_COUNT, Math.max(1, page)) - 1}
        windowSize={3}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        removeClippedSubviews
      />

      {playing ? (
        <View style={[styles.playerBar, { backgroundColor: palette.panel, borderColor: palette.border }]}>
          <Pressable onPress={() => setRecitersOpen(true)} style={{ flexDirection: "row-reverse", alignItems: "center", gap: 5 }}>
            <MaterialIcons name="record-voice-over" size={14} color={palette.accent} />
            <Text style={{ color: palette.accent, fontSize: 12, fontWeight: "800" }}>
              {`${t("بتتلا", "Playing")}: ${shortSurahName(pageSurah?.surahName ?? "")} · ${reciterName(reciter)}`}
            </Text>
          </Pressable>
          <View style={{ flex: 1 }} />
          <Pressable
            onPress={() => {
              if (paused) {
                reciterEngine.resume();
                setPaused(false);
              } else {
                reciterEngine.pause();
                setPaused(true);
              }
            }}
            accessibilityRole="button"
            accessibilityLabel={paused ? t("تشغيل", "Play") : t("إيقاف", "Pause")}
            style={[styles.playButton, { backgroundColor: palette.accent }]}
          >
            <MaterialIcons name={paused ? "play-arrow" : "pause"} size={20} color={palette.onAccent} />
          </Pressable>
          <Pressable onPress={stopPlayback} hitSlop={8} style={{ paddingHorizontal: 4 }}>
            <MaterialIcons name="close" size={16} color={palette.muted} />
          </Pressable>
        </View>
      ) : (
        <View style={styles.navRow}>
          <Pressable onPress={() => goTo(page - 1)} disabled={page <= 1} style={{ opacity: page <= 1 ? 0.35 : 1, flexDirection: "row-reverse", alignItems: "center", gap: 4 }}>
            <MaterialIcons name="chevron-right" size={20} color={palette.accent} />
            <Text style={{ color: palette.accent, fontSize: 12, fontWeight: "700" }}>{t("السابقة", "Previous")}</Text>
          </Pressable>
          <Text style={{ color: palette.muted, fontSize: 12 }}>{t("اسحب زي المصحف", "Swipe like the mushaf")}</Text>
          <Pressable onPress={() => goTo(page + 1)} disabled={page >= MUSHAF_PAGE_COUNT} style={{ opacity: page >= MUSHAF_PAGE_COUNT ? 0.35 : 1, flexDirection: "row-reverse", alignItems: "center", gap: 4 }}>
            <Text style={{ color: palette.accent, fontSize: 12, fontWeight: "700" }}>{t("التالية", "Next")}</Text>
            <MaterialIcons name="chevron-left" size={20} color={palette.accent} />
          </Pressable>
        </View>
      )}

      {/* شيت الآية */}
      <Modal visible={Boolean(sheetAyah)} transparent animationType="fade" onRequestClose={() => setSheetAyah(null)}>
        <Pressable style={styles.backdrop} onPress={() => setSheetAyah(null)}>
          <Pressable style={[styles.sheet, { backgroundColor: palette.panel, borderColor: palette.border }]} onPress={() => undefined}>
            <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ color: palette.gold, fontSize: 14, fontWeight: "800" }}>
                {sheetAyah ? `${shortSurahName(sheetAyah.surahName)} · ${t("آية", "ayah")} ${arabicNumber(sheetAyah.ayah)}` : ""}
              </Text>
              <Pressable onPress={() => setSheetAyah(null)} hitSlop={10}>
                <MaterialIcons name="close" size={18} color={palette.muted} />
              </Pressable>
            </View>
            <Text style={{ color: palette.panelInk, fontFamily: "KFGQPC_Hafs", fontSize: 20, lineHeight: 36, textAlign: "right" }}>
              {sheetAyah?.text ?? ""}
            </Text>
            <View style={{ flexDirection: "row-reverse", gap: 10 }}>
              <Pressable
                onPress={() => {
                  if (sheetAyah) toggleSavedAyah(sheetAyah);
                  setSheetAyah(null);
                }}
                style={[styles.sheetAction, { borderColor: palette.border, backgroundColor: sheetSaved ? "rgba(242,193,78,0.14)" : "transparent" }]}
              >
                <MaterialIcons name={sheetSaved ? "bookmark" : "bookmark-add"} size={18} color={palette.gold} />
                <Text style={[styles.sheetActionText, { color: palette.panelInk }]}>{sheetSaved ? t("شيل العلامة", "Unsave") : t("علّم الآية", "Save ayah")}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (sheetAyah) markStop(sheetAyah, page);
                  setSheetAyah(null);
                }}
                style={[styles.sheetAction, { borderColor: palette.border, backgroundColor: sheetIsStop ? "rgba(242,193,78,0.14)" : "transparent" }]}
              >
                <MaterialIcons name="place" size={18} color={palette.gold} />
                <Text style={[styles.sheetActionText, { color: palette.panelInk }]}>{sheetIsStop ? t("شيل الوقفة", "Clear stop") : t("وقفت هنا", "I stopped here")}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (sheetAyah) setTafsirAyah(sheetAyah);
                  setSheetAyah(null);
                }}
                style={[styles.sheetAction, { borderColor: palette.border }]}
              >
                <MaterialIcons name="article" size={18} color={palette.gold} />
                <Text style={[styles.sheetActionText, { color: palette.panelInk }]}>{t("تفسير الآية", "Tafsir")}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (sheetAyah) playFromAyah(sheetAyah);
                  setSheetAyah(null);
                }}
                style={[styles.sheetAction, { borderColor: palette.border }]}
              >
                <MaterialIcons name="play-circle-outline" size={18} color={palette.gold} />
                <Text style={[styles.sheetActionText, { color: palette.panelInk }]}>{t("اسمع الآية", "Listen")}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* تفسير الآية */}
      <Modal visible={Boolean(tafsirAyah)} transparent animationType="fade" onRequestClose={() => setTafsirAyah(null)}>
        <Pressable style={styles.backdrop} onPress={() => setTafsirAyah(null)}>
          <Pressable style={[styles.sheet, { backgroundColor: palette.panel, borderColor: palette.border, maxHeight: "78%" }]} onPress={() => undefined}>
            <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ color: palette.gold, fontSize: 14, fontWeight: "800" }}>
                {tafsirAyah ? `${t("تفسير الميسر — الآية", "Muyassar — ayah")} ${arabicNumber(tafsirAyah.ayah)}` : ""}
              </Text>
              <Pressable onPress={() => setTafsirAyah(null)} hitSlop={10}>
                <MaterialIcons name="close" size={18} color={palette.muted} />
              </Pressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={{ color: palette.panelInk, fontFamily: "KFGQPC_Hafs", fontSize: 16, lineHeight: 34, textAlign: "right", marginBottom: 10 }}>
                {tafsirAyah?.text ?? ""}
              </Text>
              <Text style={{ color: palette.panelInk, fontSize: 14, lineHeight: 24, textAlign: "right" }}>
                {tafsirAyah
                  ? muyassarFor(tafsirAyah.surah, tafsirAyah.ayah) || t("مفيش تفسير محفوظ للآية دي.", "No tafsir stored for this ayah.")
                  : ""}
              </Text>
            </ScrollView>
            <Text style={{ color: palette.muted, fontSize: 10, textAlign: "right" }}>
              {t("المصدر: تفسير الميسر — مجمع الملك فهد لطباعة المصحف الشريف", "Source: Muyassar tafsir, King Fahd Quran Printing Complex")}
            </Text>
          </Pressable>
        </Pressable>
      </Modal>

      {/* المحفوظات */}
      <Modal visible={savedOpen} animationType="slide" onRequestClose={() => setSavedOpen(false)}>
        <View style={{ flex: 1, backgroundColor: palette.canvas, paddingTop: 14 }}>
          <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingBottom: 10 }}>
            <Pressable
              onPress={() => setSavedOpen(false)}
              accessibilityRole="button"
              accessibilityLabel={t("رجوع", "Back")}
              style={[styles.iconButton, { borderColor: palette.border }]}
              hitSlop={6}
            >
              <MaterialIcons name="arrow-forward" size={16} color={palette.accent} />
            </Pressable>
            <Text style={{ color: palette.panelInk, fontSize: 16, fontWeight: "800", flex: 1, textAlign: "right" }}>
              {t("المحفوظات", "Saved")}
            </Text>
            <View style={[styles.countPill, { borderColor: palette.border }]}>
              <Text style={{ color: palette.muted, fontSize: 12, fontWeight: "700" }}>
                {t(`${arabicNumber(savedPages.length)} صفحات · ${arabicNumber(savedAyahs.length)} آيات`, `${savedPages.length} pages · ${savedAyahs.length} ayahs`)}
              </Text>
            </View>
          </View>

          <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 28, gap: 8 }} showsVerticalScrollIndicator={false}>
            <Text style={{ color: palette.gold, fontSize: 14, fontWeight: "800", textAlign: "right", marginTop: 4 }}>
              {t("الصفحات المحفوظة", "Saved pages")}
            </Text>
            {savedPages.length ? (
              savedPages.map((item) => {
                const lines = ayahLinesForPage(item.page);
                const names: string[] = [];
                lines.forEach((line) => {
                  if (!names.includes(line.surahName)) names.push(line.surahName);
                });
                const detail =
                  names.length === 1
                    ? t(`الآيات ${arabicNumber(lines[0]?.ayah ?? 1)}–${arabicNumber(lines[lines.length - 1]?.ayah ?? 1)}`, `Ayahs ${lines[0]?.ayah}–${lines[lines.length - 1]?.ayah}`)
                    : t(`${arabicNumber(names.length)} سور · ${arabicNumber(lines.length)} آية`, `${names.length} surahs · ${lines.length} ayahs`);
                return (
                  <View key={item.page} style={[styles.savedCard, { backgroundColor: palette.panel, borderColor: palette.border }]}>
                    <Pressable
                      onPress={() => {
                        setSavedOpen(false);
                        goTo(item.page);
                      }}
                      style={[styles.openButton, { borderColor: palette.accent }]}
                    >
                      <Text style={{ color: palette.accent, fontSize: 12, fontWeight: "800" }}>{t("افتح", "Open")}</Text>
                    </Pressable>
                    <View style={{ flex: 1, alignItems: "flex-end", gap: 4 }}>
                      <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
                        <View style={[styles.pageBadge, { backgroundColor: palette.panel, borderColor: palette.gold }]}>
                          <Text style={{ color: palette.gold, fontSize: 20, fontWeight: "800" }}>{arabicNumber(item.page)}</Text>
                        </View>
                        <Text style={{ color: palette.muted, fontSize: 12, fontWeight: "700" }}>{t("صفحة", "Page")}</Text>
                      </View>
                      <Text style={{ color: palette.panelInk, fontSize: 14, fontWeight: "700", textAlign: "right" }}>
                        {names.map(shortSurahName).join(" · ")}
                      </Text>
                      <Text style={{ color: palette.muted, fontSize: 12, textAlign: "right" }}>{detail}</Text>
                    </View>
                    <MaterialIcons name="bookmark" size={18} color={palette.gold} style={{ marginTop: 2 }} />
                  </View>
                );
              })
            ) : (
              <Text style={{ color: palette.muted, fontSize: 12, textAlign: "right" }}>{t("مفيش صفحات محفوظة لسه.", "No saved pages yet.")}</Text>
            )}

            <Text style={{ color: palette.gold, fontSize: 14, fontWeight: "800", textAlign: "right", marginTop: 10 }}>
              {t("الآيات المحفوظة", "Saved ayahs")}
            </Text>
            {savedAyahs.length ? (
              savedAyahs.map((item) => {
                const line: AyahLine = {
                  surah: item.surah,
                  ayah: item.ayah,
                  text: item.text ?? ayahLinesForPage(pageForSurah(item.surah)).find((entry) => entry.surah === item.surah && entry.ayah === item.ayah)?.text ?? "",
                  surahName: surahMeta(item.surah)?.name ?? String(item.surah),
                };
                return (
                  <View key={`${item.surah}:${item.ayah}`} style={[styles.ayahCard, { backgroundColor: palette.panel, borderColor: palette.border }]}>
                    <Text style={{ color: palette.panelInk, fontSize: 12, fontWeight: "700", textAlign: "right" }}>
                      {`${shortSurahName(line.surahName)} · ${t("آية", "ayah")} ${arabicNumber(item.ayah)}`}
                    </Text>
                    <Text numberOfLines={2} style={{ color: palette.panelInk, fontFamily: "KFGQPC_Hafs", fontSize: 16, lineHeight: 30, textAlign: "right" }}>
                      {line.text}
                    </Text>
                    <View style={{ flexDirection: "row-reverse", gap: 14 }}>
                      <Pressable onPress={() => playFromAyah(line)}>
                        <Text style={{ color: palette.accent, fontSize: 12, fontWeight: "800" }}>{t("اسمع", "Listen")}</Text>
                      </Pressable>
                      <Pressable onPress={() => setTafsirAyah(line)}>
                        <Text style={{ color: palette.accent, fontSize: 12, fontWeight: "800" }}>{t("تفسير", "Tafsir")}</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          setSavedOpen(false);
                          goTo(pageForSurah(item.surah));
                        }}
                      >
                        <Text style={{ color: palette.muted, fontSize: 12, fontWeight: "800" }}>{t("افتح في الصفحة", "Open page")}</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })
            ) : (
              <Text style={{ color: palette.muted, fontSize: 12, textAlign: "right" }}>{t("مفيش آيات محفوظة لسه.", "No saved ayahs yet.")}</Text>
            )}

            <View style={[styles.howTo, { backgroundColor: palette.panel, borderColor: palette.border }]}>
              <Text style={{ color: palette.panelInk, fontSize: 12, fontWeight: "800", textAlign: "right" }}>{t("إزاي تحفظ", "How to save")}</Text>
              <Text style={{ color: palette.muted, fontSize: 12, textAlign: "right", lineHeight: 19 }}>
                {t(
                  "دوس على أي آية واختار «علّم الآية»، و«احفظ الصفحة» من الشريط فوق. كل المحفوظ بيظهر هنا وبيشتغل أوفلاين.",
                  "Tap any ayah and choose Save, or use Save page above. Everything saved shows here and works offline.",
                )}
              </Text>
            </View>

            <View style={[styles.resumeCard, { backgroundColor: palette.panel, borderColor: palette.accent }]}>
              <Text style={{ color: palette.gold, fontSize: 14, fontWeight: "800", textAlign: "right" }}>{t("متابعة القراءة", "Continue reading")}</Text>
              <Text style={{ color: palette.panelInk, fontSize: 12, fontWeight: "700", textAlign: "right" }}>
                {t(`صفحة ${arabicNumber(page)} · ${shortSurahName(pageSurah?.surahName ?? "")}`, `Page ${page} · ${shortSurahName(pageSurah?.surahName ?? "")}`)}
              </Text>
              <View style={{ height: 8, borderRadius: 999, backgroundColor: palette.border, overflow: "hidden", marginTop: 2 }}>
                <View style={{ height: 8, width: `${(page / MUSHAF_PAGE_COUNT) * 100}%`, backgroundColor: palette.accent }} />
              </View>
              <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ color: palette.muted, fontSize: 12 }}>
                  {lastOpened ? t(`آخر فتح: ${relativeDay(lastOpened.at, isArabic)}`, `Last opened ${relativeDay(lastOpened.at, false)}`) : ""}
                </Text>
                <Text style={{ color: palette.muted, fontSize: 12 }}>
                  {t(`${arabicNumber(page)} من ${arabicNumber(MUSHAF_PAGE_COUNT)} صفحة`, `${page} of ${MUSHAF_PAGE_COUNT}`)}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  setSavedOpen(false);
                  if (resumeTarget) goTo(resumeTarget.page);
                }}
                style={{ backgroundColor: palette.accent, borderRadius: 12, paddingVertical: 10, alignItems: "center", marginTop: 4 }}
              >
                <Text style={{ color: palette.onAccent, fontSize: 14, fontWeight: "800" }}>{t("كمّل القراءة", "Continue")}</Text>
              </Pressable>
            </View>

            <Pressable
              onPress={() => void startBulk()}
              style={[styles.howTo, { backgroundColor: palette.panel, borderColor: palette.border, flexDirection: "row-reverse", alignItems: "center", gap: 8 }]}
            >
              <MaterialIcons name="download" size={16} color={palette.accent} />
              <Text style={{ color: palette.panelInk, fontSize: 12, fontWeight: "700", flex: 1, textAlign: "right" }}>
                {bulk
                  ? t(`بينزّل ${arabicNumber(bulk.done)} من ${arabicNumber(MUSHAF_PAGE_COUNT)}`, `Downloading ${bulk.done} of ${MUSHAF_PAGE_COUNT}`)
                  : t(
                      `نزّل صور المصحف أوفلاين (~${arabicNumber(Math.round((AVERAGE_PAGE_BYTES * MUSHAF_PAGE_COUNT) / (1024 * 1024)))} م.ب) — محمّل ${arabicNumber(cached)} من ${arabicNumber(MUSHAF_PAGE_COUNT)} صفحة`,
                      `Download the page images (~${Math.round((AVERAGE_PAGE_BYTES * MUSHAF_PAGE_COUNT) / (1024 * 1024))} MB) — ${cached} of ${MUSHAF_PAGE_COUNT} pages saved`,
                    )}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>

      {/* اذهب إلى صفحة / سورة */}
      <Modal visible={jumpOpen} transparent animationType="fade" onRequestClose={() => setJumpOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setJumpOpen(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: palette.panel, borderColor: palette.border, maxHeight: "80%" }]} onPress={() => undefined}>
            <Text style={{ color: palette.panelInk, fontSize: 16, fontWeight: "800", textAlign: "right" }}>{t("اذهب إلى", "Go to")}</Text>
            <View style={{ flexDirection: "row-reverse", gap: 8 }}>
              <TextInput
                value={jumpValue}
                onChangeText={setJumpValue}
                keyboardType="number-pad"
                placeholder={`1 - ${MUSHAF_PAGE_COUNT}`}
                placeholderTextColor={palette.muted}
                style={{ flex: 1, borderWidth: 1, borderColor: palette.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9, color: palette.panelInk, textAlign: "right" }}
              />
              <Pressable
                onPress={() => {
                  const target = Number(jumpValue);
                  if (Number.isFinite(target)) goTo(target);
                  setJumpValue("");
                  setJumpOpen(false);
                }}
                style={{ backgroundColor: palette.accent, borderRadius: 12, paddingHorizontal: 18, justifyContent: "center" }}
              >
                <Text style={{ color: palette.onAccent, fontWeight: "800", fontSize: 12 }}>{t("افتح", "Open")}</Text>
              </Pressable>
            </View>
            <TextInput
              value={textQuery}
              onChangeText={setTextQuery}
              placeholder={t("دوّر في نص المصحف… (كلمة من آية)", "Search the Quran text… (a word from an ayah)")}
              placeholderTextColor={palette.muted}
              style={{ borderWidth: 1, borderColor: palette.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9, color: palette.panelInk, textAlign: "right" }}
            />
            {textResults ? (
              <ScrollView style={{ maxHeight: 300 }} showsVerticalScrollIndicator={false}>
                {textResults.matches.length === 0 ? (
                  <Text style={{ color: palette.muted, fontSize: 12, textAlign: "right", paddingVertical: 10 }}>{t("مفيش آية فيها الكلمة دي.", "No ayah contains that word.")}</Text>
                ) : null}
                {textResults.matches.map((match) => (
                  <Pressable
                    key={`${match.surahId}-${match.ayahNumber}`}
                    onPress={() => {
                      goTo(pageForSurah(match.surahId));
                      setTextQuery("");
                      setJumpOpen(false);
                    }}
                    style={{ paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.border, gap: 4 }}
                  >
                    <Text style={{ color: palette.accent, fontSize: 10, fontWeight: "800", textAlign: "right" }}>{match.surahName} · {t(`آية ${arabicNumber(match.ayahNumber)}`, `Ayah ${match.ayahNumber}`)}</Text>
                    <Text style={{ color: palette.panelInk, fontSize: 14, lineHeight: 26, textAlign: "right", writingDirection: "rtl" }}>{match.text}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
            <TextInput
              value={surahQuery}
              onChangeText={setSurahQuery}
              placeholder={t("دوّر على سورة…", "Search a surah…")}
              placeholderTextColor={palette.muted}
              style={{ borderWidth: 1, borderColor: palette.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9, color: palette.panelInk, textAlign: "right" }}
            />
            <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
              {filteredSurahs.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    goTo(pageForSurah(item.id));
                    setSurahQuery("");
                    setJumpOpen(false);
                  }}
                  style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.border }}
                >
                  <Text style={{ color: palette.panelInk, fontSize: 14, fontWeight: "700", textAlign: "right" }}>{item.name}</Text>
                  <Text style={{ color: palette.muted, fontSize: 12 }}>{t(`${arabicNumber(item.ayahCount)} آية`, `${item.ayahCount} ayahs`)}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* اختيار القارئ */}
      <Modal visible={recitersOpen} transparent animationType="fade" onRequestClose={() => setRecitersOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setRecitersOpen(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: palette.panel, borderColor: palette.border }]} onPress={() => undefined}>
            <Text style={{ color: palette.panelInk, fontSize: 16, fontWeight: "800", textAlign: "right" }}>{t("اختار القارئ", "Choose reciter")}</Text>
            {RECITERS.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => {
                  setReciter(item.id);
                  void AsyncStorage.setItem(RECITER_KEY, item.id);
                  setRecitersOpen(false);
                  stopPlayback();
                }}
                style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.border }}
              >
                <Text style={{ color: item.id === reciter ? palette.accent : palette.panelInk, fontSize: 14, fontWeight: "700" }}>{item.name}</Text>
                {item.id === reciter ? <MaterialIcons name="check" size={16} color={palette.accent} /> : null}
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  pillRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingTop: 10 },
  pill: { flexDirection: "row-reverse", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  pillText: { fontSize: 12, fontWeight: "800" },
  metaRow: { flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 6 },
  iconButton: { width: 32, height: 32, borderRadius: 11, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  stopChip: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  pagePill: { flex: 1, borderRadius: 14, paddingVertical: 9, alignItems: "center" },
  pagePillText: { fontSize: 14, fontWeight: "700" },
  playerBar: { flexDirection: "row-reverse", alignItems: "center", gap: 10, marginHorizontal: 12, marginBottom: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  playButton: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  navRow: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 8 },
  backdrop: { flex: 1, backgroundColor: "rgba(2,8,16,0.6)", alignItems: "center", justifyContent: "center", padding: 22 },
  sheet: { width: "100%", maxWidth: 400, borderRadius: 20, borderWidth: 1, padding: 16, gap: 12 },
  sheetAction: { flex: 1, alignItems: "center", gap: 6, borderWidth: 1, borderRadius: 14, paddingVertical: 12 },
  sheetActionText: { fontSize: 12, fontWeight: "800" },
  countPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  savedCard: { flexDirection: "row-reverse", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 16, padding: 12 },
  openButton: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 9 },
  pageBadge: { borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 },
  ayahCard: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 6 },
  howTo: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 4 },
  resumeCard: { borderWidth: 1.5, borderRadius: 16, padding: 14, gap: 8 },
});

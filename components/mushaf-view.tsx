import AsyncStorage from "@react-native-async-storage/async-storage";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { MushafPagesView } from "@/components/mushaf-pages-view";
import { QURAN_INDEX, surahAyahs, surahMeta } from "@/lib/quran-data";
import { muyassarFor } from "@/lib/tafsir-data";

const STATE_KEY = "omni-life:mushaf:state";

const THEMES = {
  light: {
    canvas: "#FBF6EC",
    page: "#FFFDF7",
    ink: "#14202B",
    muted: "#6E7A85",
    accent: "#1F7A6B",
    border: "rgba(20,32,43,0.10)",
    marker: "rgba(31,122,107,0.10)",
    markerInk: "#1F7A6B",
    input: "#FFFFFF",
    highlight: "rgba(31,122,107,0.12)",
  },
  dark: {
    canvas: "#050B18",
    page: "#0A1524",
    ink: "#F2F0E9",
    muted: "#8FA2B4",
    accent: "#25E0C4",
    border: "rgba(37,224,196,0.18)",
    marker: "rgba(37,224,196,0.12)",
    markerInk: "#25E0C4",
    input: "#0F1B2C",
    highlight: "rgba(37,224,196,0.14)",
  },
} as const;

/** الشيوخ الستة المعتمدون. الملفات بتتشغّل من everyayah.com وقت الطلب. */
export const RECITERS = [
  { id: "alafasy", name: "مشاري العفاسي", folder: "Alafasy_128kbps" },
  { id: "basit", name: "عبد الباسط", folder: "Abdul_Basit_Murattal_192kbps" },
  { id: "husary", name: "الحصري", folder: "Husary_128kbps" },
  { id: "minshawi", name: "المنشاوي", folder: "Minshawy_Murattal_128kbps" },
  { id: "sudais", name: "السديس", folder: "Abdurrahmaan_As-Sudais_192kbps" },
  { id: "dussary", name: "ياسر الدوسري", folder: "Yasser_Ad-Dussary_128kbps" },
] as const;

export const TAFSIR_EDITIONS = [{ id: "muyassar", name: "تفسير الميسر" }] as const;

type ReciterId = (typeof RECITERS)[number]["id"];
type Tab = "pages" | "read" | "tafsir" | "listen";
type Bookmark = { surah: number; ayah: string; at: number; /** أول كلمات الآية، عشان تتعرف في القايمة */ text?: string };

type Saved = {
  theme?: "light" | "dark";
  surah?: number;
  offset?: number;
  size?: number;
  bookmarks?: Bookmark[];
  reciter?: ReciterId;
};

const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
function arabicNumber(value: number | string) {
  return String(value).replace(/\d/g, (digit) => ARABIC_DIGITS[Number(digit)]);
}

export function reciterUrl(reciter: ReciterId, surah: number, ayah: string | number) {
  const entry = RECITERS.find((item) => item.id === reciter) ?? RECITERS[0];
  return `https://everyayah.com/data/${entry.folder}/${String(surah).padStart(3, "0")}${String(ayah).padStart(3, "0")}.mp3`;
}

type Props = {
  isArabic?: boolean;
  initialSurah?: number;
  /** يفتح على الصفحات مباشرة، لما التطبيق يتفتح من مسار مباشر للاختبار. */
  openReader?: boolean;
};

export function MushafView({ isArabic = true, initialSurah = 1, openReader = false }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [size, setSize] = useState(24);
  const [surahId, setSurahId] = useState(initialSurah);
  const [mode, setMode] = useState<"index" | "reader">(openReader ? "reader" : "index");
  const [tab, setTab] = useState<Tab>("pages");
  const [query, setQuery] = useState("");
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [reciter, setReciter] = useState<ReciterId>(RECITERS[0].id);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [recitersOpen, setRecitersOpen] = useState(false);
  const [selectedAyah, setSelectedAyah] = useState<string | null>(null);
  const [playingAyah, setPlayingAyah] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [ready, setReady] = useState(false);
  const savedOffset = useRef(0);
  const scrollRef = useRef<ScrollView | null>(null);
  const palette = THEMES[theme];
  const selectedSaved = Boolean(selectedAyah && bookmarks.some((item) => item.surah === surahId && item.ayah === selectedAyah));
  // مش بنفتح مشغّل صوت native غير لما المستخدم يدوس تشغيل فعلًا. فتحه مع الشاشة كان
  // بيعرّض التطبيق لاستثناء native من محرّك الصوت لحظة الدخول للمصحف.
  const playerRef = useRef<ReturnType<typeof createAudioPlayer> | null>(null);
  const [finishedTick, setFinishedTick] = useState(0);

  const ensurePlayer = useCallback(() => {
    if (!playerRef.current) {
      const created = createAudioPlayer(null);
      created.addListener("playbackStatusUpdate", (event: { didJustFinish?: boolean }) => {
        if (event?.didJustFinish) setFinishedTick((tick) => tick + 1);
      });
      playerRef.current = created;
    }
    return playerRef.current;
  }, []);

  useEffect(() => {
    void AsyncStorage.getItem(STATE_KEY).then((raw) => {
      if (raw) {
        try {
          const saved = JSON.parse(raw) as Saved;
          if (saved.theme === "dark" || saved.theme === "light") setTheme(saved.theme);
          if (typeof saved.size === "number") setSize(Math.min(34, Math.max(18, saved.size)));
          if (Array.isArray(saved.bookmarks)) setBookmarks(saved.bookmarks);
          if (saved.reciter && RECITERS.some((item) => item.id === saved.reciter)) setReciter(saved.reciter as ReciterId);
          if (typeof saved.surah === "number" && surahMeta(saved.surah)) {
            setSurahId(saved.surah);
            savedOffset.current = typeof saved.offset === "number" ? saved.offset : 0;
            setMode("reader");
          }
        } catch {
          // حالة قديمة تالفة: نبدأ من الفهرس.
        }
      }
      setReady(true);
    });
  }, []);

  const persist = useCallback((patch: Saved) => {
    void AsyncStorage.getItem(STATE_KEY).then((raw) => {
      let current: Saved = {};
      if (raw) {
        try {
          current = JSON.parse(raw) as Saved;
        } catch {
          current = {};
        }
      }
      void AsyncStorage.setItem(STATE_KEY, JSON.stringify({ ...current, ...patch }));
    });
  }, []);

  const meta = surahMeta(surahId) ?? QURAN_INDEX[0];
  const ayahs = useMemo(() => surahAyahs(surahId), [surahId]);
  const filtered = useMemo(() => {
    const term = query.trim();
    if (!term) return QURAN_INDEX;
    return QURAN_INDEX.filter(
      (item) => item.name.includes(term) || String(item.id) === term || arabicNumber(item.id) === term,
    );
  }, [query]);

  const stopPlayback = useCallback(() => {
    playerRef.current?.pause();
    setPlayingAyah(null);
  }, []);

  const openSurah = useCallback(
    (id: number) => {
      stopPlayback();
      setSurahId(id);
      setSelectedAyah(null);
      savedOffset.current = 0;
      setMode("reader");
      setTab("read");
      persist({ surah: id, offset: 0 });
      requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: false }));
    },
    [persist, stopPlayback],
  );

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next = current === "dark" ? "light" : "dark";
      persist({ theme: next });
      return next;
    });
  }, [persist]);

  const changeSize = useCallback(
    (delta: number) => {
      setSize((current) => {
        const next = Math.min(34, Math.max(18, current + delta));
        persist({ size: next });
        return next;
      });
    },
    [persist],
  );

  const toggleBookmark = useCallback(
    (ayah: string, text?: string) => {
      setBookmarks((current) => {
        const exists = current.some((item) => item.surah === surahId && item.ayah === ayah);
        const next = exists
          ? current.filter((item) => !(item.surah === surahId && item.ayah === ayah))
          : [{ surah: surahId, ayah, at: Date.now(), text: (text ?? "").trim() }, ...current];
        persist({ bookmarks: next });
        setNotice(exists ? t("اتشال من المحفوظات", "Bookmark removed") : t("اتحفظت الآية", "Ayah saved"));
        setTimeout(() => setNotice(""), 1800);
        return next;
      });
    },
    [persist, surahId, t],
  );

  const playAyah = useCallback(
    async (ayah: string) => {
      try {
        await setAudioModeAsync({ playsInSilentMode: true });
      } catch {
        // التشغيل بيكمل برضه.
      }
      try {
        const audio = ensurePlayer();
        audio.replace({ uri: reciterUrl(reciter, surahId, ayah) });
        audio.play();
        setPlayingAyah(ayah);
        setNotice("");
      } catch {
        setNotice(t("محتاج إنترنت عشان تسمع التلاوة.", "Recitation needs a connection."));
        setTimeout(() => setNotice(""), 2600);
      }
    },
    [ensurePlayer, reciter, surahId, t],
  );

  const nextAyah = useCallback(() => {
    if (!playingAyah) return;
    const index = ayahs.findIndex((item) => item.n === playingAyah);
    const next = ayahs[index + 1];
    if (next) void playAyah(next.n);
    else stopPlayback();
  }, [ayahs, playAyah, playingAyah, stopPlayback]);

  useEffect(() => {
    if (finishedTick > 0) nextAyah();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishedTick]);

  useEffect(() => () => {
    playerRef.current?.pause();
    playerRef.current = null;
  }, []);

  const body = useMemo(
    () =>
      ayahs.map((ayah) => {
        const isPlaying = playingAyah === ayah.n;
        const isSaved = bookmarks.some((item) => item.surah === surahId && item.ayah === ayah.n);
        return (
          <Text
            key={ayah.n}
            onPress={() => {
              setSelectedAyah(ayah.n);
              if (tab === "listen") void playAyah(ayah.n);
            }}
            onLongPress={() => toggleBookmark(ayah.n, ayah.t)}
            style={[
              styles.ayah,
              { color: palette.ink, fontSize: size, lineHeight: size * 2.05 },
              isPlaying && { backgroundColor: palette.highlight },
            ]}
          >
            {ayah.t}
            <Text style={{ color: palette.markerInk }}>{" "}</Text>
            <Text
              style={[
                styles.marker,
                {
                  color: isSaved ? "#04211D" : palette.markerInk,
                  backgroundColor: isSaved ? palette.accent : palette.marker,
                  fontSize: size * 0.58,
                  lineHeight: size * 1.5,
                },
              ]}
            >
              {` ${arabicNumber(ayah.n)} `}
            </Text>
            <Text> </Text>
          </Text>
        );
      }),
    [ayahs, bookmarks, palette, playingAyah, size, surahId, tab, playAyah, toggleBookmark],
  );

  if (!ready) return <View style={[styles.screen, { backgroundColor: palette.canvas }]} />;

  if (mode === "index") {
    return (
      <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
        <View style={[styles.header, { borderBottomColor: palette.border }]}>
          <Pressable style={[styles.iconButton, { borderColor: palette.border }]} onPress={toggleTheme}>
            <MaterialIcons name={theme === "dark" ? "light-mode" : "dark-mode"} size={18} color={palette.accent} />
          </Pressable>
          <Text style={[styles.title, { color: palette.ink }]}>{t("المصحف", "Mushaf")}</Text>
          <Pressable style={[styles.iconButton, { borderColor: palette.border }]} onPress={() => setMode("reader")}>
            <MaterialIcons name="bookmark-border" size={18} color={palette.accent} />
          </Pressable>
        </View>
        <View style={styles.searchWrap}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t("دوّر على سورة…", "Search a surah…")}
            placeholderTextColor={palette.muted}
            style={[styles.search, { backgroundColor: palette.input, borderColor: palette.border, color: palette.ink }]}
            textAlign="right"
          />
        </View>
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {filtered.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => openSurah(item.id)}
              style={[styles.surahRow, { borderColor: palette.border, backgroundColor: palette.page }]}
            >
              <View style={[styles.surahNumber, { backgroundColor: palette.marker }]}>
                <Text style={[styles.surahNumberText, { color: palette.markerInk }]}>{arabicNumber(item.id)}</Text>
              </View>
              <View style={styles.surahTextWrap}>
                <Text style={[styles.surahName, { color: palette.ink }]}>{item.name}</Text>
                <Text style={[styles.surahMeta, { color: palette.muted }]}>
                  {t(`${arabicNumber(item.ayahCount)} آية`, `${item.ayahCount} ayahs`)}
                </Text>
              </View>
              <MaterialIcons name="chevron-left" size={18} color={palette.muted} />
            </Pressable>
          ))}
        </ScrollView>
      </View>
    );
  }

  const tafsirAyah = selectedAyah ?? ayahs[0]?.n ?? "1";

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
      <View style={[styles.header, { borderBottomColor: palette.border }]}>
        <Pressable style={[styles.iconButton, { borderColor: palette.border }]} onPress={() => setMode("index")}>
          <MaterialIcons name="menu-book" size={18} color={palette.accent} />
        </Pressable>
        <Text style={[styles.title, { color: palette.ink }]}>{meta.name}</Text>
        <View style={styles.headerActions}>
          <Pressable style={[styles.iconButton, { borderColor: palette.border }]} onPress={() => setBookmarksOpen(true)}>
            <MaterialIcons name="bookmarks" size={16} color={palette.accent} />
          </Pressable>
          <Pressable style={[styles.iconButton, { borderColor: palette.border }]} onPress={toggleTheme}>
            <MaterialIcons name={theme === "dark" ? "light-mode" : "dark-mode"} size={16} color={palette.accent} />
          </Pressable>
          <Pressable style={[styles.iconButton, { borderColor: palette.border }]} onPress={() => changeSize(2)}>
            <MaterialIcons name="add" size={16} color={palette.accent} />
          </Pressable>
          <Pressable style={[styles.iconButton, { borderColor: palette.border }]} onPress={() => changeSize(-2)}>
            <MaterialIcons name="remove" size={16} color={palette.accent} />
          </Pressable>
        </View>
      </View>

      <View style={[styles.tabs, { borderBottomColor: palette.border }]}>
        {([
          { id: "pages", label: t("المصحف", "Mushaf"), icon: "menu-book" },
          { id: "read", label: t("قراءة", "Read"), icon: "auto-stories" },
          { id: "tafsir", label: t("تفسير", "Tafsir"), icon: "article" },
          { id: "listen", label: t("استماع", "Listen"), icon: "headphones" },
        ] as const).map((item) => (
          <Pressable
            key={item.id}
            onPress={() => {
              setTab(item.id);
              if (item.id !== "listen") stopPlayback();
            }}
            style={[styles.tab, tab === item.id && { backgroundColor: palette.marker }]}
          >
            <MaterialIcons name={item.icon} size={15} color={tab === item.id ? palette.markerInk : palette.muted} />
            <Text style={[styles.tabText, { color: tab === item.id ? palette.markerInk : palette.muted }]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>

      {selectedAyah ? (
        <View style={[styles.ayahBar, { backgroundColor: palette.page, borderColor: palette.border }]}>
          <Text style={[styles.ayahBarText, { color: palette.muted }]}>
            {t(`الآية ${arabicNumber(selectedAyah)}`, `Ayah ${selectedAyah}`)}
          </Text>
          <Pressable
            style={[styles.ayahSave, { backgroundColor: selectedSaved ? palette.accent : palette.marker }]}
            onPress={() => toggleBookmark(selectedAyah, ayahs.find((item) => item.n === selectedAyah)?.t)}
          >
            <MaterialIcons name={selectedSaved ? "bookmark" : "bookmark-border"} size={16} color={selectedSaved ? "#04211D" : palette.markerInk} />
            <Text style={[styles.ayahSaveText, { color: selectedSaved ? "#04211D" : palette.markerInk }]}>
              {selectedSaved ? t("شيل من المحفوظات", "Remove") : t("احفظ الآية", "Save ayah")}
            </Text>
          </Pressable>
          <Pressable onPress={() => setSelectedAyah(null)} hitSlop={10}>
            <MaterialIcons name="close" size={18} color={palette.muted} />
          </Pressable>
        </View>
      ) : null}

      {tab === "listen" ? (
        <View style={styles.listenBar}>
          <Pressable style={[styles.reciterButton, { borderColor: palette.border }]} onPress={() => setRecitersOpen(true)}>
            <MaterialIcons name="record-voice-over" size={15} color={palette.accent} />
            <Text style={[styles.reciterText, { color: palette.accent }]}>
              {RECITERS.find((item) => item.id === reciter)?.name}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.playBig, { backgroundColor: palette.accent }]}
            onPress={() => (playingAyah ? stopPlayback() : void playAyah(selectedAyah ?? ayahs[0]?.n ?? "1"))}
          >
            <MaterialIcons name={playingAyah ? "stop" : "play-arrow"} size={20} color="#04211D" />
          </Pressable>
          <Text style={[styles.playingLabel, { color: palette.muted }]}>
            {playingAyah ? t(`الآية ${arabicNumber(playingAyah)}`, `Ayah ${playingAyah}`) : t("اختار آية", "Pick an ayah")}
          </Text>
        </View>
      ) : null}

      {tab === "pages" ? (
        <MushafPagesView isArabic={isArabic} theme={theme} />
      ) : (
      <ScrollView
        ref={(node) => {
          scrollRef.current = node;
        }}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={400}
        onScroll={(event) => {
          savedOffset.current = event.nativeEvent.contentOffset.y;
          persist({ surah: surahId, offset: savedOffset.current });
        }}
        onContentSizeChange={() => {
          if (savedOffset.current > 0) scrollRef.current?.scrollTo({ y: savedOffset.current, animated: false });
        }}
      >
        {tab === "tafsir" ? (
          <View style={[styles.page, { backgroundColor: palette.page, borderColor: palette.border }]}>
            <Text style={[styles.tafsirHead, { color: palette.accent }]}>
              {t(`تفسير الميسر — الآية ${arabicNumber(tafsirAyah)}`, `Muyassar — ayah ${tafsirAyah}`)}
            </Text>
            <Text style={[styles.tafsirBody, { color: palette.ink, fontSize: size * 0.68, lineHeight: size * 1.5 }]}>
              {muyassarFor(surahId, tafsirAyah) || t("مفيش تفسير محفوظ للآية دي.", "No tafsir stored for this ayah.")}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.ayahChips}>
              {ayahs.map((ayah) => (
                <Pressable
                  key={ayah.n}
                  onPress={() => setSelectedAyah(ayah.n)}
                  style={[
                    styles.ayahChip,
                    { borderColor: palette.border },
                    tafsirAyah === ayah.n && { backgroundColor: palette.marker, borderColor: palette.accent },
                  ]}
                >
                  <Text style={[styles.ayahChipText, { color: tafsirAyah === ayah.n ? palette.markerInk : palette.muted }]}>
                    {arabicNumber(ayah.n)}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : (
          <View style={[styles.page, { backgroundColor: palette.page, borderColor: palette.border }]}>
            {surahId !== 1 && surahId !== 9 ? (
              <Text style={[styles.basmala, { color: palette.ink, fontSize: size * 0.82 }]}>
                بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ
              </Text>
            ) : null}
            <View style={styles.body}>{body}</View>
          </View>
        )}
        <Text style={[styles.footNote, { color: palette.muted }]}>
          {t(
            "نص المصحف وخط «حفص» من مجمع الملك فهد لطباعة المصحف الشريف. التفسير: الميسر.",
            "Quran text and Hafs font from the King Fahd Quran Printing Complex. Tafsir: Muyassar.",
          )}
        </Text>
      </ScrollView>
      )}

      {notice ? (
        <View style={[styles.notice, { backgroundColor: palette.page, borderColor: palette.border }]}>
          <Text style={[styles.noticeText, { color: palette.ink }]}>{notice}</Text>
        </View>
      ) : null}

      <Modal transparent visible={bookmarksOpen} animationType="fade" onRequestClose={() => setBookmarksOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setBookmarksOpen(false)}>
          <View style={[styles.modalCard, { backgroundColor: palette.page, borderColor: palette.border }]}>
            <Text style={[styles.modalTitle, { color: palette.ink }]}>{t("المحفوظات", "Bookmarks")}</Text>
            <ScrollView style={{ maxHeight: 320 }}>
              {bookmarks.length ? (
                bookmarks.map((item) => (
                  <Pressable
                    key={`${item.surah}-${item.ayah}`}
                    style={styles.modalItem}
                    onPress={() => {
                      setBookmarksOpen(false);
                      if (item.surah !== surahId) openSurah(item.surah);
                      setSelectedAyah(item.ayah);
                      setTab("read");
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.modalItemText, { color: palette.ink }]}>
                        {surahMeta(item.surah)?.name} — {t(`آية ${arabicNumber(item.ayah)}`, `ayah ${item.ayah}`)}
                      </Text>
                      {item.text ? (
                        <Text numberOfLines={1} style={[styles.modalItemSub, { color: palette.muted }]}>
                          {item.text}
                        </Text>
                      ) : null}
                    </View>
                    <Pressable onPress={() => toggleBookmark(item.ayah)}>
                      <MaterialIcons name="delete-outline" size={17} color={palette.muted} />
                    </Pressable>
                  </Pressable>
                ))
              ) : (
                <Text style={[styles.modalEmpty, { color: palette.muted }]}>
                  {t("اضغط مطوّل على أي آية عشان تحفظها.", "Long-press any ayah to save it.")}
                </Text>
              )}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>

      <Modal transparent visible={recitersOpen} animationType="fade" onRequestClose={() => setRecitersOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setRecitersOpen(false)}>
          <View style={[styles.modalCard, { backgroundColor: palette.page, borderColor: palette.border }]}>
            <Text style={[styles.modalTitle, { color: palette.ink }]}>{t("اختار القارئ", "Choose reciter")}</Text>
            {RECITERS.map((item) => (
              <Pressable
                key={item.id}
                style={styles.modalItem}
                onPress={() => {
                  setReciter(item.id);
                  persist({ reciter: item.id });
                  setRecitersOpen(false);
                  stopPlayback();
                }}
              >
                <Text style={[styles.modalItemText, { color: item.id === reciter ? palette.accent : palette.ink }]}>
                  {item.name}
                </Text>
                {item.id === reciter ? <MaterialIcons name="check" size={16} color={palette.accent} /> : null}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 15, fontWeight: "800" },
  headerActions: { flexDirection: "row-reverse", gap: 6 },
  iconButton: { width: 32, height: 32, borderRadius: 11, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  tabs: { flexDirection: "row-reverse", gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  tab: { flexDirection: "row-reverse", alignItems: "center", gap: 5, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 12 },
  tabText: { fontSize: 11.5, fontWeight: "800" },
  searchWrap: { paddingHorizontal: 14, paddingTop: 10 },
  search: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 12.5, fontWeight: "700" },
  list: { padding: 12, paddingBottom: 28 },
  surahRow: { flexDirection: "row-reverse", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 8 },
  surahNumber: { width: 34, height: 34, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  surahNumberText: { fontSize: 12.5, fontWeight: "800" },
  surahTextWrap: { flex: 1 },
  surahName: { fontSize: 14, fontWeight: "800", textAlign: "right" },
  surahMeta: { fontSize: 10.5, fontWeight: "600", textAlign: "right", marginTop: 2 },
  listenBar: { flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 8 },
  reciterButton: { flexDirection: "row-reverse", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: 12, paddingVertical: 6, paddingHorizontal: 10 },
  reciterText: { fontSize: 11.5, fontWeight: "800" },
  playBig: { width: 38, height: 38, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  playingLabel: { fontSize: 11, fontWeight: "700" },
  scroll: { padding: 12, paddingBottom: 28 },
  page: { borderRadius: 18, borderWidth: 1, paddingHorizontal: 18, paddingVertical: 20 },
  basmala: { textAlign: "center", fontFamily: "KFGQPC_Hafs", marginBottom: 14 },
  body: { flexDirection: "row-reverse", flexWrap: "wrap" },
  ayah: { fontFamily: "KFGQPC_Hafs", textAlign: "right", writingDirection: "rtl" },
  marker: { fontFamily: "Cairo_700Bold", fontWeight: "800", textAlign: "center" },
  tafsirHead: { fontSize: 12.5, fontWeight: "800", textAlign: "right", marginBottom: 10 },
  tafsirBody: { textAlign: "right", fontWeight: "600" },
  ayahChips: { flexDirection: "row-reverse", gap: 6, paddingTop: 14 },
  ayahChip: { borderWidth: 1, borderRadius: 10, paddingVertical: 4, paddingHorizontal: 9 },
  ayahChipText: { fontSize: 11, fontWeight: "800" },
  footNote: { fontSize: 10.5, fontWeight: "600", textAlign: "center", marginTop: 14, lineHeight: 17 },
  notice: { position: "absolute", bottom: 18, left: 20, right: 20, borderWidth: 1, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 14 },
  noticeText: { fontSize: 11.5, fontWeight: "700", textAlign: "center" },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(2,6,14,0.72)", justifyContent: "center", paddingHorizontal: 26 },
  modalCard: { borderRadius: 18, borderWidth: 1, padding: 14 },
  modalTitle: { fontSize: 14, fontWeight: "800", textAlign: "right", marginBottom: 10 },
  modalItem: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(255,255,255,0.08)" },
  ayahBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 14,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  ayahBarText: { flex: 1, fontSize: 13, textAlign: "right" },
  ayahSave: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 11 },
  ayahSaveText: { fontSize: 13, fontWeight: "700" },
  modalItemSub: { fontSize: 12, marginTop: 3, textAlign: "right" },
  modalItemText: { fontSize: 12.5, fontWeight: "700", textAlign: "right" },
  modalEmpty: { fontSize: 11.5, fontWeight: "600", textAlign: "center", paddingVertical: 18 },
});

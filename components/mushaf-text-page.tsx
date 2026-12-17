import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { OmniText as Text } from "@/components/omni-text";

import { ayahsOnPage } from "@/lib/mushaf-page-map";
import { MUSHAF_PAGE_COUNT } from "@/lib/mushaf-pages-meta";
import { surahAyahs, surahMeta } from "@/lib/quran-data";

const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

/** أرقام عربية-هندية زي المطبوع. الأرقام في واجهة عربي بتفضل LTR جوه السطر RTL. */
export function arabicNumber(value: number | string) {
  return String(value).replace(/\d/g, (digit) => ARABIC_DIGITS[Number(digit)]);
}

/** علامة آخر آية في خط حفص: بترسم النجمة الذهبية والرقم جوّاها زي المصحف المطبوع. */
const AYAH_MARK = "۝";

export type AyahLine = { surah: number; ayah: number; text: string; surahName: string };

/** الشيوخ الستة المعتمدون. الملفات بتتشغّل من everyayah.com وقت الطلب. */
export const RECITERS = [
  { id: "alafasy", name: "مشاري العفاسي", folder: "Alafasy_128kbps" },
  { id: "basit", name: "عبد الباسط", folder: "Abdul_Basit_Murattal_192kbps" },
  { id: "husary", name: "الحصري", folder: "Husary_128kbps" },
  { id: "minshawi", name: "المنشاوي", folder: "Minshawy_Murattal_128kbps" },
  { id: "sudais", name: "السديس", folder: "Abdurrahmaan_As-Sudais_192kbps" },
  { id: "dussary", name: "ياسر الدوسري", folder: "Yasser_Ad-Dussary_128kbps" },
] as const;

export type ReciterId = (typeof RECITERS)[number]["id"];

export function reciterName(id: ReciterId) {
  return RECITERS.find((item) => item.id === id)?.name ?? RECITERS[0].name;
}

export function reciterUrl(reciter: ReciterId, surah: number, ayah: number | string) {
  const entry = RECITERS.find((item) => item.id === reciter) ?? RECITERS[0];
  return `https://everyayah.com/data/${entry.folder}/${String(surah).padStart(3, "0")}${String(ayah).padStart(3, "0")}.mp3`;
}

export type MushafTheme = "light" | "dark";

export type MushafPalette = {
  /** خلفية الشاشة حوالين الورقة. */
  canvas: string;
  /** الورقة نفسها. */
  paper: string;
  ink: string;
  gold: string;
  goldLine: string;
  muted: string;
  highlight: string;
  chip: string;
  chipInk: string;
  accent: string;
  onAccent: string;
  panel: string;
  border: string;
};

/**
 * الفاتح = ورقة كريمي زي المطبوع على خلفية التطبيق الغامقة.
 * الغامق = صفحة غامقة ونص أبيض وأرقام ذهبي فاتح.
 */
export const MUSHAF_PALETTE: Record<MushafTheme, MushafPalette> = {
  light: {
    canvas: "#08182B",
    paper: "#FBF6EC",
    ink: "#14202B",
    gold: "#B8862B",
    goldLine: "rgba(184,134,43,0.55)",
    muted: "#6E7A85",
    highlight: "rgba(184,134,43,0.18)",
    chip: "#FFF4D6",
    chipInk: "#8A6520",
    accent: "#1F7A6B",
    onAccent: "#04211D",
    panel: "#0D2033",
    border: "rgba(184,134,43,0.35)",
  },
  dark: {
    canvas: "#050F1C",
    paper: "#112637",
    ink: "#F5FAFC",
    gold: "#F2C14E",
    goldLine: "rgba(242,193,78,0.45)",
    muted: "#8FA2B4",
    highlight: "rgba(242,193,78,0.22)",
    chip: "#123A32",
    chipInk: "#F2C14E",
    accent: "#2DD4BF",
    onAccent: "#04211D",
    panel: "#0D2033",
    border: "rgba(242,193,78,0.28)",
  },
};

const PAGE_CACHE = new Map<number, AyahLine[]>();

/** آيات الصفحة بالنص، بنفس تقسيم الـ٦٠٤ صفحة. */
export function ayahLinesForPage(page: number): AyahLine[] {
  const cached = PAGE_CACHE.get(page);
  if (cached) return cached;
  const lines = ayahsOnPage(page).map((ref) => {
    const ayah = surahAyahs(ref.surah).find((item) => Number(item.n) === ref.ayah);
    return {
      surah: ref.surah,
      ayah: ref.ayah,
      text: ayah?.t ?? "",
      surahName: surahMeta(ref.surah)?.name ?? String(ref.surah),
    };
  });
  PAGE_CACHE.set(page, lines);
  return lines;
}

let SURAH_FIRST_PAGE: Map<number, number> | null = null;

/** أول صفحة فيها بداية السورة، عشان فهرس السور يفتح على مكانه. */
export function pageForSurah(surah: number): number {
  if (!SURAH_FIRST_PAGE) {
    const index = new Map<number, number>();
    for (let page = 1; page <= MUSHAF_PAGE_COUNT; page += 1) {
      ayahsOnPage(page).forEach((ref) => {
        if (ref.ayah === 1 && !index.has(ref.surah)) index.set(ref.surah, page);
      });
    }
    SURAH_FIRST_PAGE = index;
  }
  return SURAH_FIRST_PAGE.get(surah) ?? 1;
}

/** أسماء السور اللي على الصفحة، لعنوان الورقة. */
export function surahsOnPage(page: number): string[] {
  const names: string[] = [];
  ayahLinesForPage(page).forEach((line) => {
    if (!names.includes(line.surahName)) names.push(line.surahName);
  });
  return names;
}

/** اسم مختصر لبداية السطر بتاع «بتتلا». */
export function shortSurahName(name: string) {
  return name.replace(/^سُورَةُ\s*/, "").replace(/^سورة\s*/, "");
}

function fitFontSize(segments: Array<{ line: AyahLine; starts: boolean }>, width: number, height: number) {
  const usableWidth = Math.max(160, width - 8);
  const usableHeight = Math.max(220, height - 6);
  const chars = segments.reduce((sum, item) => sum + item.line.text.length + 6, 0);
  const bands = segments.filter((item, index) => item.starts && index > 0).length;
  for (let size = 27; size >= 14; size -= 1) {
    const perLine = Math.max(8, Math.floor(usableWidth / (size * 0.46)));
    const rows = Math.ceil(chars / perLine) + bands * 1.9 + 1;
    if (rows * size * 2.15 <= usableHeight) return size;
  }
  return 14;
}

type Props = {
  page: number;
  theme: MushafTheme;
  isArabic?: boolean;
  /** الآية اللي بتتقرا دلوقتي. */
  playing?: { surah: number; ayah: number } | null;
  savedPage?: boolean;
  onAyahPress?: (line: AyahLine) => void;
};

/**
 * صفحة المصحف كنص: نفس تقسيم الـ٦٠٤ صفحة، وكل آية عنصر لوحده ينفع تدوس عليه،
 * عشان كده التظليل وقت السماع والتعليم شغالين — وده اللي الصورة المطبوعة مش بتسمح بيه.
 */
export function MushafTextPage({ page, theme, isArabic = true, playing, savedPage = false, onAyahPress }: Props) {
  const t = useCallback((ar: string, en: string) => (isArabic ? ar : en), [isArabic]);
  const palette = MUSHAF_PALETTE[theme];
  const lines = useMemo(() => ayahLinesForPage(page), [page]);
  const [box, setBox] = useState({ width: 0, height: 0 });

  const segments = useMemo(() => {
    const seen = new Set<number>();
    return lines.map((line) => {
      const starts = !seen.has(line.surah);
      seen.add(line.surah);
      return { line, starts };
    });
  }, [lines]);

  const size = useMemo(() => fitFontSize(segments, box.width, box.height), [segments, box]);
  const surahNames = useMemo(() => {
    const names: string[] = [];
    lines.forEach((line) => {
      if (!names.includes(line.surahName)) names.push(line.surahName);
    });
    return names;
  }, [lines]);

  return (
    <View style={[styles.wrap, { backgroundColor: palette.canvas }]}>
      <View style={[styles.paper, { backgroundColor: palette.paper, borderColor: palette.gold }]}>
        <View style={[styles.band, { borderColor: palette.goldLine }]}>
          <Text style={[styles.bandText, { color: palette.ink }]} numberOfLines={1}>
            {surahNames.join(" · ")}
          </Text>
        </View>

        <View
          style={styles.bodyWrap}
          onLayout={(event) => {
            const { width, height } = event.nativeEvent.layout;
            setBox((current) => (Math.abs(current.width - width) < 1 && Math.abs(current.height - height) < 1 ? current : { width, height }));
          }}
        >
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 4 }}>
            <Text
              style={{
                fontFamily: "KFGQPC_Hafs",
                color: palette.ink,
                fontSize: size,
                lineHeight: size * 2.15,
                textAlign: "right",
                writingDirection: "rtl",
              }}
            >
              {segments.map(({ line, starts }, index) => {
                const isPlaying = playing?.surah === line.surah && playing?.ayah === line.ayah;
                return (
                  <Text key={`${line.surah}:${line.ayah}`}>
                    {starts && index > 0 ? (
                      <Text style={{ color: palette.gold, fontWeight: "800" }}>{`\n  ﴿ ${shortSurahName(line.surahName)} ﴾  \n`}</Text>
                    ) : null}
                    {starts && index > 0 && line.surah !== 1 && line.surah !== 9 ? (
                      <Text style={{ color: palette.ink }}>{"بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ "}</Text>
                    ) : null}
                    <Text
                      onPress={() => onAyahPress?.(line)}
                      style={isPlaying ? { backgroundColor: palette.highlight } : undefined}
                    >
                      {line.text}
                      <Text style={{ color: palette.gold }}>{` ${AYAH_MARK}${arabicNumber(line.ayah)} `}</Text>
                    </Text>
                  </Text>
                );
              })}
            </Text>
          </ScrollView>
        </View>

        <View style={styles.foot}>
          <View style={[styles.pageCircle, { borderColor: palette.gold }]}>
            <Text style={[styles.pageCircleText, { color: palette.gold }]}>{arabicNumber(page)}</Text>
          </View>
        </View>

        {savedPage ? (
          <View style={[styles.savedChip, { backgroundColor: palette.chip, borderColor: palette.gold }]}>
            <Text style={[styles.savedChipText, { color: palette.chipInk }]}>{t("محفوظة", "Saved")}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** مشغّل التلاوة: بيلعب آية آية وبيبلّغ الأب بالآية اللي بتتقرا عشان تتظلل. */
export function useAyahReciter(reciter: ReciterId, onAyahChanged: (ayah: { surah: number; ayah: number } | null) => void) {
  const playerRef = useRef<ReturnType<typeof createAudioPlayer> | null>(null);
  const queueRef = useRef<AyahLine[]>([]);
  const indexRef = useRef(0);
  const reciterRef = useRef<ReciterId>(reciter);
  reciterRef.current = reciter;

  const step = useCallback(() => {
    const current = queueRef.current[indexRef.current];
    if (!current) {
      onAyahChanged(null);
      return;
    }
    onAyahChanged({ surah: current.surah, ayah: current.ayah });
    try {
      playerRef.current?.replace({ uri: reciterUrl(reciterRef.current, current.surah, current.ayah) });
      playerRef.current?.play();
    } catch {
      onAyahChanged(null);
    }
  }, [onAyahChanged]);

  const playFrom = useCallback(
    (list: AyahLine[], startIndex: number) => {
      queueRef.current = list;
      indexRef.current = Math.max(0, startIndex);
      void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
      if (!playerRef.current) {
        const created = createAudioPlayer(null);
        created.addListener("playbackStatusUpdate", (event: { didJustFinish?: boolean }) => {
          if (!event?.didJustFinish) return;
          indexRef.current += 1;
          step();
        });
        playerRef.current = created;
      }
      step();
    },
    [step],
  );

  const stop = useCallback(() => {
    queueRef.current = [];
    try {
      playerRef.current?.pause();
    } catch {
      // المشغّل ممكن يكون اتقفل مع الشاشة.
    }
    onAyahChanged(null);
  }, [onAyahChanged]);

  const pause = useCallback(() => {
    try {
      playerRef.current?.pause();
    } catch {
      // نفس الحالة.
    }
  }, []);

  const resume = useCallback(() => {
    try {
      playerRef.current?.play();
    } catch {
      // نفس الحالة.
    }
  }, []);

  useEffect(
    () => () => {
      try {
        playerRef.current?.pause();
      } catch {
        // المشغّل بيتمسح مع الشاشة.
      }
      playerRef.current = null;
    },
    [],
  );

  return { playFrom, stop, pause, resume };
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 10, paddingBottom: 6 },
  paper: { flex: 1, borderWidth: 2, borderRadius: 8, paddingHorizontal: 8, paddingTop: 6, paddingBottom: 4 },
  band: { borderWidth: 1, borderRadius: 6, paddingVertical: 4, alignItems: "center" },
  bandText: { fontSize: 13, fontWeight: "700", textAlign: "center" },
  bodyWrap: { flex: 1, marginTop: 6 },
  foot: { alignItems: "center", paddingTop: 2 },
  pageCircle: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  pageCircleText: { fontSize: 12.5, fontWeight: "800" },
  savedChip: {
    position: "absolute",
    left: 8,
    bottom: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  savedChipText: { fontSize: 11, fontWeight: "800" },
});

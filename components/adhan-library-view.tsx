import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { ADHAN_CATALOG, adhanNeedsDownload, adhanPlaybackSource, formatSize, isBundledAdhan, type AdhanVariant } from "@/lib/adhan-library";
import { adhanLocalSource, adhanLocalUri, downloadAdhan, isAdhanDownloaded } from "@/lib/adhan-downloads";
import { loadPrayerSettings, savePrayerSettings, type PrayerSettings } from "@/lib/prayer-settings";
import { D } from "@/lib/design-tokens";

const C = {
  bg: "#050B18",
  card: D.panelAlt,
  panel: D.panel,
  accent: "#25E0C4",
  ink: D.ink,
  muted: D.muted,
  border: "rgba(37,224,196,0.22)",
  gold: "#F5B400",
};

type Props = {
  isArabic?: boolean;
  /** مفتاح الإعدادات؛ لو موجود الاختيار بيتحفظ ويظهر في شاشة الصلاة. */
  scope?: string;
  selectedId?: string | null;
  variant?: AdhanVariant;
  onChange?: (id: string, variant: AdhanVariant) => void;
};

/** The site each recording came from, printed under the sound so its origin is never a mystery. */
export function AdhanLibraryView({ isArabic = true, scope, selectedId, variant = "full", onChange }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [settings, setSettings] = useState<PrayerSettings | null>(null);
  const [currentVariant, setCurrentVariant] = useState<AdhanVariant>(variant);
  const [playing, setPlaying] = useState<string | null>(null);
  const player = useRef<AudioPlayer | null>(null);
  // حالة التنزيل لكل صوت في النسخة المعروضة: جاهز على الجهاز / بيتنزّل بنسبة / لسه.
  const [downloads, setDownloads] = useState<Record<string, { state: "idle" | "downloading" | "ready"; progress: number }>>({});
  const cancelRef = useRef<Record<string, (() => void) | undefined>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const refreshDownloads = useCallback(async (listVariant: AdhanVariant) => {
    const entries = await Promise.all(ADHAN_CATALOG.map(async (entry) => [entry.id, await isAdhanDownloaded(entry.id, listVariant)] as const));
    setDownloads((current) => {
      const next = { ...current };
      for (const [id, ready] of entries) {
        const active = next[id];
        if (active?.state === "downloading") continue;
        next[id] = { state: ready ? "ready" : "idle", progress: ready ? 1 : 0 };
      }
      return next;
    });
  }, []);

  useEffect(() => {
    void refreshDownloads(currentVariant);
  }, [currentVariant, refreshDownloads]);

  const startDownload = useCallback(async (id: string, listVariant: AdhanVariant) => {
    setNotice(null);
    setDownloads((current) => ({ ...current, [id]: { state: "downloading", progress: 0 } }));
    const job = downloadAdhan(id, listVariant, (ratio) => {
      setDownloads((current) => ({ ...current, [id]: { state: "downloading", progress: ratio } }));
    });
    cancelRef.current[id] = job.cancel;
    const ok = await job.promise;
    cancelRef.current[id] = undefined;
    setDownloads((current) => ({ ...current, [id]: { state: ok ? "ready" : "idle", progress: ok ? 1 : 0 } }));
    if (!ok) setNotice(t("الصوت ما اتنزّلش. اتأكد إن فيه إنترنت وجرّب تاني — الأذان هيفضل شغّال بالصوت الافتراضي.", "The sound did not download. Check your connection and try again — the adhan keeps working with the default sound."));
    return ok;
  }, [isArabic]);

  const cancelDownload = useCallback((id: string) => {
    cancelRef.current[id]?.();
    cancelRef.current[id] = undefined;
    setDownloads((current) => ({ ...current, [id]: { state: "idle", progress: 0 } }));
    setNotice(t("اتلغى التنزيل.", "Download cancelled."));
  }, [isArabic]);

  useEffect(() => setCurrentVariant(variant), [variant]);

  useEffect(() => {
    if (!scope) return;
    let alive = true;
    void loadPrayerSettings(scope).then((loaded) => {
      if (alive) setSettings(loaded);
    });
    return () => {
      alive = false;
    };
  }, [scope]);

  const chosenId = selectedId ?? settings?.adhanId ?? ADHAN_CATALOG[0].id;

  const choose = useCallback(
    (id: string, nextVariant: AdhanVariant) => {
      onChange?.(id, nextVariant);
      if (!scope || !settings) return;
      const next: PrayerSettings = {
        ...settings,
        adhanId: id,
        adhanSound: nextVariant === "short" ? "short" : "full",
      };
      setSettings(next);
      void savePrayerSettings(scope, next);
    },
    [onChange, scope, settings],
  );

  const stop = useCallback(() => {
    const current = player.current;
    player.current = null;
    setPlaying(null);
    if (!current) return;
    // pause() cuts the sound the instant the button is pressed; remove() then frees the player.
    try {
      current.pause();
    } catch {
      // already released
    }
    try {
      current.seekTo(0);
    } catch {
      // some formats do not seek while paused
    }
    try {
      current.remove();
    } catch {
      // already released
    }
  }, []);

  useEffect(() => () => stop(), [stop]);

  /**
   * المعاينة بتنزّل الصوت الأول لو مش على الجهاز.
   * قبل كده كانت بتشغّل المضمّن بصمت، فكل الكروت كانت بتطلع بنفس صوت الحرم —
   * يعني المستخدم يسمع نفس الأذان لكل اسم.
   */
  const preview = useCallback(
    async (id: string) => {
      if (playing === id) {
        stop();
        return;
      }
      stop();
      const state = downloads[id]?.state ?? "idle";
      if (state === "idle" && !isBundledAdhan(id)) {
        const ok = await startDownload(id, currentVariant);
        if (!ok) return;
      }
      try {
        await setAudioModeAsync({ playsInSilentMode: true });
      } catch {
        // الصوت هيشتغل على أي حال؛ الوضع ده بس بيسمح بالتشغيل في الصامت.
      }
      const local = await adhanLocalSource(id, currentVariant);
      if (adhanNeedsDownload(id, local)) {
        setNotice(t("الصوت مش على الجهاز. جرّب التنزيل تاني.", "The sound is not on the device. Try downloading again."));
        return;
      }
      const next = createAudioPlayer(adhanPlaybackSource(id, currentVariant, local));
      next.play();
      player.current = next;
      setPlaying(id);
    },
    [currentVariant, downloads, playing, startDownload, stop, t],
  );

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>{t("مكتبة الأذان", "Adhan library")}</Text>
        <Text style={styles.subtitle}>
          {t("الصوت المختار بيتنزّل مرة واحدة ويفضل على جهازك، والأذان بيشتغل بيه والتطبيق مقفول.", "The sound you pick downloads once and stays on your device; the adhan plays it with the app closed.")}
        </Text>

        <View style={styles.chips}>
          {(["full", "short"] as const).map((item) => (
            <Pressable
              key={item}
              onPress={() => {
                setCurrentVariant(item);
                stop();
              }}
              style={[styles.chip, currentVariant === item && styles.chipOn]}
            >
              <Text style={[styles.chipText, currentVariant === item && styles.chipTextOn]}>
                {item === "full" ? t("أذان كامل", "Full") : t("مختصر", "Short")}
              </Text>
            </Pressable>
          ))}
        </View>

        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        {ADHAN_CATALOG.map((entry) => {
          const selected = chosenId === entry.id;
          const isPlaying = playing === entry.id;
          return (
            <View key={entry.id} style={[styles.card, selected && styles.cardSelected]}>
              <View style={styles.cardHead}>
                <Pressable
                  style={styles.cardTitleWrap}
                  onPress={() => {
                    const state = downloads[entry.id]?.state ?? "idle";
                    if (state === "idle" && !isBundledAdhan(entry.id)) {
                      stop();
                      void startDownload(entry.id, currentVariant).then((ok) => {
                        if (ok) choose(entry.id, currentVariant);
                      });
                      return;
                    }
                    choose(entry.id, currentVariant);
                    stop();
                  }}
                >
                  <Text style={styles.cardTitle}>{entry.name}</Text>
                  <Text style={styles.badge}>{entry.license}</Text>
                  {entry.author && !entry.name.includes(entry.author) ? (
                    <Text style={styles.cardAuthor}>{entry.author}</Text>
                  ) : null}
                </Pressable>
                <View style={styles.cardAction}>
                  <Pressable
                    style={styles.playButton}
                    accessibilityRole="button"
                    accessibilityLabel={`${isPlaying ? t("إيقاف", "Stop") : t("تشغيل", "Play")}: ${entry.name}`}
                    onPress={() => void preview(entry.id)}
                  >
                    <MaterialIcons name={isPlaying ? "stop" : "play-arrow"} size={18} color="#04211D" />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${selected ? t("مختار", "Selected") : t("اختيار", "Choose")}: ${entry.name}`}
                    style={[styles.pickButton, selected && styles.pickButtonOn]}
                    onPress={() => {
                      const state = downloads[entry.id]?.state ?? "idle";
                      if (state === "idle" && !isBundledAdhan(entry.id)) {
                        stop();
                        void startDownload(entry.id, currentVariant).then((ok) => {
                          if (ok) choose(entry.id, currentVariant);
                        });
                        return;
                      }
                      choose(entry.id, currentVariant);
                      stop();
                    }}
                  >
                    <MaterialIcons
                      name={selected ? "check-circle" : "radio-button-unchecked"}
                      size={16}
                      color={selected ? C.accent : C.muted}
                    />
                    <Text style={[styles.pickText, selected && { color: C.accent }]}>
                      {selected ? t("مختار", "Selected") : t("اختيار", "Choose")}
                    </Text>
                  </Pressable>
                </View>
              </View>
              <Text style={styles.sizeLine}>
                {currentVariant === "short" ? formatSize(entry.shortSizeBytes) : formatSize(entry.sizeBytes)}
                {isBundledAdhan(entry.id)
                  ? t(" · مضمّن في التطبيق", " · built in")
                  : downloads[entry.id]?.state === "ready"
                    ? t(" · محفوظ على الجهاز", " · saved on device")
                    : t(" · هيتنزّل أول ما تشغّله", " · downloads when you play it")}
              </Text>
              {downloads[entry.id]?.state === "downloading" ? (
                <View style={styles.progressWrap}>
                  <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${Math.round((downloads[entry.id]?.progress ?? 0) * 100)}%` }]} />
                  </View>
                  <Text style={styles.progressText}>{t(`بينزّل ${Math.round((downloads[entry.id]?.progress ?? 0) * 100)}٪`, `Downloading ${Math.round((downloads[entry.id]?.progress ?? 0) * 100)}%`)}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={t("إلغاء التنزيل", "Cancel download")} onPress={() => cancelDownload(entry.id)} style={({ pressed }) => [styles.cancelButton, pressed && { opacity: 0.7 }]}>
                    <Text style={styles.cancelText}>{t("إلغاء", "Cancel")}</Text>
                  </Pressable>
                </View>
              ) : null}
              {entry.sourceUrl ? (
                <Pressable onPress={() => void Linking.openURL(entry.sourceUrl)}>
                  <Text style={styles.sourceLine} numberOfLines={1}>
                    {t(`المصدر: ${entry.sourceLabel}`, `Source: ${entry.sourceLabel}`)}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}

        <View style={styles.footer}>
          <Text style={styles.footerTitle}>{t("مصادر الأصوات", "Sound sources")}</Text>
          <Text style={styles.footerText}>
            {t(
              "الأصوات كلها تسجيلات لمشاهير المؤذنين، وكل صوت مكتوب تحته المؤذن أو المكان ومصدره. كلها متطبّعة على مستوى صوت واحد (-16 LUFS) وبدون أي تسجيل ضعيف أو مشوّش.",
              "Every sound is a well-known muezzin recording, printed with the muezzin or place and its source. All are normalised to one loudness (-16 LUFS) with no weak or distorted recordings.",
            )}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  scroll: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 28 },
  title: { color: C.ink, fontSize: 18, fontWeight: "800", textAlign: "right" },
  subtitle: { color: C.muted, fontSize: 11.5, fontWeight: "600", textAlign: "right", marginTop: 6, lineHeight: 18 },
  chips: { flexDirection: "row-reverse", gap: 8, marginTop: 14, marginBottom: 6 },
  chip: { paddingVertical: 7, paddingHorizontal: 14, borderRadius: 14, backgroundColor: C.panel, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" },
  chipOn: { backgroundColor: "rgba(37,224,196,0.14)", borderColor: C.border },
  chipText: { color: C.muted, fontSize: 11.5, fontWeight: "800" },
  chipTextOn: { color: C.accent },
  card: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.05)", padding: 12, marginTop: 10 },
  cardSelected: { borderColor: C.border },
  cardHead: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 10 },
  cardTitleWrap: { flex: 1 },
  cardTitle: { color: C.ink, fontSize: 13.5, fontWeight: "800", textAlign: "right" },
  badge: { color: C.gold, fontSize: 10, fontWeight: "700", textAlign: "right", marginTop: 3 },
  cardAuthor: { color: C.muted, fontSize: 10, fontWeight: "600", textAlign: "right", marginTop: 2 },
  cardAction: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  playButton: { width: 34, height: 34, borderRadius: 12, backgroundColor: C.accent, alignItems: "center", justifyContent: "center" },
  pickButton: { flexDirection: "row-reverse", alignItems: "center", gap: 5, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", borderRadius: 12, paddingVertical: 7, paddingHorizontal: 10 },
  pickButtonOn: { borderColor: C.border, backgroundColor: "rgba(37,224,196,0.10)" },
  pickText: { color: C.muted, fontSize: 11, fontWeight: "800" },
  sizeLine: { color: C.muted, fontSize: 10, fontWeight: "600", textAlign: "right", marginTop: 8 },
  sourceLine: { color: C.muted, fontSize: 10, fontWeight: "600", textAlign: "right", marginTop: 4 },
  notice: { color: C.gold, fontSize: 10.5, fontWeight: "700", textAlign: "right", marginTop: 8, lineHeight: 16 },
  progressWrap: { flexDirection: "row-reverse", alignItems: "center", gap: 8, marginTop: 8 },
  progressTrack: { flex: 1, height: 5, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.10)", overflow: "hidden" },
  progressFill: { height: 5, borderRadius: 4, backgroundColor: C.accent },
  progressText: { color: C.accent, fontSize: 9.5, fontWeight: "800" },
  cancelButton: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)" },
  cancelText: { color: C.muted, fontSize: 9.5, fontWeight: "800" },
  footer: { marginTop: 20, backgroundColor: C.panel, borderRadius: 16, padding: 13, borderWidth: 1, borderColor: "rgba(255,255,255,0.05)" },
  footerTitle: { color: C.accent, fontSize: 12, fontWeight: "800", textAlign: "right" },
  footerText: { color: C.muted, fontSize: 10.5, fontWeight: "600", textAlign: "right", lineHeight: 17, marginTop: 6 },
});

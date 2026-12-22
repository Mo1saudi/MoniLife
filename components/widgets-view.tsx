import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { captureRef } from "react-native-view-shot";

import { OmniText as Text } from "@/components/omni-text";
import { ScreenHead } from "@/components/organized-layout";
import { D } from "@/lib/design-tokens";
import { pinExtraWidgetOnHome, type ExtraWidgetKind } from "@/lib/extra-widgets";
import { findPrayerPlace } from "@/lib/prayer-location";
import { loadPrayerSettings, type PrayerSettings } from "@/lib/prayer-settings";
import { requestPinPrayerWidget } from "@/modules/prayer-widget";
import { cityOffsetMinutes, computePrayerTimes, formatClock, hijriDate, ltrNumber, nextPrayer, PRAYER_LABELS, type PrayerKey } from "@/lib/prayer-times";

const C = {
  bg: D.bgDeep,
  panel: D.panel,
  raised: "#0A1A2C",
  accent: D.accent,
  gold: D.gold,
  purple: D.purple,
  ink: D.ink,
  muted: D.muted,
  border: "rgba(255,255,255,0.07)",
  danger: D.danger,
};

const FAV_KEY = "omni.widgetFavorites.v1";
const ELEMENTS_KEY = "omni.widgetElements.v1";

type ElementKey = "city" | "hijri" | "countdown" | "next" | "times" | "progress";

const ELEMENT_DEFS: { key: ElementKey; ar: string; en: string }[] = [
  { key: "city", ar: "المدينة", en: "City" },
  { key: "hijri", ar: "التاريخ الهجري", en: "Hijri date" },
  { key: "countdown", ar: "العدّاد الكبير", en: "Big countdown" },
  { key: "next", ar: "الصلاة القادمة", en: "Next prayer" },
  { key: "times", ar: "صف المواقيت", en: "Prayer times row" },
  { key: "progress", ar: "شريط تقدّم اليوم", en: "Day progress bar" },
];

const DEFAULT_ELEMENTS: Record<ElementKey, boolean> = { city: true, hijri: true, countdown: true, next: true, times: true, progress: true };

const SIZES: { key: WidgetSize; ar: string; en: string; ratio: number }[] = [
  { key: "4x4", ar: "4×4", en: "4×4", ratio: 1 },
  { key: "4x2", ar: "4×2", en: "4×2", ratio: 0.5 },
  { key: "2x2", ar: "2×2", en: "2×2", ratio: 0.5 },
];

type WidgetSize = "4x4" | "4x2" | "2x2";
type WidgetId = "prayer" | "tasks" | "focus" | "date";
type Filter = "all" | "fav" | "arabic";

type Props = {
  isArabic: boolean;
  scope: string;
  tasks: { id: string; title: string; done: boolean }[];
  onOpenAdvanced: () => void;
  onBack?: () => void;
};

const pad = (value: number) => String(value).padStart(2, "0");

/** عدّاد بالساعات والدقايق والثواني، بنفس الشكل اللي بيتكتب في الويدجت. */
function countdownText(target: number, now: number) {
  const total = Math.max(0, Math.floor((target - now) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function WidgetsView({ isArabic, scope, tasks, onOpenAdvanced }: Props) {
  const t = useCallback((ar: string, en: string) => (isArabic ? ar : en), [isArabic]);
  const [settings, setSettings] = useState<PrayerSettings | null>(null);
  const [now, setNow] = useState(Date.now());
  const [size, setSize] = useState<WidgetSize>("4x2");
  const [filter, setFilter] = useState<Filter>("all");
  const [favorites, setFavorites] = useState<string[]>(["prayer", "focus"]);
  const [elements, setElements] = useState<Record<ElementKey, boolean>>(DEFAULT_ELEMENTS);
  const [customizing, setCustomizing] = useState(false);
  const [note, setNote] = useState("");
  const [exporting, setExporting] = useState(false);
  const [focusLeft, setFocusLeft] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);

  const shotRefs = useRef<Record<string, View | null>>({});

  useEffect(() => {
    loadPrayerSettings(scope).then(setSettings).catch(() => setSettings(null));
    AsyncStorage.getItem(FAV_KEY).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setFavorites(parsed.filter((item) => typeof item === "string"));
      } catch {
        // مخزّن قديم تالف — الافتراضي أحسن من إن الشاشة تقع.
      }
    }).catch(() => undefined);
    AsyncStorage.getItem(ELEMENTS_KEY).then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") setElements({ ...DEFAULT_ELEMENTS, ...parsed });
      } catch {
        // نفس الحكاية: نكمّل بالافتراضي.
      }
    }).catch(() => undefined);
  }, [scope]);

  // العدّاد بيتحرك كل ثانية، والمواقيت بتتحسب من جديد كل دقيقة عشان الصلاة القادمة تتغيّر لوحدها.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!focusRunning) return;
    const timer = setInterval(() => {
      setFocusLeft((left) => {
        if (left <= 1) {
          setFocusRunning(false);
          return 25 * 60;
        }
        return left - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [focusRunning]);

  const place = useMemo(() => {
    const chosen = findPrayerPlace(settings?.placeId ?? null);
    const fallback = findPrayerPlace("cairo");
    return chosen ?? fallback;
  }, [settings?.placeId]);

  const prayer = useMemo(() => {
    if (!place || !settings) return null;
    const date = new Date(now);
    const times = computePrayerTimes({
      date,
      latitude: place.latitude,
      longitude: place.longitude,
      timeZoneOffsetMinutes: cityOffsetMinutes(settings.placeId, date),
      methodId: settings.methodId,
      asrShadowFactor: settings.madhhab === "hanafi" ? 2 : 1,
    });
    const upcoming = nextPrayer(times.times, date);
    const hijri = hijriDate(date, settings.hijriAdjustmentDays);
    const tomorrow = new Date(date.getTime() + 24 * 60 * 60 * 1000);
    const tomorrowTimes = computePrayerTimes({
      date: tomorrow,
      latitude: place.latitude,
      longitude: place.longitude,
      timeZoneOffsetMinutes: cityOffsetMinutes(settings.placeId, tomorrow),
      methodId: settings.methodId,
      asrShadowFactor: settings.madhhab === "hanafi" ? 2 : 1,
    });
    const target = upcoming ? upcoming : tomorrowTimes.times.fajr ? { key: "fajr" as PrayerKey, at: tomorrowTimes.times.fajr } : null;
    return { times: times.times, hijri, target, place };
  }, [now, place, settings]);

  const openCount = tasks.filter((task) => !task.done).length;
  const doneCount = tasks.length - openCount;

  const toggleFavorite = useCallback((id: WidgetId) => {
    setFavorites((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
      AsyncStorage.setItem(FAV_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);

  const setElement = useCallback((key: ElementKey, value: boolean) => {
    setElements((current) => {
      const next = { ...current, [key]: value };
      AsyncStorage.setItem(ELEMENTS_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);

  const resetElements = useCallback(() => {
    setElements(DEFAULT_ELEMENTS);
    AsyncStorage.setItem(ELEMENTS_KEY, JSON.stringify(DEFAULT_ELEMENTS)).catch(() => undefined);
    setNote(t("رجعت كل عناصر الودجت للوضع الافتراضي.", "All widget elements are back to the default."));
  }, [t]);

  const countdown = prayer?.target ? countdownText(prayer.target.at.getTime(), now) : "--:--:--";
  const nextLabel = prayer?.target ? (isArabic ? PRAYER_LABELS[prayer.target.key].ar : PRAYER_LABELS[prayer.target.key].en) : t("—", "—");
  const nextClock = prayer?.target ? formatClock(prayer.target.at, isArabic) : "";
  const hijri = prayer?.hijri;
  const placeLabel = place ? (isArabic ? place.ar : place.en) : "";

  const cards: { id: WidgetId; title: string; size: WidgetSize; color: string }[] = [
    { id: "prayer", title: t("الصلاة", "Prayer"), size: "4x2", color: C.accent },
    { id: "tasks", title: t("المهام", "Tasks"), size: "4x2", color: C.gold },
    { id: "focus", title: t("التركيز", "Focus"), size: "2x2", color: C.purple },
    { id: "date", title: t("اليوم والتاريخ", "Day & date"), size: "2x2", color: C.accent },
  ];

  const visibleCards = cards.filter((card) => (filter === "fav" ? favorites.includes(card.id) : true));

  const pinWidget = useCallback(async (id: WidgetId) => {
    setNote("");
    try {
      if (id === "prayer") {
        const ok = await requestPinPrayerWidget();
        setNote(ok ? t("افتح شيت التثبيت وحط ودجة الصلاة على شاشتك.", "Confirm the pin sheet to put the prayer widget on your home screen.") : t("جهازك مش بيدعم التثبيت من جوه التطبيق. ثبّتها من شاشة الودجات في الأندرويد.", "This device cannot pin from inside the app. Add it from the Android widget picker."));
        return;
      }
      const ok = await pinExtraWidgetOnHome(id as ExtraWidgetKind);
      setNote(ok ? t("افتح شيت التثبيت وحط الودجة على شاشتك.", "Confirm the pin sheet to put the widget on your home screen.") : t("جهازك مش بيدعم التثبيت من جوه التطبيق. ثبّتها من شاشة الودجات في الأندرويد.", "This device cannot pin from inside the app. Add it from the Android widget picker."));
    } catch {
      setNote(t("مقدرتش أفتح شيت التثبيت.", "Could not open the pin sheet."));
    }
  }, [t]);

  const exportPreviews = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    setNote("");
    try {
      const dir = `${FileSystem.documentDirectory ?? ""}widget-previews/`;
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
      let made = 0;
      for (const card of cards) {
        const node = shotRefs.current[card.id];
        if (!node) continue;
        const uri = await captureRef(node, { format: "png", quality: 1, result: "tmpfile" });
        await FileSystem.copyAsync({ from: uri, to: `${dir}${card.id}.png` });
        made += 1;
      }
      if (!made) {
        setNote(t("مقدرتش أصوّر المعاينات. جرّب تاني.", "Could not capture the previews. Try again."));
        return;
      }
      setNote(t(`اتصدّرت ${made} صورة في مجلد معاينات الودجت.`, `${made} preview images saved to the widget previews folder.`));
      if (await Sharing.isAvailableAsync()) {
        const first = await captureRef(shotRefs.current[cards[0].id] as View, { format: "png", quality: 1, result: "tmpfile" });
        await Sharing.shareAsync(first, { mimeType: "image/png", dialogTitle: t("معاينات الودجت", "Widget previews") });
      }
    } catch {
      setNote(t("التصدير وقف في النص. جرّب تاني.", "The export stopped halfway. Try again."));
    } finally {
      setExporting(false);
    }
  }, [cards, exporting, t]);

  const align = isArabic ? "right" : "left";

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <ScreenHead title={t("الودجات", "Widgets")} subtitle={t("أربع ودجات · معاينة حيّة وتخصيص لكل عنصر.", "Four widgets, live preview and per-element customization.")} isArabic={isArabic} />

      {customizing ? (
        <View style={{ gap: 12 }}>
          <View style={styles.heroCard}>
            <View style={styles.heroTop}>
              <View style={styles.liveBadge}>
                <MaterialIcons name="bolt" size={13} color={C.bg} />
                <Text style={styles.liveBadgeText}>{t("معاينة حيّة", "Live preview")}</Text>
              </View>
              <View style={styles.liveDotRow}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>{t("بيتحدّث كل ثانية", "Updates every second")}</Text>
              </View>
            </View>
            <PrayerFace
              isArabic={isArabic}
              elements={elements}
              countdown={countdown}
              nextLabel={nextLabel}
              nextClock={nextClock}
              placeLabel={placeLabel}
              hijriLabel={hijri ? (isArabic ? `${ltrNumber(hijri.day)} ${hijri.monthName} · ${ltrNumber(hijri.year)}` : hijri.text) : ""}
              times={prayer?.times ?? null}
              size={size}
            />
          </View>

          <View style={styles.sectionCard}>
            <Text style={[styles.sectionTitle, { textAlign: align }]}>{t("تخصيص عناصر الودجت", "Customize widget elements")}</Text>
            <Text style={[styles.sectionNote, { textAlign: align }]}>{t("كل عنصر بيتشال أو يفضل في الودجة، والمعاينة اللي فوق بتتغيّر معاك.", "Turn each element on or off; the preview above follows along.")}</Text>
            {ELEMENT_DEFS.map((def) => (
              <View key={def.key} style={styles.switchRow}>
                <Switch
                  value={elements[def.key]}
                  onValueChange={(value) => setElement(def.key, value)}
                  trackColor={{ false: "rgba(255,255,255,0.12)", true: "rgba(45,212,191,0.45)" }}
                  thumbColor={elements[def.key] ? C.accent : "#9FB3C8"}
                />
                <Text style={styles.switchLabel}>{t(def.ar, def.en)}</Text>
              </View>
            ))}
            <View style={styles.buttonRow}>
              <Pressable onPress={resetElements} accessibilityRole="button" style={({ pressed }) => [styles.ghostButton, pressed && styles.pressed]}>
                <MaterialIcons name="restart-alt" size={16} color={C.muted} />
                <Text style={styles.ghostButtonText}>{t("إرجاع الكل للوضع الافتراضي", "Reset everything to default")}</Text>
              </Pressable>
              <Pressable onPress={() => setCustomizing(false)} accessibilityRole="button" style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
                <Text style={styles.primaryButtonText}>{t("خلصت", "Done")}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <View style={styles.chipRow}>
            {([
              { key: "all" as Filter, ar: "الكل", en: "All" },
              { key: "fav" as Filter, ar: "المفضلة", en: "Favorites" },
              { key: "arabic" as Filter, ar: "عربي", en: "Arabic" },
            ]).map((chip) => (
              <Pressable key={chip.key} onPress={() => setFilter(chip.key)} accessibilityRole="button" style={[styles.chip, filter === chip.key && styles.chipActive]}>
                <Text style={[styles.chipText, filter === chip.key && styles.chipTextActive]}>{t(chip.ar, chip.en)}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.heroCard}>
            <View style={styles.heroTop}>
              <View style={styles.liveBadge}>
                <MaterialIcons name="bolt" size={13} color={C.bg} />
                <Text style={styles.liveBadgeText}>{t("معاينة حيّة", "Live preview")}</Text>
              </View>
              <View style={styles.liveDotRow}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>{t("بيتحدّث كل ثانية", "Updates every second")}</Text>
              </View>
            </View>
            <View ref={(node) => { shotRefs.current.prayer = node; }} collapsable={false}>
              <PrayerFace
                isArabic={isArabic}
                elements={elements}
                countdown={countdown}
                nextLabel={nextLabel}
                nextClock={nextClock}
                placeLabel={placeLabel}
                hijriLabel={hijri ? (isArabic ? `${ltrNumber(hijri.day)} ${hijri.monthName} · ${ltrNumber(hijri.year)}` : hijri.text) : ""}
                times={prayer?.times ?? null}
                size={size}
              />
            </View>
            <View style={styles.sizeRow}>
              {SIZES.map((item) => (
                <Pressable key={item.key} onPress={() => setSize(item.key)} accessibilityRole="button" style={[styles.sizeChip, size === item.key && styles.sizeChipActive]}>
                  <Text style={[styles.sizeText, size === item.key && styles.sizeTextActive]}>{t(item.ar, item.en)}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>{t("كل الودجات", "All widgets")}</Text>
            <Text style={styles.sectionCount}>{t(`${visibleCards.length} ودجات`, `${visibleCards.length} widgets`)}</Text>
          </View>

          <View style={styles.grid}>
            {visibleCards.map((card) => (
              <View key={card.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <Pressable onPress={() => toggleFavorite(card.id)} accessibilityRole="button" accessibilityLabel={t("المفضلة", "Favorite")} style={({ pressed }) => [styles.heart, favorites.includes(card.id) && styles.heartOn, pressed && styles.pressed]}>
                    <MaterialIcons name={favorites.includes(card.id) ? "favorite" : "favorite-border"} size={15} color={favorites.includes(card.id) ? C.danger : C.muted} />
                  </Pressable>
                  <View style={{ flex: 1, alignItems: isArabic ? "flex-end" : "flex-start" }}>
                    <Text style={styles.cardTitle}>{card.title}</Text>
                    <Text style={styles.cardSize}>{t(card.size.replace("x", "×"), card.size.replace("x", "×"))}</Text>
                  </View>
                </View>
                <View ref={(node) => { shotRefs.current[card.id] = node; }} collapsable={false} style={styles.cardPreview}>
                  {card.id === "prayer" ? (
                    <View style={styles.miniPrayer}>
                      <Text style={styles.miniBig}>{countdown}</Text>
                      <Text style={styles.miniSub}>{`${nextLabel} ${nextClock}`}</Text>
                    </View>
                  ) : card.id === "tasks" ? (
                    <View style={{ gap: 6 }}>
                      {tasks.filter((task) => !task.done).slice(0, 2).map((task) => (
                        <View key={task.id} style={styles.miniTaskRow}>
                          <View style={styles.miniTaskDot} />
                          <Text style={styles.miniTaskText} numberOfLines={1}>{task.title}</Text>
                        </View>
                      ))}
                      {openCount === 0 ? <Text style={styles.miniSub}>{t("مفيش مهام مفتوحة", "No open tasks")}</Text> : null}
                      <View style={styles.miniTrack}>
                        <View style={[styles.miniFill, { width: `${tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0}%` }]} />
                      </View>
                      <Text style={styles.miniFoot}>{t(`${doneCount} من ${tasks.length} خلصوا`, `${doneCount} of ${tasks.length} done`)}</Text>
                    </View>
                  ) : card.id === "focus" ? (
                    <View style={styles.miniFocus}>
                      <View style={styles.focusRing}>
                        <Text style={styles.focusTime}>{`${pad(Math.floor(focusLeft / 60))}:${pad(focusLeft % 60)}`}</Text>
                      </View>
                      <Text style={styles.miniFoot}>{t("جلسة 2 من 4", "Session 2 of 4")}</Text>
                      <Pressable onPress={() => setFocusRunning((value) => !value)} accessibilityRole="button" style={({ pressed }) => [styles.focusButton, pressed && styles.pressed]}>
                        <MaterialIcons name={focusRunning ? "pause" : "play-arrow"} size={14} color={C.bg} />
                        <Text style={styles.focusButtonText}>{focusRunning ? t("وقف", "Pause") : t("ابدأ", "Start")}</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={styles.miniDate}>
                      <View style={styles.miniDateRow}>
                        <Text style={styles.miniDay}>{hijri ? String(hijri.day) : "18"}</Text>
                        <Text style={styles.miniMonth}>{hijri ? hijri.monthName : ""}</Text>
                      </View>
                      <Text style={styles.miniSub}>{hijri ? `${t("الجمعة", "Friday")} · ${hijri.year} هـ` : ""}</Text>
                    </View>
                  )}
                </View>
                <Pressable onPress={() => pinWidget(card.id)} accessibilityRole="button" accessibilityLabel={t(`تثبيت ودجة ${card.title}`, `Pin the ${card.title} widget`)} style={({ pressed }) => [styles.pinButton, pressed && styles.pressed]}>
                  <MaterialIcons name="add-to-home-screen" size={14} color={C.accent} />
                  <Text style={styles.pinText}>{t("ثبّتها على الشاشة الرئيسية", "Add to home screen")}</Text>
                </Pressable>
              </View>
            ))}
          </View>

          <Pressable onPress={() => setCustomizing(true)} accessibilityRole="button" style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}>
            <MaterialIcons name="chevron-left" size={18} color={C.muted} />
            <View style={{ flex: 1, alignItems: isArabic ? "flex-end" : "flex-start" }}>
              <Text style={styles.actionTitle}>{t("تخصيص عناصر الودجت", "Customize widget elements")}</Text>
              <Text style={styles.actionNote}>{t("لون وشفافية ومقاس لكل عنصر", "Colour, opacity and size for every element")}</Text>
            </View>
            <View style={[styles.actionIcon, { backgroundColor: "rgba(181,156,255,0.16)", borderColor: "rgba(181,156,255,0.35)" }]}>
              <MaterialIcons name="add" size={18} color={C.purple} />
            </View>
          </Pressable>

          <Pressable onPress={exportPreviews} accessibilityRole="button" style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}>
            <MaterialIcons name="chevron-left" size={18} color={C.muted} />
            <View style={{ flex: 1, alignItems: isArabic ? "flex-end" : "flex-start" }}>
              <Text style={styles.actionTitle}>{t("تصدير معاينات PNG", "Export PNG previews")}</Text>
              <Text style={styles.actionNote}>{exporting ? t("بيتصدّر…", "Exporting…") : t("كل ودجة بمقاسها في مجلد الصور", "Every widget at its size, saved to the images folder")}</Text>
            </View>
            <View style={[styles.actionIcon, { backgroundColor: "rgba(45,212,191,0.14)", borderColor: "rgba(45,212,191,0.32)" }]}>
              <MaterialIcons name="download" size={18} color={C.accent} />
            </View>
          </Pressable>

          {note ? <Text style={[styles.note, { textAlign: align }]}>{note}</Text> : null}

          <Pressable onPress={onOpenAdvanced} accessibilityRole="button" style={({ pressed }) => [styles.advancedRow, pressed && styles.pressed]}>
            <MaterialIcons name="tune" size={16} color={C.accent} />
            <Text style={styles.advancedText}>{t("إعدادات ودجة الصلاة المتقدمة", "Advanced prayer widget settings")}</Text>
          </Pressable>

          <Text style={[styles.footer, { textAlign: align }]}>{t("مواقيت الصلاة وحسابها زي ما هي · الودجات بس هي اللي اتغيّرت.", "Prayer times and their calculation are unchanged. Only the widgets changed.")}</Text>
        </View>
      )}
    </ScrollView>
  );
}

function PrayerFace({ isArabic, elements, countdown, nextLabel, nextClock, placeLabel, hijriLabel, times, size }: {
  isArabic: boolean;
  elements: Record<ElementKey, boolean>;
  countdown: string;
  nextLabel: string;
  nextClock: string;
  placeLabel: string;
  hijriLabel: string;
  times: Record<PrayerKey, Date | null> | null;
  size: WidgetSize;
}) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const keys: PrayerKey[] = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];
  const compact = size === "2x2";
  return (
    <View style={[styles.face, { paddingVertical: compact ? 14 : 18 }]}>
      {elements.city || elements.hijri ? (
        <View style={styles.faceTop}>
          {elements.city ? (
            <View style={styles.faceCity}>
              <View style={styles.liveDot} />
              <Text style={styles.faceCityText}>{placeLabel}</Text>
            </View>
          ) : null}
          {elements.hijri ? <Text style={styles.faceDate}>{hijriLabel}</Text> : null}
        </View>
      ) : null}
      {elements.countdown ? <Text style={[styles.faceCount, compact && { fontSize: 28 }]}>{countdown}</Text> : null}
      {elements.next ? <Text style={styles.faceNext}>{`${nextLabel} ${nextClock}`}</Text> : null}
      {elements.times && !compact && times ? (
        <View style={styles.faceTimes}>
          {keys.map((key) => (
            <View key={key} style={styles.faceTimeCell}>
              <Text style={styles.faceTimeLabel}>{isArabic ? PRAYER_LABELS[key].ar : PRAYER_LABELS[key].en}</Text>
              <Text style={styles.faceTimeValue}>{formatClock(times[key], isArabic)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {elements.progress ? (
        <View style={styles.faceProgressRow}>
          <View style={styles.faceTrack}><View style={[styles.faceFill, { width: "62%" }]} /></View>
          <Text style={styles.faceProgressText}>{t("باقي على الصلاة", "Until the prayer")}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 110, gap: 14 },
  chipRow: { flexDirection: "row", gap: 8 },
  chip: { flex: 1, minHeight: 38, borderRadius: 12, borderWidth: 1, borderColor: C.border, backgroundColor: C.panel, alignItems: "center", justifyContent: "center" },
  chipActive: { borderColor: "rgba(45,212,191,0.55)", backgroundColor: "rgba(45,212,191,0.12)" },
  chipText: { color: C.muted, fontSize: 12, fontWeight: "800" },
  chipTextActive: { color: C.accent },
  heroCard: { borderRadius: 20, borderWidth: 1, borderColor: "rgba(45,212,191,0.28)", backgroundColor: C.panel, padding: 12, gap: 10 },
  heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  liveBadge: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: C.accent, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 5 },
  liveBadgeText: { color: C.bg, fontSize: 10, fontWeight: "900" },
  liveDotRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.accent },
  liveText: { color: C.muted, fontSize: 10, fontWeight: "700" },
  face: { backgroundColor: C.raised, borderRadius: 16, borderWidth: 1, borderColor: C.border, paddingHorizontal: 14, gap: 8 },
  faceTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  faceCity: { flexDirection: "row", alignItems: "center", gap: 5 },
  faceCityText: { color: C.ink, fontSize: 12, fontWeight: "800" },
  faceDate: { color: C.muted, fontSize: 10 },
  faceCount: { color: C.gold, fontSize: 44, fontWeight: "800", textAlign: "center", letterSpacing: 1 },
  faceNext: { color: C.ink, fontSize: 14, fontWeight: "800", textAlign: "center" },
  faceTimes: { flexDirection: "row", justifyContent: "space-between", gap: 4 },
  faceTimeCell: { alignItems: "center", flex: 1, gap: 2 },
  faceTimeLabel: { color: C.muted, fontSize: 10, fontWeight: "700" },
  faceTimeValue: { color: C.ink, fontSize: 12, fontWeight: "800" },
  faceProgressRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  faceTrack: { flex: 1, height: 4, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.10)", overflow: "hidden" },
  faceFill: { height: 4, borderRadius: 3, backgroundColor: C.accent },
  faceProgressText: { color: C.accent, fontSize: 10, fontWeight: "800" },
  sizeRow: { flexDirection: "row", gap: 8 },
  sizeChip: { flex: 1, minHeight: 40, borderRadius: 12, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  sizeChipActive: { borderColor: "rgba(45,212,191,0.55)", backgroundColor: "rgba(45,212,191,0.10)" },
  sizeText: { color: C.muted, fontSize: 12, fontWeight: "800" },
  sizeTextActive: { color: C.accent },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 2 },
  sectionTitle: { color: C.ink, fontSize: 16, fontWeight: "800" },
  sectionCount: { color: C.muted, fontSize: 12, fontWeight: "700" },
  sectionNote: { color: C.muted, fontSize: 12, lineHeight: 19, marginBottom: 4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  card: { width: "47.5%", flexGrow: 1, backgroundColor: C.panel, borderRadius: 18, borderWidth: 1, borderColor: C.border, padding: 12, gap: 10 },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  heart: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  heartOn: { borderColor: "rgba(239,83,80,0.45)", backgroundColor: "rgba(239,83,80,0.10)" },
  cardTitle: { color: C.ink, fontSize: 14, fontWeight: "800" },
  cardSize: { color: C.muted, fontSize: 10, fontWeight: "700", marginTop: 2 },
  cardPreview: { backgroundColor: C.raised, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 12, minHeight: 96, justifyContent: "center" },
  miniPrayer: { alignItems: "center", gap: 4 },
  miniBig: { color: C.gold, fontSize: 20, fontWeight: "900", letterSpacing: 0.5 },
  miniSub: { color: C.accent, fontSize: 10, fontWeight: "800" },
  miniTaskRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  miniTaskDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.accent },
  miniTaskText: { color: C.ink, fontSize: 10, fontWeight: "700", flex: 1, textAlign: "right" },
  miniTrack: { height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.10)", overflow: "hidden" },
  miniFill: { height: 3, backgroundColor: C.accent },
  miniFoot: { color: C.muted, fontSize: 10, fontWeight: "700", textAlign: "center" },
  miniFocus: { alignItems: "center", gap: 6 },
  focusRing: { width: 62, height: 62, borderRadius: 31, borderWidth: 4, borderColor: C.accent, alignItems: "center", justifyContent: "center" },
  focusTime: { color: C.ink, fontSize: 14, fontWeight: "900" },
  focusButton: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: C.accent, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 4 },
  focusButtonText: { color: C.bg, fontSize: 10, fontWeight: "900" },
  miniDate: { alignItems: "center", gap: 4 },
  miniDateRow: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  miniDay: { color: C.ink, fontSize: 28, fontWeight: "900" },
  miniMonth: { color: C.accent, fontSize: 12, fontWeight: "800" },
  actionRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.panel, borderRadius: 18, borderWidth: 1, borderColor: C.border, padding: 14 },
  actionTitle: { color: C.ink, fontSize: 14, fontWeight: "800" },
  actionNote: { color: C.muted, fontSize: 10, marginTop: 2 },
  actionIcon: { width: 38, height: 38, borderRadius: 13, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  advancedRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10 },
  advancedText: { color: C.accent, fontSize: 12, fontWeight: "800" },
  note: { color: C.muted, fontSize: 10, lineHeight: 17 },
  footer: { color: C.muted, fontSize: 10, lineHeight: 18 },
  sectionCard: { backgroundColor: C.panel, borderRadius: 18, borderWidth: 1, borderColor: C.border, padding: 14, gap: 8 },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 6 },
  switchLabel: { color: C.ink, fontSize: 12, fontWeight: "700" },
  buttonRow: { flexDirection: "row", gap: 8, marginTop: 6 },
  ghostButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, borderRadius: 12, borderWidth: 1, borderColor: C.border, paddingVertical: 11 },
  ghostButtonText: { color: C.muted, fontSize: 10, fontWeight: "800" },
  primaryButton: { paddingHorizontal: 18, borderRadius: 12, backgroundColor: C.accent, alignItems: "center", justifyContent: "center" },
  primaryButtonText: { color: C.bg, fontSize: 12, fontWeight: "900" },
  pinButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, borderRadius: 11, borderWidth: 1, borderColor: "rgba(45,212,191,0.32)", backgroundColor: "rgba(45,212,191,0.08)", paddingVertical: 8 },
  pinText: { color: C.accent, fontSize: 10, fontWeight: "800" },
  pressed: { opacity: 0.75 },
});

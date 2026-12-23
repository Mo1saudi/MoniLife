import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { findPrayerPlace, PRAYER_PLACES, resolveDevicePlace, type ResolvedPlace } from "@/lib/prayer-location";
import { loadPrayerLog, prayerLoggable, togglePrayerLogged } from "@/lib/prayer-log";
import { ADHAN_PRAYERS, ADHAN_SOUNDS, loadPrayerSettings, savePrayerSettings, type AdhanSound, type PrayerSettings } from "@/lib/prayer-settings";
import { syncPrayerWidgetFromSettings } from "@/lib/prayer-widget";
import { adhanNeedsDownload, adhanPlaybackSource, BUNDLED_ADHAN_ID } from "@/lib/adhan-library";
import { adhanLocalSource, downloadAdhan } from "@/lib/adhan-downloads";
import { QiblaCompass } from "@/components/qibla-compass";
import { clockLabel, nightTimes } from "@/lib/night-times";
import { arabicDigits, cityOffsetMinutes, egyptOffsetMinutes, ltrNumber, computePrayerTimes, formatClock, formatCountdown, formatCountdownWords, hijriDate, nextPrayer, PRAYER_LABELS, PRAYER_METHODS, qiblaBearing, type PrayerKey } from "@/lib/prayer-times";
import { D } from "@/lib/design-tokens";

const colors = { canvas: D.bg, card: D.panelAlt, panel: D.panel, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: "rgba(45,212,191,0.22)", gold: D.gold };

const ORDER: PrayerKey[] = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];

async function previewAdhan(sound: AdhanSound, adhanId: string) {
  if (sound === "silent") return;
  await setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
  const variant = sound === "short" ? "short" : "full";
  // المعاينة تشغّل الصوت المختار نفسه: لو مش على الجهاز بيتنزّل الأول،
  // عشان ما يطلعش صوت الحرم المضمّن لكل اسم.
  let local = await adhanLocalSource(adhanId, variant).catch(() => null);
  if (adhanNeedsDownload(adhanId, local)) {
    const ok = await downloadAdhan(adhanId, variant).promise.catch(() => false);
    if (!ok) return;
    local = await adhanLocalSource(adhanId, variant).catch(() => null);
  }
  const player = createAudioPlayer(adhanPlaybackSource(adhanId, variant, local));
  player.seekTo(0);
  player.play();
  setTimeout(() => player.remove(), (sound === "short" ? 46 : 88) * 1_000);
}

type Props = {
  isArabic: boolean;
  scope: string;
  /** Every screen reachable from here needs a row that opens it: a screen with no way in does not exist. */
  onOpenMushaf?: () => void;
  onOpenAdhanLibrary?: () => void;
  onOpenWidgetSettings?: () => void;
};

export function PrayerView({ isArabic, scope, onOpenMushaf, onOpenAdhanLibrary, onOpenWidgetSettings }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [settings, setSettings] = useState<PrayerSettings | null>(null);
  const [place, setPlace] = useState<ResolvedPlace | null>(null);
  const [logged, setLogged] = useState<PrayerKey[]>([]);
  const [now, setNow] = useState(() => new Date());
  const [placePickerOpen, setPlacePickerOpen] = useState(false);
  const [adhanPickerOpen, setAdhanPickerOpen] = useState(false);
  const [locationError, setLocationError] = useState("");

  useEffect(() => {
    let alive = true;
    void loadPrayerSettings(scope).then(async (loaded) => {
      if (!alive) return;
      setSettings(loaded);
      const resolved = loaded.preferGps ? await resolveDevicePlace(findPrayerPlace(loaded.placeId)) : (() => { const city = findPrayerPlace(loaded.placeId); return city ? { latitude: city.latitude, longitude: city.longitude, labelAr: city.ar, labelEn: city.en, source: "city" as const } : null; })();
      if (!alive) return;
      setPlace(resolved);
      if (!resolved) setLocationError(t("محتاجين مكان عشان نحسب المواقيت. اختار مدينتك.", "A place is needed for the times. Pick your city."));
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    void loadPrayerLog(scope, now).then((value) => { if (alive) setLogged(value); });
    return () => { alive = false; };
  }, [scope, now.toDateString()]); // eslint-disable-line react-hooks/exhaustive-deps

  const times = useMemo(() => {
    if (!place || !settings) return null;
    const offset = cityOffsetMinutes(settings.placeId, now);
    return computePrayerTimes({ date: now, latitude: place.latitude, longitude: place.longitude, timeZoneOffsetMinutes: offset, methodId: settings.methodId, asrShadowFactor: settings.madhhab === "hanafi" ? 2 : 1 });
  }, [place, settings, now]);

  const upcoming = times ? nextPrayer(times.times, now) : null;
  const hijri = useMemo(() => hijriDate(now, settings?.hijriAdjustmentDays ?? 0), [now, settings?.hijriAdjustmentDays]);
  const bearing = place ? Math.round(qiblaBearing(place.latitude, place.longitude)) : null;

  const updateSettings = useCallback((patch: Partial<PrayerSettings>) => {
    setSettings((current) => {
      if (!current) return current;
      const next = { ...current, ...patch };
      // الويدجت لازم يستقبل المواقيت الجديدة فورًا، مش بعد إعادة تشغيل التطبيق.
      void savePrayerSettings(scope, next).then(() => syncPrayerWidgetFromSettings(scope));
      return next;
    });
  }, [scope]);

  const chooseCity = async (placeId: string) => {
    setPlacePickerOpen(false);
    updateSettings({ placeId, preferGps: false });
    const city = findPrayerPlace(placeId);
    if (!city) return;
    setPlace({ latitude: city.latitude, longitude: city.longitude, labelAr: city.ar, labelEn: city.en, source: "city" });
    setLocationError("");
  };

  const useGps = async () => {
    setPlacePickerOpen(false);
    updateSettings({ preferGps: true });
    const resolved = await resolveDevicePlace(findPrayerPlace(settings?.placeId));
    if (resolved) {
      setPlace(resolved);
      setLocationError("");
      return;
    }
    setLocationError(t("الموقع مش متاح. اختار مدينتك يدويًا.", "Location is unavailable. Pick your city."));
  };

  const togglePrayer = async (prayer: PrayerKey) => {
    const next = await togglePrayerLogged(scope, now, prayer);
    setLogged(next);
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.head}>
          <View>
            <Text style={styles.title}>{t("الصلاة", "Prayer")}</Text>
            <Text style={styles.hijri}>{isArabic ? hijri.textAr : hijri.text}</Text>
          </View>
          <View style={styles.placeTag}><MaterialIcons name="place" size={13} color={colors.emerald} /><Text style={styles.placeTagText}>{place ? (isArabic ? place.labelAr : place.labelEn) : t("مفيش مكان", "No place")}</Text></View>
        </View>

        {locationError ? <View style={styles.warn}><MaterialIcons name="info-outline" size={14} color={colors.gold} /><Text style={styles.warnText}>{locationError}</Text></View> : null}

        <View style={styles.heroCard}>
          <View style={styles.heroRow}>
            <View>
              <Text style={styles.tinyMuted}>{t("الصلاة الجاية", "Next prayer")}</Text>
              <Text style={styles.heroTitle}>{upcoming ? (isArabic ? PRAYER_LABELS[upcoming.key].ar : PRAYER_LABELS[upcoming.key].en) : t("خلصت صلوات النهاردة", "All prayers done today")}{upcoming ? <Text style={styles.heroTime}> {formatClock(upcoming.at, isArabic)}</Text> : null}</Text>
            </View>
            {upcoming ? <View style={{ alignItems: "flex-end" }}><Text style={styles.tinyMuted}>{t("فاضل", "In")}</Text><Text style={styles.countdown}>{formatCountdownWords(upcoming.at, now, isArabic, false)}</Text></View> : null}
          </View>
          {upcoming ? <View style={styles.track}><View style={[styles.fill, { width: `${Math.min(100, Math.max(6, Math.round(((now.getTime() - (times?.times.fajr?.getTime() ?? now.getTime())) / Math.max(1, upcoming.at.getTime() - (times?.times.fajr?.getTime() ?? now.getTime()))) * 100)))}%` }]} /></View> : null}
        </View>

        <View style={styles.list}>
          {ORDER.map((key) => {
            const at = times?.times[key] ?? null;
            const isNext = upcoming?.key === key;
            const isPast = Boolean(at && at.getTime() < now.getTime() && key !== "sunrise");
            const isLogged = logged.includes(key);
            const canLog = prayerLoggable().includes(key);
            return (
              <Pressable key={key} disabled={!canLog} onPress={() => { void togglePrayer(key); }} style={({ pressed }) => [styles.row, isNext && styles.rowNext, isPast && styles.rowPast, pressed && styles.pressed]}>
                <Text style={[styles.rowTime, isNext && { color: colors.emerald }]}>{formatClock(at, isArabic)}</Text>
                <View style={styles.rowStart}>
                  {canLog ? <View style={[styles.check, isLogged && styles.checkOn]}>{isLogged ? <MaterialIcons name="check" size={12} color={colors.canvas} /> : null}</View> : <View style={styles.checkSpacer} />}
                  <Text style={[styles.rowName, isNext && { color: colors.emerald }]}>{isArabic ? PRAYER_LABELS[key].ar : PRAYER_LABELS[key].en}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* أوقات الليل الإضافية: منتصف الليل الشرعي وبداية الثلث الأخير */}
        {(() => {
          const night = nightTimes(times?.times.maghrib ?? null, times?.times.fajr ?? null);
          if (!night.midnight || !night.lastThird) return null;
          return (
            <View style={styles.list}>
              <View style={styles.row}>
                <Text style={styles.rowTime}>{clockLabel(night.midnight, isArabic)}</Text>
                <View style={styles.rowStart}>
                  <View style={styles.checkSpacer} />
                  <Text style={styles.rowName}>{t("منتصف الليل", "Islamic midnight")}</Text>
                </View>
              </View>
              <View style={styles.row}>
                <Text style={styles.rowTime}>{clockLabel(night.lastThird, isArabic)}</Text>
                <View style={styles.rowStart}>
                  <View style={styles.checkSpacer} />
                  <Text style={styles.rowName}>{t("بداية الثلث الأخير", "Last third begins")}</Text>
                </View>
              </View>
            </View>
          );
        })()}

        {place && egyptOffsetMinutes(now) !== -now.getTimezoneOffset() ? (
          <Text style={[styles.tzNote, { textAlign: isArabic ? "right" : "left" }]}>{t(`المواقيت بتوقيت ${place.labelAr}`, `Times are in ${place.labelEn} time`)}</Text>
        ) : null}

        <View style={styles.panel}>
          <View style={styles.panelRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.panelTitle}>{t("اتجاه القبلة", "Qibla direction")}</Text>
              <Text style={styles.panelNote}>{bearing === null ? t("محتاجين مكان", "Needs a place") : t(`${arabicDigits(bearing)}° من الشمال — خلي الموبايل أفقي`, `${bearing}° from north — hold the phone flat`)}</Text>
            </View>
            <QiblaCompass t={t} bearing={bearing} />
          </View>
        </View>

        <Pressable onPress={() => setAdhanPickerOpen(true)} style={({ pressed }) => [styles.panel, styles.panelRow, pressed && styles.pressed]}>
          <Text style={styles.panelTitle}>{t("صوت الأذان", "Adhan sound")}</Text>
          <View style={styles.panelValue}><Text style={styles.valueText}>{isArabic ? ADHAN_SOUNDS.find((item) => item.id === (settings?.adhanSound ?? "full"))?.ar : ADHAN_SOUNDS.find((item) => item.id === (settings?.adhanSound ?? "full"))?.en}</Text><MaterialIcons name="expand-more" size={16} color={colors.muted} /></View>
        </Pressable>

        {/* كتم الأذان لكل صلاة لوحدها */}
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>{t("كتم الأذان لكل صلاة", "Mute the adhan per prayer")}</Text>
          <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
            {ADHAN_PRAYERS.map((prayer) => {
              const muted = (settings?.mutedPrayers ?? []).includes(prayer);
              const label = isArabic ? PRAYER_LABELS[prayer].ar : PRAYER_LABELS[prayer].en;
              return (
                <Pressable
                  key={prayer}
                  onPress={() => {
                    const current = settings?.mutedPrayers ?? [];
                    const next = muted ? current.filter((item) => item !== prayer) : [...current, prayer];
                    updateSettings({ mutedPrayers: next });
                  }}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: muted }}
                  style={[styles.muteChip, { borderColor: muted ? colors.gold : colors.border, backgroundColor: muted ? "rgba(242,193,78,0.12)" : "transparent" }]}
                >
                  <MaterialIcons name={muted ? "notifications-off" : "notifications-active"} size={13} color={muted ? colors.gold : colors.muted} />
                  <Text style={[styles.muteChipText, { color: muted ? colors.gold : colors.muted }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {onOpenMushaf ? (
          <Pressable onPress={onOpenMushaf} style={({ pressed }) => [styles.panel, styles.panelRow, pressed && styles.pressed]}>
            <Text style={styles.panelTitle}>{t("المصحف", "Mushaf")}</Text>
            <View style={styles.panelValue}><Text style={styles.valueText}>{t("114 سورة · تفسير · استماع", "114 surahs · tafsir · listening")}</Text><MaterialIcons name="chevron-left" size={16} color={colors.muted} /></View>
          </Pressable>
        ) : null}

        {onOpenAdhanLibrary ? (
          <Pressable onPress={onOpenAdhanLibrary} style={({ pressed }) => [styles.panel, styles.panelRow, pressed && styles.pressed]}>
            <Text style={styles.panelTitle}>{t("مكتبة الأذان", "Adhan library")}</Text>
            <View style={styles.panelValue}><Text style={styles.valueText}>{t("اختار المؤذن واسمع قبل ما تحفظ", "Pick a muezzin and preview it")}</Text><MaterialIcons name="chevron-left" size={16} color={colors.muted} /></View>
          </Pressable>
        ) : null}

        {onOpenWidgetSettings ? (
          <Pressable onPress={onOpenWidgetSettings} style={({ pressed }) => [styles.panel, styles.panelRow, pressed && styles.pressed]}>
            <Text style={styles.panelTitle}>{t("إعدادات الويدجت", "Widget settings")}</Text>
            <View style={styles.panelValue}><Text style={styles.valueText}>{t("شكل ودجت الصلاة على الشاشة الرئيسية", "How the prayer widget looks on your home screen")}</Text><MaterialIcons name="chevron-left" size={16} color={colors.muted} /></View>
          </Pressable>
        ) : null}

        <Pressable onPress={() => setPlacePickerOpen(true)} style={({ pressed }) => [styles.panel, styles.panelRow, pressed && styles.pressed]}>
          <Text style={styles.panelTitle}>{t("المكان", "Place")}</Text>
          <View style={styles.panelValue}><Text style={styles.valueText}>{place ? (isArabic ? place.labelAr : place.labelEn) : "—"}</Text><Text style={styles.linkText}>{t("تغيير", "Change")}</Text></View>
        </Pressable>

        <View style={styles.panel}>
          <View style={styles.panelRow}>
            <Text style={styles.panelTitle}>{t("تنبيه قبل الأذان", "Reminder before the adhan")}</Text>
            <View style={styles.stepper}>
              <Pressable onPress={() => updateSettings({ reminderMinutesBefore: Math.max(0, (settings?.reminderMinutesBefore ?? 10) - 5) })} style={styles.stepBtn}><MaterialIcons name="remove" size={14} color={colors.ink} /></Pressable>
              <Text style={styles.stepValue}>{ltrNumber(settings?.reminderMinutesBefore ?? 10)} {t("د", "min")}</Text>
              <Pressable onPress={() => updateSettings({ reminderMinutesBefore: Math.min(60, (settings?.reminderMinutesBefore ?? 10) + 5) })} style={styles.stepBtn}><MaterialIcons name="add" size={14} color={colors.ink} /></Pressable>
            </View>
          </View>
          <View style={styles.panelRow}>
            <Text style={styles.panelTitle}>{t("التاريخ الهجري", "Hijri date")}</Text>
            <View style={styles.stepper}>
              <Pressable onPress={() => updateSettings({ hijriAdjustmentDays: Math.max(-2, (settings?.hijriAdjustmentDays ?? 0) - 1) })} style={styles.stepBtn}><MaterialIcons name="remove" size={14} color={colors.ink} /></Pressable>
              <Text style={styles.stepValue}>{(settings?.hijriAdjustmentDays ?? 0) > 0 ? "+" : ""}{settings?.hijriAdjustmentDays ?? 0}</Text>
              <Pressable onPress={() => updateSettings({ hijriAdjustmentDays: Math.min(2, (settings?.hijriAdjustmentDays ?? 0) + 1) })} style={styles.stepBtn}><MaterialIcons name="add" size={14} color={colors.ink} /></Pressable>
            </View>
          </View>
          <Text style={styles.panelNote}>{t("الحساب الفلكي ممكن يفرق يوم عن رؤية الهلال عندك — عدّله من هنا.", "The arithmetic calendar can differ a day from local sighting; adjust it here.")}</Text>
          <Text style={styles.panelNote}>{t(`طريقة الحساب: ${PRAYER_METHODS.find((item) => item.id === (settings?.methodId ?? "egypt"))?.[isArabic ? "ar" : "en"] ?? ""}`, `Method: ${PRAYER_METHODS.find((item) => item.id === (settings?.methodId ?? "egypt"))?.en ?? ""}`)}</Text>
        </View>
      </ScrollView>

      <Modal visible={adhanPickerOpen} transparent animationType="fade" onRequestClose={() => setAdhanPickerOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setAdhanPickerOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{t("صوت الأذان", "Adhan sound")}</Text>
            {ADHAN_SOUNDS.map((option) => (
              <Pressable key={option.id} onPress={() => { updateSettings({ adhanSound: option.id }); setAdhanPickerOpen(false); if (option.id !== "silent") void previewAdhan(option.id, settings?.adhanId ?? BUNDLED_ADHAN_ID); }} style={({ pressed }) => [styles.sheetRow, settings?.adhanSound === option.id && styles.sheetRowOn, pressed && styles.pressed]}>
                <Text style={styles.sheetText}>{isArabic ? option.ar : option.en}</Text>
                {settings?.adhanSound === option.id ? <MaterialIcons name="check" size={16} color={colors.cyan} /> : null}
              </Pressable>
            ))}
            <Text style={styles.sheetNote}>{t("الاختيار بيشتغل لما تكون فاتح التطبيق، وبيحترم وضع الصامت زي أي منبه.", "Plays while the app is open, and respects silent mode like any alarm.")}</Text>
          </View>
        </Pressable>
      </Modal>

      <Modal visible={placePickerOpen} transparent animationType="fade" onRequestClose={() => setPlacePickerOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setPlacePickerOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{t("المكان", "Place")}</Text>
            <Pressable onPress={() => { void useGps(); }} style={({ pressed }) => [styles.sheetRow, place?.source === "gps" && styles.sheetRowOn, pressed && styles.pressed]}>
              <Text style={styles.sheetText}>{t("مكاني الحالي (GPS)", "My current location (GPS)")}</Text>
              {place?.source === "gps" ? <MaterialIcons name="check" size={16} color={colors.cyan} /> : null}
            </Pressable>
            <ScrollView style={{ maxHeight: 320 }}>
              {PRAYER_PLACES.map((city) => (
                <Pressable key={city.id} onPress={() => { void chooseCity(city.id); }} style={({ pressed }) => [styles.sheetRow, settings?.placeId === city.id && settings?.preferGps === false && styles.sheetRowOn, pressed && styles.pressed]}>
                  <Text style={styles.sheetText}>{isArabic ? city.ar : city.en}</Text>
                  {settings?.placeId === city.id && settings?.preferGps === false ? <MaterialIcons name="check" size={16} color={colors.cyan} /> : null}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  muteChip: { flexDirection: "row-reverse", alignItems: "center", gap: 5, borderRadius: 999, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 7 },
  muteChipText: { fontSize: 12, fontWeight: "800" },
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 18, paddingBottom: 110, gap: 12 },
  head: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  title: { color: colors.ink, fontSize: 20, fontWeight: "900", textAlign: "right", writingDirection: "rtl" },
  hijri: { color: colors.emerald, fontSize: 14, marginTop: 2, textAlign: "right", writingDirection: "rtl" },
  placeTag: { flexDirection: "row-reverse", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: "rgba(45,212,191,0.12)", borderWidth: 1, borderColor: "rgba(45,212,191,0.3)" },
  placeTagText: { color: colors.emerald, fontSize: 10, fontWeight: "700" },
  warn: { flexDirection: "row-reverse", alignItems: "center", gap: 7, padding: 10, borderRadius: 12, backgroundColor: "rgba(242,193,78,0.12)", borderWidth: 1, borderColor: "rgba(242,193,78,0.35)" },
  warnText: { flex: 1, color: colors.gold, fontSize: 12, lineHeight: 17, textAlign: "right", writingDirection: "rtl" },
  heroCard: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 20, padding: 16, gap: 12 },
  heroRow: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  tinyMuted: { color: colors.muted, fontSize: 10 },
  heroTitle: { color: colors.ink, fontSize: 20, fontWeight: "900", marginTop: 3, textAlign: "right", writingDirection: "rtl" },
  heroTime: { color: colors.emerald, fontSize: 14, fontWeight: "700" },
  countdown: { color: colors.emerald, fontSize: 16, fontWeight: "900", marginTop: 2 },
  track: { height: 6, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.08)", overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4, backgroundColor: colors.cyan },
  tzNote: { color: colors.muted, fontSize: 10, marginTop: 8, marginHorizontal: 2 },
  list: { gap: 8 },
  row: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 13, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(45,212,191,0.12)" },
  rowNext: { backgroundColor: "rgba(45,212,191,0.12)", borderColor: "rgba(45,212,191,0.55)" },
  rowPast: { opacity: 0.6 },
  rowStart: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  check: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.4, borderColor: "rgba(45,212,191,0.45)", alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: colors.cyan, borderColor: colors.cyan },
  checkSpacer: { width: 20 },
  rowName: { color: colors.ink, fontSize: 14, fontWeight: "700", writingDirection: "rtl" },
  rowTime: { color: colors.ink, fontSize: 14, fontWeight: "700" },
  panel: { backgroundColor: colors.panel, borderWidth: 1, borderColor: "rgba(45,212,191,0.16)", borderRadius: 16, padding: 16, gap: 6 },
  panelRow: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 10 },
  panelTitle: { color: colors.ink, fontSize: 14, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  panelNote: { color: colors.muted, fontSize: 10, lineHeight: 16, textAlign: "right", writingDirection: "rtl" },
  panelValue: { flexDirection: "row-reverse", alignItems: "center", gap: 6 },
  valueText: { color: colors.emerald, fontSize: 12, fontWeight: "700" },
  linkText: { color: colors.cyan, fontSize: 12, fontWeight: "800" },
  compass: { width: 52, height: 52, borderRadius: 26, borderWidth: 1.4, borderColor: "rgba(45,212,191,0.45)", alignItems: "center", justifyContent: "center" },
  needle: { width: 2, height: 22, borderRadius: 2, backgroundColor: colors.cyan },
  stepper: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  stepBtn: { width: 26, height: 26, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.12)" },
  stepValue: { color: colors.ink, fontSize: 12, fontWeight: "800", minWidth: 46, textAlign: "center" },
  backdrop: { flex: 1, backgroundColor: "rgba(3,10,18,0.72)", justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.panel, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, paddingBottom: 26, gap: 8, borderWidth: 1, borderColor: colors.border },
  sheetTitle: { color: colors.ink, fontSize: 16, fontWeight: "900", textAlign: "right", writingDirection: "rtl", marginBottom: 4 },
  sheetRow: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(45,212,191,0.14)" },
  sheetRowOn: { borderColor: colors.cyan, backgroundColor: "rgba(45,212,191,0.10)" },
  sheetText: { color: colors.ink, fontSize: 14, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  sheetNote: { color: colors.muted, fontSize: 10, lineHeight: 16, textAlign: "right", writingDirection: "rtl", marginTop: 6 },
  pressed: { opacity: 0.8 },
});

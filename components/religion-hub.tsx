import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as Notifications from "expo-notifications";
import { useEffect, useMemo, useState } from "react";
import { AppState, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { getAndroidBackgroundReliabilityStatus, openAndroidBatteryOptimizationSettings, openAndroidExactAlarmSettings, type BackgroundReliabilityStatus } from "@/lib/android-background-reliability";
import { adhanCanSound, adhanStatusLine, getAdhanStatus, scheduleAdhanFromSettings } from "@/lib/adhan-alarms";
import { syncPrayerWidgetFromSettings } from "@/lib/prayer-widget";
import { ADHAN_CATALOG } from "@/lib/adhan-library";

import { findPrayerPlace, resolveDevicePlace, type ResolvedPlace } from "@/lib/prayer-location";
import { FastingView } from "@/components/fasting-view";
import { KhatmaView } from "@/components/khatma-view";
import { ZakatView } from "@/components/zakat-view";
import { muyassarFor } from "@/lib/tafsir-data";
import { loadPrayerLog, prayerLoggable, togglePrayerLogged } from "@/lib/prayer-log";
import { cityOffsetMinutes, computePrayerTimes, formatClock, formatCountdown, hijriDate, nextPrayer, PRAYER_LABELS, type PrayerKey } from "@/lib/prayer-times";
import { loadPrayerSettings, type PrayerSettings } from "@/lib/prayer-settings";
import type { AdhanStatus } from "@/modules/prayer-widget";
import { D } from "@/lib/design-tokens";

const C = {
  canvas: D.bgDeep, card: D.panel, raised: "#0A1A2C", cyan: D.accent, emerald: "#34D399",
  ink: D.ink, muted: D.muted, gold: D.gold, purple: D.purple, border: "rgba(255,255,255,0.06)",
};

const AYAHS: { text: string; ref: string; surah: number; ayah: number }[] = [
  { text: "﴿وَأَقِمِ الصَّلَاةَ لِذِكْرِي﴾", ref: "طه 14", surah: 20, ayah: 14 },
  { text: "﴿إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا﴾", ref: "النساء 103", surah: 4, ayah: 103 },
  { text: "﴿وَاسْتَعِينُوا بِالصَّبْرِ وَالصَّلَاةِ﴾", ref: "البقرة 45", surah: 2, ayah: 45 },
  { text: "﴿فَاذْكُرُونِي أَذْكُرْكُمْ﴾", ref: "البقرة 152", surah: 2, ayah: 152 },
  { text: "﴿وَمَن يَتَّقِ اللَّهَ يَجْعَل لَّهُ مَخْرَجًا﴾", ref: "الطلاق 2", surah: 65, ayah: 2 },
];

const ORDER: PrayerKey[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

type Props = {
  isArabic: boolean;
  scope: string;
  /** Every card here opens a real screen; a card with nowhere to go is not rendered. */
  onOpenMushaf: () => void;
  /** يفتح شيت التفسير أول ما الشاشة تظهر، لما التطبيق يتفتح من مسار مباشر. */
  openTafsir?: boolean;
  onOpenAdhan: () => void;
  onOpenQibla: () => void;
  onOpenWidget: () => void;
  onOpenAdhkar: () => void;
  onOpenDetails: () => void;
};

export function ReligionHub({ isArabic, scope, onOpenMushaf, onOpenAdhan, onOpenQibla, onOpenWidget, onOpenAdhkar, onOpenDetails, openTafsir }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [settings, setSettings] = useState<PrayerSettings | null>(null);
  const [place, setPlace] = useState<ResolvedPlace | null>(null);
  const [logged, setLogged] = useState<PrayerKey[]>([]);
  const [now, setNow] = useState(() => new Date());
  const [adhanStatus, setAdhanStatus] = useState<AdhanStatus | null>(null);
  const [reliability, setReliability] = useState<BackgroundReliabilityStatus | null>(null);
  const [notificationsDenied, setNotificationsDenied] = useState(false);

  useEffect(() => {
    let alive = true;
    void loadPrayerSettings(scope).then(async (loaded) => {
      if (!alive) return;
      setSettings(loaded);
      const city = findPrayerPlace(loaded.placeId);
      const fallback = findPrayerPlace("cairo");
      // Never leave the card empty while the GPS fix is still coming: show the saved city (or Cairo)
      // at once, then swap in the device's own place when the location actually resolves.
      const immediate = (city ? { latitude: city.latitude, longitude: city.longitude, labelAr: city.ar, labelEn: city.en, source: "city" as const } : null)
        ?? (fallback ? { latitude: fallback.latitude, longitude: fallback.longitude, labelAr: fallback.ar, labelEn: fallback.en, source: "city" as const } : null);
      if (!alive) return;
      setPlace(immediate);
      if (!loaded.preferGps) return;
      const device = await resolveDevicePlace(city).catch(() => null);
      if (!alive || !device) return;
      setPlace(device);
    });
    void loadPrayerLog(scope, new Date()).then((log) => { if (alive) setLogged(log); });
    return () => { alive = false; };
  }, [scope]);

  // The adhan has to fire with the app closed: re-plan the exact alarms every time the hub opens and
  // every time the user comes back from the system settings, then report what is actually armed.
  useEffect(() => {
    let alive = true;
    const sync = async () => {
      if (!settings || !place) return;
      // الويدجت بياخد المواقيت الحقيقية من هنا، مش من شاشة الإعدادات بس.
      void syncPrayerWidgetFromSettings(scope).catch(() => null);
      const [status, background, permission] = await Promise.all([
        scheduleAdhanFromSettings(scope, new Date(), isArabic).then((result) => result.status).catch(() => getAdhanStatus().catch(() => null)),
        getAndroidBackgroundReliabilityStatus().catch(() => null),
        Notifications.getPermissionsAsync().catch(() => null),
      ]);
      if (!alive) return;
      setAdhanStatus(status);
      setReliability(background);
      setNotificationsDenied(permission ? !permission.granted : false);
    };
    void sync();
    const subscription = AppState.addEventListener("change", (state) => { if (state === "active") void sync(); });
    return () => { alive = false; subscription.remove(); };
  }, [scope, settings, place, isArabic]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const times = useMemo(() => {
    if (!place || !settings) return null;
    return computePrayerTimes({ date: now, latitude: place.latitude, longitude: place.longitude, timeZoneOffsetMinutes: cityOffsetMinutes(settings.placeId, now), methodId: settings.methodId, asrShadowFactor: settings.madhhab === "hanafi" ? 2 : 1 });
  }, [now, place, settings]);

  // بعد العشاء مفيش صلاة النهاردة، فبنعرض فجر بكرة بدل ما الكارت يفضل فاضي.
  const upcoming = useMemo(() => {
    if (!times || !settings || !place) return null;
    const next = nextPrayer(times.times, now);
    if (next) return { key: next.key, at: next.at, tomorrow: false };
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const tomorrowTimes = computePrayerTimes({ date: tomorrow, latitude: place.latitude, longitude: place.longitude, timeZoneOffsetMinutes: cityOffsetMinutes(settings.placeId, tomorrow), methodId: settings.methodId, asrShadowFactor: settings.madhhab === "hanafi" ? 2 : 1 });
    const fajr = tomorrowTimes.times.fajr;
    return fajr ? { key: "fajr" as PrayerKey, at: fajr, tomorrow: true } : null;
  }, [now, place, settings, times]);
  const hijri = hijriDate(now, settings?.hijriAdjustmentDays ?? 0);
  const hijriLabel = isArabic ? hijri.textAr : hijri.text;
  const ayah = AYAHS[now.getDate() % AYAHS.length];
  const [tafsirOpen, setTafsirOpen] = useState(Boolean(openTafsir));
  const [tool, setTool] = useState<null | "zakat" | "khatma" | "fasting">(null);
  const loggedToday = ORDER;
  const doneCount = loggedToday.filter((key) => logged.includes(key)).length;

  const toggleLogged = (key: PrayerKey) => {
    void togglePrayerLogged(scope, new Date(), key).then((log) => setLogged(log));
  };

  const cards = [
    { id: "adhkar", title: t("الأذكار", "Adhkar"), note: t("صباح ومساء وبعد الصلاة · بعدّاد", "Morning, evening and after prayer · with counters"), icon: "auto-stories", onPress: onOpenAdhkar },
    { id: "mushaf", title: t("المصحف", "Mushaf"), note: t("114 سورة · تفسير · استماع", "114 surahs · tafsir · listening"), icon: "menu-book", color: C.cyan, onPress: onOpenMushaf },
    { id: "adhan", title: t("الأذان", "Adhan"), note: t(`${ADHAN_CATALOG.length} صوت · اختيار المؤذن`, `${ADHAN_CATALOG.length} voices · pick the muezzin`), icon: "notifications-active", color: C.gold, onPress: onOpenAdhan },
    { id: "qibla", title: t("القبلة", "Qibla"), note: t("بوصلة لايف مع اهتزاز", "Live compass with haptics"), icon: "explore", color: C.purple, onPress: onOpenQibla },
    { id: "widget", title: t("الويدجت", "Widget"), note: t("شكل ودجت الشاشة الرئيسية", "How the home-screen widget looks"), icon: "widgets", color: C.emerald, onPress: onOpenWidget },
    { id: "zakat", title: t("حاسبة الزكاة", "Zakat calculator"), note: t("2.5٪ على صافي اللي معاك — بالسعر اللي تكتبه", "2.5% of your net wealth at the price you enter"), icon: "calculate", color: C.gold, onPress: () => setTool("zakat") },
    { id: "khatma", title: t("ختمة القرآن", "Quran khatma"), note: t("صفحات في اليوم · تقدمك · هتخلص امتى", "Pages per day, progress and finish date"), icon: "auto-stories", color: C.cyan, onPress: () => setTool("khatma") },
    { id: "fasting", title: t("متابعة الصيام", "Fasting"), note: t("رمضان · تطوّع · والقضاء اللي عليك", "Ramadan, voluntary and make-up days"), icon: "nightlight-round", color: C.purple, onPress: () => setTool("fasting") },
  ];

  const goldRule = { height: 1, backgroundColor: "rgba(242,193,78,0.35)", width: 46, marginTop: 8 };

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: 120 }}>
      {/* الرأس: عنوان بخط الرقّاص، خط دهبي رفيع، وتاريخ هجري في شيب دهبي هادي */}
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        <Text style={{ color: C.ink, fontSize: 34, fontFamily: "Rakkas", lineHeight: 44 }}>{t("العبادة", "Worship")}</Text>
        <Text style={{ color: C.muted, fontSize: 11.5 }}>{t("صلاتك، مصحفك، أذانك، وقبلتك — كلهم في مكان واحد", "Your prayer, Mushaf, adhan and Qibla in one place")}</Text>
        <View style={goldRule} />
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 10, marginTop: 14 }}>
        <Pressable onPress={onOpenDetails} hitSlop={8}>
          <Text style={{ color: C.muted, fontSize: 11 }}>{place ? (isArabic ? place.labelAr : place.labelEn) : t("اختار المدينة", "Pick a city")}</Text>
        </Pressable>
        <View style={{ borderWidth: 1, borderColor: "rgba(242,193,78,0.35)", backgroundColor: "rgba(242,193,78,0.08)", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}>
          <Text style={{ color: C.gold, fontSize: 11, fontWeight: "700" }}>{hijriLabel}</Text>
        </View>
        {upcoming ? (
          <Text style={{ color: C.muted, fontSize: 11 }}>
            {t(`باقي على ${isArabic ? PRAYER_LABELS[upcoming.key].ar : PRAYER_LABELS[upcoming.key].en}`, `Left to ${PRAYER_LABELS[upcoming.key].en}`)}
          </Text>
        ) : null}
      </View>

      {/* كارت الصلاة: هو بطل الشاشة، الساعة الكبيرة دهبي */}
      <View style={{ marginTop: 12, borderRadius: 26, paddingVertical: 22, paddingHorizontal: 18, backgroundColor: C.card, borderWidth: 1, borderColor: "rgba(242,193,78,0.22)" }}>
        {upcoming ? (
          <>
            <Text style={{ color: C.gold, fontSize: 46, fontWeight: "800", textAlign: "center", letterSpacing: 1 }}>
              {formatCountdown(upcoming.at, now, isArabic).text}
            </Text>
            <Text style={{ color: C.ink, fontSize: 16, fontWeight: "700", textAlign: "center", marginTop: 6 }}>
              {isArabic ? PRAYER_LABELS[upcoming.key].ar : PRAYER_LABELS[upcoming.key].en}
              <Text style={{ color: C.muted, fontSize: 13 }}>{`  ·  ${formatClock(upcoming.at, isArabic)}`}</Text>
            </Text>
            {upcoming.tomorrow ? (
              <Text style={{ color: C.muted, fontSize: 10.5, textAlign: "center", marginTop: 2 }}>{t("فجر بكرة", "Tomorrow's Fajr")}</Text>
            ) : null}
          </>
        ) : (
          <Text style={{ color: C.muted, fontSize: 12.5, textAlign: "center", lineHeight: 21 }}>
            {t("بنجهّز المواقيت…", "Preparing the times…")}
          </Text>
        )}
        {times ? (
          <View style={{ flexDirection: "row", marginTop: 18, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.07)", paddingTop: 12 }}>
            {ORDER.map((key, index) => {
              const active = upcoming?.key === key;
              return (
                <View key={key} style={{ flex: 1, alignItems: "center", borderRightWidth: index === ORDER.length - 1 ? 0 : 1, borderRightColor: "rgba(255,255,255,0.05)" }}>
                  <Text style={{ color: active ? C.gold : C.muted, fontSize: 9.5, fontWeight: active ? "800" : "600" }}>{isArabic ? PRAYER_LABELS[key].ar : PRAYER_LABELS[key].en}</Text>
                  <Text style={{ color: active ? C.gold : C.ink, fontSize: 12.5, fontWeight: "700", marginTop: 4 }}>{formatClock(times.times[key], isArabic)}</Text>
                </View>
              );
            })}
          </View>
        ) : null}
        {adhanCanSound(settings) ? (
          <Text style={{ color: C.muted, fontSize: 10, marginTop: 12, textAlign: "center", writingDirection: isArabic ? "rtl" : "ltr" }}>{adhanStatusLine(adhanStatus, isArabic)}</Text>
        ) : null}
      </View>

      {adhanCanSound(settings) && Platform.OS === "android" && (reliability?.exactAlarmAllowed === false || notificationsDenied) ? (
        <View style={{ marginTop: 12, backgroundColor: "rgba(242,193,78,0.08)", borderWidth: 1, borderColor: "rgba(242,193,78,0.35)", borderRadius: 20, padding: 14, gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <MaterialIcons name="warning-amber" size={18} color={C.gold} />
            <Text style={{ color: C.gold, fontSize: 12.5, fontWeight: "800", flex: 1 }}>{t("الأذان الصوتي مش هيشتغل والتطبيق مقفول", "Adhan audio will not fire with the app closed")}</Text>
          </View>
          <Text style={{ color: C.ink, fontSize: 11.5, lineHeight: 19 }}>
            {reliability?.exactAlarmAllowed === false
              ? t("محتاج تفعّل «المنبهات والإشعارات الدقيقة» للتطبيق من إعدادات الموبايل.", "Turn on alarms & reminders for the app in the phone settings.")
              : t("محتاج تسمح بالإشعارات للتطبيق عشان الأذان يظهر.", "Allow notifications for the app so the adhan can show.")}
          </Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {reliability?.exactAlarmAllowed === false ? (
              <Pressable onPress={() => { void openAndroidExactAlarmSettings(); }} style={({ pressed }) => [{ flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 12, backgroundColor: "rgba(242,193,78,0.16)", borderWidth: 1, borderColor: "rgba(242,193,78,0.45)" }, pressed && { opacity: 0.75 }]}>
                <Text style={{ color: C.gold, fontSize: 12, fontWeight: "800" }}>{t("افتح الإعدادات", "Open settings")}</Text>
              </Pressable>
            ) : null}
            {reliability?.batteryOptimizationIgnored === false ? (
              <Pressable onPress={() => { void openAndroidBatteryOptimizationSettings(); }} style={({ pressed }) => [{ flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: C.border }, pressed && { opacity: 0.75 }]}>
                <Text style={{ color: C.ink, fontSize: 12, fontWeight: "800" }}>{t("شيل تقييد البطارية", "Lift battery limits")}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* الأقسام: صفوف واسعة بمسافات مريحة بدل شبكة كروت متلزقة */}
      <Text style={{ color: C.gold, fontSize: 12, fontWeight: "800", marginTop: 26, marginBottom: 10, textAlign: "right", letterSpacing: 0.5 }}>{t("أدواتك", "Your tools")}</Text>
      <View style={{ borderRadius: 22, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, overflow: "hidden" }}>
        {cards.map((card, index) => (
          <Pressable
            key={card.id}
            onPress={card.onPress}
            style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 16, paddingHorizontal: 16, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: "rgba(255,255,255,0.055)" }, pressed && { backgroundColor: "rgba(255,255,255,0.03)" }]}
          >
            <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: `${card.color}18`, borderWidth: 1, borderColor: `${card.color}33` }}>
              <MaterialIcons name={card.icon as never} size={19} color={card.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: "700" }}>{card.title}</Text>
              <Text style={{ color: C.muted, fontSize: 11, marginTop: 3 }}>{card.note}</Text>
            </View>
            <MaterialIcons name="chevron-left" size={18} color="rgba(242,193,78,0.65)" />
          </Pressable>
        ))}
      </View>

      <Text style={{ color: C.gold, fontSize: 12, fontWeight: "800", marginTop: 26, marginBottom: 10, textAlign: "right", letterSpacing: 0.5 }}>{t("متابعة", "Follow-up")}</Text>

      <View style={{ backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 22, padding: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(52,211,153,0.12)", borderWidth: 1, borderColor: "rgba(52,211,153,0.28)" }}>
            <MaterialIcons name="mosque" size={19} color={C.emerald} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.ink, fontSize: 14, fontWeight: "700" }}>{t("تسجيل صلوات النهاردة", "Log today's prayers")}</Text>
            <Text style={{ color: C.muted, fontSize: 10.5, marginTop: 3 }}>{t(`${doneCount} من 5 — دوس على الصلاة اللي صليتها`, `${doneCount} of 5 — tap a prayer you prayed`)}</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", gap: 7, marginTop: 14 }}>
          {loggedToday.map((key) => {
            const done = logged.includes(key);
            const canLog = prayerLoggable().includes(key);
            return (
              <Pressable key={key} disabled={!canLog} onPress={() => toggleLogged(key)} style={{ flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 13, backgroundColor: done ? "rgba(52,211,153,0.14)" : "rgba(255,255,255,0.035)", borderWidth: 1, borderColor: done ? "rgba(52,211,153,0.38)" : "rgba(255,255,255,0.05)", opacity: canLog ? 1 : 0.4 }}>
                <Text style={{ color: done ? C.emerald : C.ink, fontSize: 11.5, fontWeight: "700" }}>{isArabic ? PRAYER_LABELS[key].ar : PRAYER_LABELS[key].en}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Pressable onPress={onOpenDetails} style={({ pressed }) => [{ marginTop: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 22, padding: 16, flexDirection: "row", alignItems: "center", gap: 12 }, pressed && { opacity: 0.8 }]}>
        <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.12)", borderWidth: 1, borderColor: "rgba(45,212,191,0.28)" }}>
          <MaterialIcons name="schedule" size={19} color={C.cyan} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.ink, fontSize: 14, fontWeight: "700" }}>{t("المواقيت والإعدادات", "Times & settings")}</Text>
          <Text style={{ color: C.muted, fontSize: 10.5, marginTop: 3 }}>{t("طريقة الحساب · المكان · تنبيه قبل الأذان · صوت الأذان", "Method · place · reminder · adhan sound")}</Text>
        </View>
        <MaterialIcons name="chevron-left" size={18} color="rgba(242,193,78,0.65)" />
      </Pressable>

      {/* آية اليوم بخط المصحف، في إطار دهبي هادي */}
      <Pressable onPress={() => setTafsirOpen(true)} style={({ pressed }) => [{ marginTop: 16, backgroundColor: C.raised, borderWidth: 1, borderColor: "rgba(242,193,78,0.28)", borderRadius: 22, padding: 18, alignItems: "center", gap: 8 }, pressed && { opacity: 0.85 }]}>
        <Text style={{ color: C.gold, fontSize: 11, fontWeight: "800", letterSpacing: 1 }}>{t("آية اليوم", "Ayah of the day")}</Text>
        <Text style={{ color: C.ink, fontSize: 20, lineHeight: 38, textAlign: "center", fontFamily: "KFGQPC_Hafs" }}>{ayah.text}</Text>
        <Text style={{ color: C.muted, fontSize: 11 }}>{ayah.ref}</Text>
        <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 4, marginTop: 2 }}>
          <MaterialIcons name="menu-book" size={13} color={C.gold} />
          <Text style={{ color: C.gold, fontSize: 10.5, fontWeight: "700" }}>{t("اضغط للتفسير", "Tap for tafsir")}</Text>
        </View>
      </Pressable>

      <Modal transparent visible={tafsirOpen} animationType="fade" onRequestClose={() => setTafsirOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(2,8,16,0.65)", justifyContent: "center", padding: 22 }} onPress={() => setTafsirOpen(false)}>
          <Pressable onPress={() => undefined} style={{ backgroundColor: C.raised, borderRadius: 24, borderWidth: 1, borderColor: "rgba(242,193,78,0.35)", padding: 20, gap: 14 }}>
            <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ color: C.gold, fontSize: 12, fontWeight: "800" }}>{t("تفسير الآية", "Ayah tafsir")}</Text>
              <Pressable onPress={() => setTafsirOpen(false)} hitSlop={10}>
                <MaterialIcons name="close" size={18} color={C.muted} />
              </Pressable>
            </View>
            <Text style={{ color: C.ink, fontSize: 19, lineHeight: 34, textAlign: "center", fontFamily: "KFGQPC_Hafs" }}>{ayah.text}</Text>
            <Text style={{ color: C.muted, fontSize: 11, textAlign: "center" }}>{ayah.ref}</Text>
            <View style={{ height: 1, backgroundColor: "rgba(242,193,78,0.22)" }} />
            <ScrollView style={{ maxHeight: 260 }} showsVerticalScrollIndicator={false}>
              <Text style={{ color: C.ink, fontSize: 14, lineHeight: 26, textAlign: "right" }}>
                {muyassarFor(ayah.surah, ayah.ayah) || t("مفيش تفسير محفوظ للآية دي.", "No tafsir stored for this ayah.")}
              </Text>
            </ScrollView>
            <Text style={{ color: C.muted, fontSize: 10.5, textAlign: "right" }}>{t("المصدر: تفسير الميسر — مجمع الملك فهد لطباعة المصحف الشريف", "Source: Muyassar tafsir, King Fahd Quran Printing Complex")}</Text>
            <Pressable onPress={() => { setTafsirOpen(false); onOpenMushaf(); }} style={{ backgroundColor: C.gold, borderRadius: 14, paddingVertical: 11, alignItems: "center" }}>
              <Text style={{ color: D.bg, fontWeight: "800", fontSize: 13 }}>{t("افتح في المصحف", "Open in the mushaf")}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <ZakatView visible={tool === "zakat"} isArabic={isArabic} scope={scope} onClose={() => setTool(null)} />
      <KhatmaView visible={tool === "khatma"} isArabic={isArabic} scope={scope} onClose={() => setTool(null)} />
      <FastingView visible={tool === "fasting"} isArabic={isArabic} scope={scope} onClose={() => setTool(null)} />
    </ScrollView>
  );
}

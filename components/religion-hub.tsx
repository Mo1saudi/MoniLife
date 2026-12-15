import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as Notifications from "expo-notifications";
import { useEffect, useMemo, useState } from "react";
import { AppState, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { getAndroidBackgroundReliabilityStatus, openAndroidBatteryOptimizationSettings, openAndroidExactAlarmSettings, type BackgroundReliabilityStatus } from "@/lib/android-background-reliability";
import { adhanCanSound, adhanStatusLine, getAdhanStatus, scheduleAdhanFromSettings } from "@/lib/adhan-alarms";
import { syncPrayerWidgetFromSettings } from "@/lib/prayer-widget";

import { findPrayerPlace, resolveDevicePlace, type ResolvedPlace } from "@/lib/prayer-location";
import { loadPrayerLog, prayerLoggable, togglePrayerLogged } from "@/lib/prayer-log";
import { computePrayerTimes, formatClock, formatCountdown, hijriDate, nextPrayer, PRAYER_LABELS, type PrayerKey } from "@/lib/prayer-times";
import { loadPrayerSettings, type PrayerSettings } from "@/lib/prayer-settings";
import type { AdhanStatus } from "@/modules/prayer-widget";

const C = {
  canvas: "#050F1C", card: "#0D2033", raised: "#0A1A2C", cyan: "#2DD4BF", emerald: "#34D399",
  ink: "#EAF7F8", muted: "#7E96A8", gold: "#F2C14E", purple: "#B59CFF", border: "rgba(255,255,255,0.06)",
};

const AYAHS: { text: string; ref: string }[] = [
  { text: "﴿وَأَقِمِ الصَّلَاةَ لِذِكْرِي﴾", ref: "طه ١٤" },
  { text: "﴿إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا﴾", ref: "النساء ١٠٣" },
  { text: "﴿وَاسْتَعِينُوا بِالصَّبْرِ وَالصَّلَاةِ﴾", ref: "البقرة ٤٥" },
  { text: "﴿فَاذْكُرُونِي أَذْكُرْكُمْ﴾", ref: "البقرة ١٥٢" },
  { text: "﴿وَمَن يَتَّقِ اللَّهَ يَجْعَل لَّهُ مَخْرَجًا﴾", ref: "الطلاق ٢" },
];

const ORDER: PrayerKey[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

type Props = {
  isArabic: boolean;
  scope: string;
  /** Every card here opens a real screen; a card with nowhere to go is not rendered. */
  onOpenMushaf: () => void;
  onOpenAdhan: () => void;
  onOpenQibla: () => void;
  onOpenWidget: () => void;
  onOpenDetails: () => void;
};

export function ReligionHub({ isArabic, scope, onOpenMushaf, onOpenAdhan, onOpenQibla, onOpenWidget, onOpenDetails }: Props) {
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
      const resolved = loaded.preferGps ? await resolveDevicePlace(city) : city ? { latitude: city.latitude, longitude: city.longitude, labelAr: city.ar, labelEn: city.en, source: "city" as const } : null;
      if (!alive) return;
      setPlace(resolved);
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
    return computePrayerTimes({ date: now, latitude: place.latitude, longitude: place.longitude, timeZoneOffsetMinutes: -now.getTimezoneOffset(), methodId: settings.methodId, asrShadowFactor: settings.madhhab === "hanafi" ? 2 : 1 });
  }, [now, place, settings]);

  // بعد العشاء مفيش صلاة النهاردة، فبنعرض فجر بكرة بدل ما الكارت يفضل فاضي.
  const upcoming = useMemo(() => {
    if (!times || !settings || !place) return null;
    const next = nextPrayer(times.times, now);
    if (next) return { key: next.key, at: next.at, tomorrow: false };
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const tomorrowTimes = computePrayerTimes({ date: tomorrow, latitude: place.latitude, longitude: place.longitude, timeZoneOffsetMinutes: -tomorrow.getTimezoneOffset(), methodId: settings.methodId, asrShadowFactor: settings.madhhab === "hanafi" ? 2 : 1 });
    const fajr = tomorrowTimes.times.fajr;
    return fajr ? { key: "fajr" as PrayerKey, at: fajr, tomorrow: true } : null;
  }, [now, place, settings, times]);
  const hijri = hijriDate(now, settings?.hijriAdjustmentDays ?? 0);
  const hijriLabel = isArabic ? hijri.textAr : hijri.text;
  const ayah = AYAHS[now.getDate() % AYAHS.length];
  const loggedToday = ORDER;
  const doneCount = loggedToday.filter((key) => logged.includes(key)).length;

  const toggleLogged = (key: PrayerKey) => {
    void togglePrayerLogged(scope, new Date(), key).then((log) => setLogged(log));
  };

  const cards = [
    { id: "mushaf", title: t("المصحف", "Mushaf"), note: t("١١٤ سورة · تفسير · استماع", "114 surahs · tafsir · listening"), icon: "menu-book", color: C.cyan, onPress: onOpenMushaf },
    { id: "adhan", title: t("الأذان", "Adhan"), note: t("٥ أصوات · اختيار المؤذن", "5 voices · pick the muezzin"), icon: "notifications-active", color: C.gold, onPress: onOpenAdhan },
    { id: "qibla", title: t("القبلة", "Qibla"), note: t("بوصلة لايف مع اهتزاز", "Live compass with haptics"), icon: "explore", color: C.purple, onPress: onOpenQibla },
    { id: "widget", title: t("الودجت", "Widget"), note: t("شكل ودجت الشاشة الرئيسية", "How the home-screen widget looks"), icon: "widgets", color: C.emerald, onPress: onOpenWidget },
  ];

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 11 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View>
          <Text style={{ color: C.ink, fontSize: 24, fontWeight: "900" }}>{t("العبادة", "Worship")}</Text>
          <Text style={{ color: C.muted, fontSize: 11.5, marginTop: 3 }}>{t("صلاتك، مصحفك، أذانك، وقبلتك — كلهم في مكان واحد", "Your prayer, Mushaf, adhan and Qibla in one place")}</Text>
        </View>
        <View style={{ borderWidth: 1, borderColor: "rgba(45,212,191,0.35)", backgroundColor: "rgba(45,212,191,0.10)", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
          <Text style={{ color: C.cyan, fontSize: 11, fontWeight: "800" }}>{hijriLabel}</Text>
        </View>
      </View>

      <View style={{ borderRadius: 22, padding: 14, backgroundColor: C.card, borderWidth: 1, borderColor: "rgba(94,234,212,0.35)" }}>
        <Text style={{ color: C.muted, fontSize: 11 }}>{upcoming?.tomorrow ? t("الصلاة الجاية · فجر بكرة", "Next prayer · tomorrow's Fajr") : t("الصلاة الجاية", "Next prayer")}</Text>
        {upcoming ? (
          <>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10, marginTop: 5 }}>
              <Text style={{ color: C.ink, fontSize: 26, fontWeight: "900" }}>{isArabic ? PRAYER_LABELS[upcoming.key].ar : PRAYER_LABELS[upcoming.key].en}</Text>
              <Text style={{ color: C.emerald, fontSize: 13, fontWeight: "800" }}>{formatClock(upcoming.at, isArabic)}</Text>
            </View>
            <Text style={{ color: C.emerald, fontSize: 26, fontWeight: "900", marginTop: 2 }}>{formatCountdown(upcoming.at, now).text}</Text>
          </>
        ) : (
          <Text style={{ color: C.muted, fontSize: 12, marginTop: 6 }}>{t("محتاجين مكان عشان نحسب المواقيت — اختار مدينتك من «المواقيت والإعدادات».", "We need a place to compute the times — pick your city in times & settings.")}</Text>
        )}
        <View style={{ flexDirection: "row", gap: 6, marginTop: 12 }}>
          {times ? ORDER.map((key) => {
            const active = upcoming?.key === key;
            return (
              <View key={key} style={{ flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 12, backgroundColor: active ? "rgba(45,212,191,0.14)" : "rgba(255,255,255,0.04)", borderWidth: active ? 1 : 0, borderColor: "rgba(45,212,191,0.45)" }}>
                <Text style={{ color: C.muted, fontSize: 9.5 }}>{isArabic ? PRAYER_LABELS[key].ar : PRAYER_LABELS[key].en}</Text>
                <Text style={{ color: C.ink, fontSize: 12, fontWeight: "800", marginTop: 2 }}>{formatClock(times.times[key], isArabic)}</Text>
              </View>
            );
          }) : null}
        </View>
        {adhanCanSound(settings) ? (
          <Text style={{ color: C.muted, fontSize: 10, marginTop: 10, writingDirection: isArabic ? "rtl" : "ltr" }}>{adhanStatusLine(adhanStatus, isArabic)}</Text>
        ) : null}
      </View>

      {adhanCanSound(settings) && Platform.OS === "android" && (reliability?.exactAlarmAllowed === false || notificationsDenied) ? (
        <View style={{ backgroundColor: "rgba(242,193,78,0.10)", borderWidth: 1, borderColor: "rgba(242,193,78,0.45)", borderRadius: 16, padding: 12, gap: 8 }}>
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
              <Pressable onPress={() => { void openAndroidExactAlarmSettings(); }} style={({ pressed }) => [{ flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 12, backgroundColor: "rgba(242,193,78,0.18)", borderWidth: 1, borderColor: "rgba(242,193,78,0.5)" }, pressed && { opacity: 0.75 }]}>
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

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 9 }}>
        {cards.map((card) => (
          <Pressable key={card.id} onPress={card.onPress} style={({ pressed }) => [{ width: "48%", flexGrow: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 12 }, pressed && { opacity: 0.75 }]}>
            <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: `${card.color}22` }}>
              <MaterialIcons name={card.icon as never} size={18} color={card.color} />
            </View>
            <Text style={{ color: C.ink, fontSize: 13.5, fontWeight: "800", marginTop: 9 }}>{card.title}</Text>
            <Text style={{ color: C.muted, fontSize: 10.5, marginTop: 3, lineHeight: 16 }}>{card.note}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={{ color: C.muted, fontSize: 12, fontWeight: "800", marginTop: 4 }}>{t("متابعة", "Follow-up")}</Text>

      <View style={{ backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(52,211,153,0.14)" }}>
            <MaterialIcons name="mosque" size={18} color={C.emerald} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.ink, fontSize: 13, fontWeight: "800" }}>{t("تسجيل صلوات النهاردة", "Log today's prayers")}</Text>
            <Text style={{ color: C.muted, fontSize: 10.5, marginTop: 2 }}>{t(`${doneCount} من ٥ — دوس على الصلاة اللي صليتها`, `${doneCount} of 5 — tap a prayer you prayed`)}</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", gap: 6, marginTop: 10 }}>
          {loggedToday.map((key) => {
            const done = logged.includes(key);
            const canLog = prayerLoggable().includes(key);
            return (
              <Pressable key={key} disabled={!canLog} onPress={() => toggleLogged(key)} style={{ flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 12, backgroundColor: done ? "rgba(52,211,153,0.16)" : "rgba(255,255,255,0.04)", borderWidth: done ? 1 : 0, borderColor: "rgba(52,211,153,0.4)", opacity: canLog ? 1 : 0.45 }}>
                <Text style={{ color: done ? C.emerald : C.ink, fontSize: 11, fontWeight: "800" }}>{isArabic ? PRAYER_LABELS[key].ar : PRAYER_LABELS[key].en}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Pressable onPress={onOpenDetails} style={({ pressed }) => [{ backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 12, flexDirection: "row", alignItems: "center", gap: 10 }, pressed && { opacity: 0.75 }]}>
        <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.14)" }}>
          <MaterialIcons name="schedule" size={18} color={C.cyan} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.ink, fontSize: 13, fontWeight: "800" }}>{t("المواقيت والإعدادات", "Times & settings")}</Text>
          <Text style={{ color: C.muted, fontSize: 10.5, marginTop: 2 }}>{t("طريقة الحساب · المكان · تنبيه قبل الأذان · صوت الأذان", "Method · place · reminder · adhan sound")}</Text>
        </View>
        <MaterialIcons name="chevron-left" size={18} color={C.cyan} />
      </Pressable>

      <Pressable onPress={onOpenMushaf} style={({ pressed }) => [{ backgroundColor: C.raised, borderWidth: 1, borderColor: "rgba(45,212,191,0.28)", borderRadius: 16, padding: 12, flexDirection: "row", alignItems: "center", gap: 10 }, pressed && { opacity: 0.75 }]}>
        <View style={{ width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.14)" }}>
          <MaterialIcons name="menu-book" size={18} color={C.cyan} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.emerald, fontSize: 13, fontWeight: "800" }}>{t("آية اليوم", "Ayah of the day")}</Text>
          <Text style={{ color: C.ink, fontSize: 12, marginTop: 3, lineHeight: 22 }}>{ayah.text} — {ayah.ref}</Text>
        </View>
        <MaterialIcons name="chevron-left" size={18} color={C.cyan} />
      </Pressable>
    </ScrollView>
  );
}

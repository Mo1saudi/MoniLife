import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { usePrayerClock } from "@/hooks/use-prayer-clock";
import { arabicDigits, egyptOffsetMinutes, formatClock, formatCountdownWords, ltrNumber, PRAYER_LABELS, qiblaBearing, type PrayerKey } from "@/lib/prayer-times";
import { D } from "@/lib/design-tokens";

const colors = { card: D.panelAlt, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: "rgba(45,212,191,0.22)" };

const WEEKDAYS = [
  { ar: "الأحد", en: "Sunday" },
  { ar: "الاثنين", en: "Monday" },
  { ar: "الثلاثاء", en: "Tuesday" },
  { ar: "الأربعاء", en: "Wednesday" },
  { ar: "الخميس", en: "Thursday" },
  { ar: "الجمعة", en: "Friday" },
  { ar: "السبت", en: "Saturday" },
];

const SHOWN: PrayerKey[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

type Props = {
  isArabic: boolean;
  scope: string;
  tasks: { id: string; title: string; done: boolean }[];
  onToggleTask: (id: string) => void;
  onOpenPrayer: () => void;
  nextReminder?: { title: string; at: Date } | null;
};

/**
 * The Roofa-style card: the day in a decorative Arabic face, prayer times, the next-prayer
 * countdown, qibla, the hijri date and the next reminder, with real task rows you can tick from
 * here instead of a single picture.
 */
export function HomePrayerWidget({ isArabic, scope, tasks, onToggleTask, onOpenPrayer, nextReminder }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const { times, hijri, now, upcoming, place, logged } = usePrayerClock(scope);
  const weekday = WEEKDAYS[now.getDay()];
  const bearing = place ? Math.round(qiblaBearing(place.latitude, place.longitude)) : null;
  const gregorian = now.toLocaleDateString(isArabic ? "ar-EG-u-nu-latn" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  const open = tasks.filter((task) => !task.done).slice(0, 3);
  const loggedCount = logged.filter((item) => SHOWN.includes(item)).length;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.day}>{isArabic ? weekday.ar : weekday.en}</Text>
          <Text style={styles.date}>{isArabic ? `${hijri.textAr} | ${gregorian}` : `${hijri.text} | ${gregorian}`}</Text>
        </View>
        <Pressable onPress={onOpenPrayer} style={({ pressed }) => [styles.tag, pressed && styles.pressed]}>
          <MaterialIcons name="place" size={11} color={colors.emerald} />
          <Text style={styles.tagText}>{place ? (isArabic ? place.labelAr : place.labelEn) : t("المكان", "Place")}</Text>
        </Pressable>
      </View>

      <View style={styles.divider} />

      <View style={styles.times}>
        {SHOWN.map((key) => {
          const isNext = upcoming?.key === key;
          return (
            <View key={key} style={[styles.timeCell, isNext && styles.timeCellNext]}>
              <Text style={[styles.timeName, isNext && { color: colors.emerald }]}>{isArabic ? PRAYER_LABELS[key].ar : PRAYER_LABELS[key].en}</Text>
              <Text style={[styles.timeValue, isNext && { color: colors.emerald }]}>{formatClock(times?.[key] ?? null, isArabic)}</Text>
            </View>
          );
        })}
      </View>

      {place && egyptOffsetMinutes(now) !== -now.getTimezoneOffset() ? (
        <Text style={[styles.tzNote, { textAlign: isArabic ? "right" : "left" }]}>{t(`المواقيت بتوقيت ${place.labelAr}`, `Times are in ${place.labelEn} time`)}</Text>
      ) : null}

      <View style={styles.countdownRow}>
        <Text style={styles.countdownLabel}>{t("الصلاة الجاية", "Next prayer")} <Text style={styles.countdownName}>{upcoming ? (isArabic ? PRAYER_LABELS[upcoming.key].ar : PRAYER_LABELS[upcoming.key].en) : "—"}</Text></Text>
        <Text style={styles.countdownValue}>{upcoming ? formatCountdownWords(upcoming.at, now, isArabic) : "—"}</Text>
      </View>

      <View style={styles.metaRow}>
        <View style={styles.metaItem}><MaterialIcons name="explore" size={13} color={colors.cyan} /><Text style={styles.metaText}>{t("القبلة", "Qibla")} {bearing === null ? "—" : ltrNumber(`${arabicDigits(bearing)}°`)}</Text></View>
        <View style={[styles.metaItem, { flexShrink: 1 }]}><MaterialIcons name="alarm" size={13} color={colors.cyan} /><Text style={styles.metaText} numberOfLines={1}>{t("المنبه الجاي", "Next alarm")} {nextReminder ? `${nextReminder.title} · ${formatClock(nextReminder.at, isArabic)}` : t("مفيش", "None")}</Text></View>
      </View>

      <View style={styles.dotsRow}>
        <Text style={styles.metaText}>{t("صلوات النهاردة", "Today's prayers")}</Text>
        <View style={styles.dots}>
          {SHOWN.map((key) => <View key={key} style={[styles.dot, logged.includes(key) && styles.dotOn]} />)}
          <Text style={styles.dotsCount}>{t(`${arabicDigits(loggedCount)} من ${arabicDigits(SHOWN.length)}`, `${loggedCount}/${SHOWN.length}`)}</Text>
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.taskHead}>
        <Text style={styles.taskTitle}>{t("مهامك", "Your tasks")}</Text>
        <Text style={styles.metaText}>{open.length ? t(`${arabicDigits(open.length)} مستنية`, `${open.length} open`) : t("خلصت كل حاجة", "All clear")}</Text>
      </View>
      {open.length === 0 ? <Text style={styles.empty}>{t("مفيش مهام مفتوحة — دوس على «مهام» تضيف واحدة.", "No open tasks — add one from Tasks.")}</Text> : null}
      {open.map((task) => (
        <Pressable key={task.id} onPress={() => onToggleTask(task.id)} style={({ pressed }) => [styles.taskRow, pressed && styles.pressed]}>
          <View style={styles.check} />
          <Text style={styles.taskText} numberOfLines={1}>{task.title}</Text>
        </Pressable>
      ))}
      <Text style={styles.hint}>{t("دوس على أي مهمة تعلّمها من هنا على طول", "Tap a task to finish it right here")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 22, padding: 16, gap: 10 },
  head: { flexDirection: "row-reverse", alignItems: "flex-start", justifyContent: "space-between", gap: 10 },
  day: { fontFamily: "Cairo_700Bold", fontSize: 27, fontWeight: "normal", color: colors.ink, textAlign: "right", writingDirection: "rtl", lineHeight: 40 },
  date: { color: colors.muted, fontSize: 10, textAlign: "right", writingDirection: "rtl", marginTop: 2 },
  tag: { flexDirection: "row-reverse", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, backgroundColor: "rgba(45,212,191,0.12)", borderWidth: 1, borderColor: "rgba(45,212,191,0.3)" },
  tagText: { color: colors.emerald, fontSize: 9, fontWeight: "700" },
  divider: { height: 1, backgroundColor: "rgba(45,212,191,0.16)" },
  times: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  timeCell: { alignItems: "center", gap: 3, paddingHorizontal: 6, paddingVertical: 4, borderRadius: 10 },
  timeCellNext: { backgroundColor: "rgba(45,212,191,0.14)", borderWidth: 1, borderColor: "rgba(45,212,191,0.5)" },
  timeName: { color: colors.muted, fontSize: 9 },
  timeValue: { color: colors.ink, fontSize: 11, fontWeight: "700" },
  tzNote: { color: colors.muted, fontSize: 10, marginTop: 8 },
  countdownRow: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", backgroundColor: "rgba(45,212,191,0.07)", borderRadius: 13, paddingHorizontal: 12, paddingVertical: 9 },
  countdownLabel: { color: colors.ink, fontSize: 11 },
  countdownName: { color: colors.emerald, fontWeight: "800" },
  countdownValue: { color: colors.emerald, fontSize: 13, fontWeight: "900" },
  metaRow: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 10 },
  metaItem: { flexDirection: "row-reverse", alignItems: "center", gap: 5 },
  metaText: { color: colors.muted, fontSize: 9 },
  dotsRow: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  dots: { flexDirection: "row-reverse", alignItems: "center", gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.14)" },
  dotOn: { backgroundColor: colors.cyan },
  dotsCount: { color: colors.emerald, fontSize: 9, marginRight: 4 },
  taskHead: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  taskTitle: { color: colors.ink, fontSize: 12, fontWeight: "900" },
  taskRow: { flexDirection: "row-reverse", alignItems: "center", gap: 9 },
  check: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.4, borderColor: "rgba(45,212,191,0.45)" },
  taskText: { flex: 1, color: colors.ink, fontSize: 11, textAlign: "right", writingDirection: "rtl" },
  empty: { color: colors.muted, fontSize: 10, textAlign: "right", writingDirection: "rtl" },
  hint: { color: colors.muted, fontSize: 9, textAlign: "right", writingDirection: "rtl" },
  pressed: { opacity: 0.8 },
});

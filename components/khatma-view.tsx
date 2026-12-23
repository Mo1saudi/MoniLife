import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { ToolScreen, toolStyles as S } from "@/components/tool-screen";
import { buildKhatmaPlan, clampKhatmaDays, isoDate, khatmaProgress, khatmaSummaryAr, MAX_KHATMA_DAYS, MIN_KHATMA_DAYS, nextStreak, TOTAL_QURAN_PAGES } from "@/lib/khatma-plan";
import { cancelKhatmaReminders, scheduleKhatmaReminders } from "@/lib/khatma-reminders";
import { D } from "@/lib/design-tokens";

const KEY = (scope: string) => `omni-life:khatma:v2:${scope}`;
const REMINDER_HOUR = 20;

type Stored = {
  startDate: string;
  days: number;
  readPages: number;
  lastLogDate: string | null;
  streak: number;
  reminderOn: boolean;
};

const todayIso = () => isoDate(new Date());

const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

/** تاريخ مقروء بدل صيغة ISO. */
function friendlyDate(iso: string, isArabic: boolean) {
  const [year, month, day] = iso.split("-").map((part) => Number(part));
  if (!year || !month || !day) return iso;
  return isArabic ? `${day} ${AR_MONTHS[month - 1]} ${year}` : `${day} ${AR_MONTHS[month - 1].slice(0, 3)} ${year}`;
}

const EMPTY: Stored = { startDate: todayIso(), days: 30, readPages: 0, lastLogDate: null, streak: 0, reminderOn: false };

export function KhatmaView({ visible, isArabic, scope, onClose }: { visible: boolean; isArabic: boolean; scope: string; onClose: () => void }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [stored, setStored] = useState<Stored>(EMPTY);
  const [addText, setAddText] = useState("");

  useEffect(() => {
    if (!visible) return;
    void AsyncStorage.getItem(KEY(scope)).then((raw) => {
      if (!raw) {
        setStored({ ...EMPTY, startDate: todayIso() });
        return;
      }
      try {
        const parsed = JSON.parse(raw) as Partial<Stored>;
        setStored({
          startDate: parsed.startDate || todayIso(),
          days: clampKhatmaDays(Number(parsed.days)),
          readPages: Number.isFinite(Number(parsed.readPages)) ? Math.max(0, Math.min(TOTAL_QURAN_PAGES, Number(parsed.readPages))) : 0,
          lastLogDate: typeof parsed.lastLogDate === "string" ? parsed.lastLogDate : null,
          streak: Number.isFinite(Number(parsed.streak)) ? Math.max(0, Number(parsed.streak)) : 0,
          reminderOn: parsed.reminderOn === true,
        });
      } catch {
        setStored({ ...EMPTY, startDate: todayIso() });
      }
    });
  }, [scope, visible]);

  const persist = useCallback((next: Stored) => {
    setStored(next);
    void AsyncStorage.setItem(KEY(scope), JSON.stringify(next)).catch(() => null);
  }, [scope]);

  const plan = useMemo(() => buildKhatmaPlan(stored.startDate, stored.days), [stored.startDate, stored.days]);
  const progress = useMemo(() => khatmaProgress(plan, stored.readPages, todayIso()), [plan, stored.readPages]);

  const setDays = useCallback(
    (days: number) => {
      const safe = clampKhatmaDays(days);
      persist({ ...stored, days: safe, startDate: stored.readPages > 0 ? stored.startDate : todayIso() });
    },
    [persist, stored],
  );

  const logPages = useCallback(
    (raw: string) => {
      const value = Number(raw.replace(/[^\d]/g, ""));
      if (!Number.isFinite(value) || value <= 0) return;
      const today = todayIso();
      const readPages = Math.min(TOTAL_QURAN_PAGES, stored.readPages + value);
      const streak = nextStreak(stored.lastLogDate, today, stored.streak);
      const next: Stored = { ...stored, readPages, lastLogDate: today, streak };
      persist(next);
      setAddText("");
      if (next.reminderOn) {
        const nextPlan = buildKhatmaPlan(next.startDate, next.days);
        void scheduleKhatmaReminders(isArabic, nextPlan, khatmaProgress(nextPlan, next.readPages, today), REMINDER_HOUR).catch(() => null);
      }
    },
    [isArabic, persist, stored],
  );

  const toggleReminder = useCallback(() => {
    const next = { ...stored, reminderOn: !stored.reminderOn };
    persist(next);
    if (next.reminderOn) {
      void scheduleKhatmaReminders(isArabic, plan, progress, REMINDER_HOUR).catch(() => null);
    } else {
      void cancelKhatmaReminders().catch(() => null);
    }
  }, [isArabic, persist, plan, progress, stored]);

  return (
    <ToolScreen
      visible={visible}
      isArabic={isArabic}
      title={t("ختمة القرآن", "Quran khatma")}
      subtitle={t("اختار الختمة في كام يوم، وإحنا نحسب الورد والباقي.", "Pick how many days the khatma takes and we work out the rest.")}
      onClose={onClose}
    >
      <View style={S.card}>
        <Text style={S.label}>{t("الختمة في كام يوم", "Khatma length")}</Text>
        <View style={[S.row, { alignItems: "center", justifyContent: "space-between" }]}>
          <Pressable onPress={() => setDays(stored.days - 1)} style={S.chip} accessibilityLabel={t("أقل", "Fewer days")}>
            <Text style={S.chipText}>−</Text>
          </Pressable>
          <Text style={[S.value, { marginBottom: 0 }]}>{t(`${stored.days} يوم`, `${stored.days} days`)}</Text>
          <Pressable onPress={() => setDays(stored.days + 1)} style={S.chip} accessibilityLabel={t("أكتر", "More days")}>
            <Text style={S.chipText}>+</Text>
          </Pressable>
        </View>
        <Text style={S.hint}>
          {t(
            `من ${MIN_KHATMA_DAYS} لـ ${MAX_KHATMA_DAYS} يوم · وردك ${plan.dailyPages} صفحة في اليوم · هتخلص ${friendlyDate(progress.expectedEndDate, isArabic)}`,
            `${MIN_KHATMA_DAYS}–${MAX_KHATMA_DAYS} days · ${plan.dailyPages} pages a day · ends ${friendlyDate(progress.expectedEndDate, false)}`,
          )}
        </Text>
      </View>

      <View style={S.card}>
        <Text style={S.label}>{t("تقدمك", "Your progress")}</Text>
        <View style={{ height: 10, borderRadius: 999, backgroundColor: "#0A1A2C", overflow: "hidden", marginTop: 6 }}>
          <View style={{ width: `${Math.min(100, progress.percent)}%`, height: "100%", backgroundColor: D.accent }} />
        </View>
        <Text style={S.value}>{`${progress.percent}%`}</Text>
        <Text style={S.hint}>
          {t(
            `${progress.readPages} من ${TOTAL_QURAN_PAGES} صفحة · فاضل ${progress.remainingPages} · ${progress.daysLeft} يوم على آخر الختمة`,
            `${progress.readPages} of ${TOTAL_QURAN_PAGES} · ${progress.remainingPages} left · ${progress.daysLeft} days to the end`,
          )}
        </Text>
        <Text style={S.hint}>
          {t(
            `الستريك: ${stored.streak} ${stored.streak === 1 ? "يوم" : "أيام"} ورا بعض`,
            `Streak: ${stored.streak} ${stored.streak === 1 ? "day" : "days"}`,
          )}
        </Text>
        <Text style={S.hint}>{khatmaSummaryAr(progress, plan.dailyPages)}</Text>
      </View>

      <View style={S.card}>
        <Text style={S.label}>{t("ورد النهاردة", "Today's wird")}</Text>
        <Text style={S.value}>{t(`${progress.wirdToday} صفحة`, `${progress.wirdToday} pages`)}</Text>
        <TextInput
          value={addText}
          onChangeText={setAddText}
          keyboardType="number-pad"
          placeholder={t("كتب اللي قرأته النهاردة", "Pages you read today")}
          placeholderTextColor={D.mutedDeep}
          style={[S.input, { textAlign: isArabic ? "right" : "left" }]}
        />
        <Pressable onPress={() => logPages(addText)} style={S.ghost}>
          <Text style={S.ghostText}>{t("أضف لليوم", "Add today")}</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            setAddText("");
            persist({ ...EMPTY, startDate: todayIso(), days: stored.days, reminderOn: stored.reminderOn });
          }}
          style={S.ghost}
        >
          <Text style={S.ghostText}>{t("ابدأ ختمة جديدة من الأول", "Start a new khatma")}</Text>
        </Pressable>
      </View>

      <View style={S.card}>
        <Text style={S.label}>{t("إشعار الورد", "Wird reminder")}</Text>
        <Pressable onPress={toggleReminder} style={[S.chip, stored.reminderOn && S.chipActive]}>
          <Text style={[S.chipText, stored.reminderOn && S.chipTextActive]}>
            {stored.reminderOn ? t(`شغال · كل يوم ${REMINDER_HOUR}:00 م`, `On · daily at ${REMINDER_HOUR}:00`) : t("مقفول", "Off")}
          </Text>
        </Pressable>
        <Text style={S.hint}>{t("إشعار هادي بالورد اليومي، بيتظبط كل مرة تسجل قراءة.", "A quiet daily wird reminder, re-armed every time you log pages.")}</Text>
      </View>
    </ToolScreen>
  );
}

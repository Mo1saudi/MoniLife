import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { ToolScreen, toolStyles as S } from "@/components/tool-screen";
import { OMNI_LIFE_CALENDAR_NAME, buildCalendarSyncItems, type CalendarSyncItem, type SyncSourcePlan, type SyncSourceTask } from "@/lib/calendar-sync";
import { checkCalendarAccess, syncItemsToOmniLifeCalendar, type CalendarAccess } from "@/lib/device-calendar";
import { D } from "@/lib/design-tokens";

/**
 * «مزامنة الكالندر»: الشاشة بتحضّر البنود وتوضّح إن الكالندر اسمه OMNI LIFE.
 * مش بتطلب إذن الكالندر — الإذن بيتطلب بس لما محمد يوافق.
 */

type Props = {
  visible: boolean;
  isArabic: boolean;
  onClose: () => void;
  tasks: SyncSourceTask[];
  plans: SyncSourcePlan[];
};

export function CalendarSyncView({ visible, isArabic, onClose, tasks, plans }: Props) {
  const [access, setAccess] = useState<CalendarAccess>("denied");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const items: CalendarSyncItem[] = buildCalendarSyncItems({ tasks, plans, now: new Date() });

  useEffect(() => {
    if (!visible) return;
    setResult(null);
    void checkCalendarAccess().then(setAccess);
  }, [visible]);

  const runSync = async () => {
    setBusy(true);
    try {
      const outcome = await syncItemsToOmniLifeCalendar(items);
      setResult(outcome
        ? t(`اتكتب ${outcome.created} موعد في كالندر ${outcome.calendarTitle}.`, `${outcome.created} events written to the ${outcome.calendarTitle} calendar.`)
        : t("الإذن مش متاح، فمفيش حاجة اتكتبت.", "Permission is not available, so nothing was written."));
    } catch {
      setResult(t("المزامنة ما كملتش. جرّب تاني.", "The sync did not finish. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolScreen visible={visible} isArabic={isArabic} title={t("مزامنة الكالندر", "Calendar sync")} subtitle={t(`كالندر خاص اسمه ${OMNI_LIFE_CALENDAR_NAME}`, `A dedicated calendar called ${OMNI_LIFE_CALENDAR_NAME}`)} onClose={onClose}>
      <View style={S.card}>
        <Text style={{ color: D.ink, fontSize: 13, fontWeight: "900", textAlign: "right" }}>{t("إيه اللي هيتزامن", "What syncs")}</Text>
        <Text style={S.hint}>{t("المهام اللي ليها موعد، ومواعيد الأقساط — جوّه كالندر OMNI LIFE بس، مش في كالندر تاني.", "Tasks with a date and installment due dates, only inside the OMNI LIFE calendar, never another calendar.")}</Text>
      </View>

      <View style={S.card}>
        <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={S.hint}>{t("جاهز للمزامنة", "Ready to sync")}</Text>
          <Text style={{ color: D.accent, fontSize: 18, fontWeight: "900" }}>{items.length.toLocaleString("en-US")}</Text>
        </View>
        {items.slice(0, 6).map((item) => (
          <View key={item.key} style={{ flexDirection: "row-reverse", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.06)", paddingTop: 8, marginTop: 8 }}>
            <Text style={{ color: D.ink, fontSize: 12, fontWeight: "800", textAlign: "right", flex: 1 }} numberOfLines={1}>{item.title}</Text>
            <Text style={S.hint}>{item.startsAt.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "short" })}</Text>
          </View>
        ))}
        {items.length === 0 ? <Text style={S.hint}>{t("مفيش بنود ليها موعد دلوقتي.", "Nothing dated to sync right now.")}</Text> : null}
      </View>

      {access === "granted" ? (
        <View style={[S.card, { borderColor: "rgba(45,212,191,0.35)" }]}>
          <Text style={{ color: D.accent, fontSize: 12, fontWeight: "900", textAlign: "right" }}>{t("إذن الكالندر متاح على الجهاز.", "Calendar permission is available on this device.")}</Text>
        </View>
      ) : (
        <View style={[S.card, { borderColor: "rgba(242,193,78,0.35)" }]}>
          <Text style={{ color: D.gold, fontSize: 12, fontWeight: "900", textAlign: "right" }}>{t("الشاشة جاهزة، والإذن لسه مستني موافقتك.", "The screen is ready; the permission is waiting for your approval.")}</Text>
          <Text style={S.hint}>{t("مفيش أي طلب إذن من الشاشة دي، ومفيش حاجة بتتكتب في الكالندر قبل الموافقة.", "This screen never asks for permission, and nothing is written to the calendar before you agree.")}</Text>
        </View>
      )}

      <Pressable
        onPress={() => { if (access === "granted" && items.length > 0 && !busy) void runSync(); }}
        disabled={access !== "granted" || items.length === 0 || busy}
        accessibilityRole="button"
        accessibilityLabel={t("زامن دلوقتي", "Sync now")}
        style={({ pressed }) => [access === "granted" && items.length > 0 && !busy ? S.primary : S.ghost, pressed && { opacity: 0.8 }]}
      >
        <Text style={access === "granted" && items.length > 0 && !busy ? S.primaryText : S.ghostText}>{busy ? t("بيزامن…", "Syncing…") : t("زامن دلوقتي", "Sync now")}</Text>
      </Pressable>
      {result ? <Text style={S.hint}>{result}</Text> : null}
    </ToolScreen>
  );
}

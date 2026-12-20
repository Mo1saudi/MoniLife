import { useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { ToolScreen, toolStyles as S } from "@/components/tool-screen";
import {
  REMINDER_CHOICES,
  addPlan,
  loadInstallments,
  markInstallmentPaid,
  monthlyAmount,
  nextDueDate,
  remainingAmount,
  remainingCount,
  removePlan,
  saveInstallments,
  setReminderDays,
  summarizeInstallments,
  type InstallmentPlan,
  type InstallmentState,
} from "@/lib/installments";
import { syncInstallmentReminders } from "@/lib/installment-reminder-scheduler";
import { D } from "@/lib/design-tokens";

/**
 * «الأقساط»: كل جهة عليها قسط، المتبقي، والاستحقاق القادم — كله على الجهاز.
 */

const money = (value: number) => `${Math.round(value).toLocaleString("en-US")} ج.م`;
const monthName = (date: Date) => date.toLocaleDateString("ar-EG-u-nu-latn", { month: "long", day: "numeric" });

type Props = {
  visible: boolean;
  isArabic: boolean;
  onClose: () => void;
  /** بيتنادى لما يتسجل قسط مدفوع، عشان يتكتب مصروف في «الفلوس» تلقائيًا. */
  onRecordExpense?: (input: { title: string; amount: number; category: string }) => void;
};

export function InstallmentsView({ visible, isArabic, onClose, onRecordExpense }: Props) {
  const [state, setState] = useState<InstallmentState>({ plans: [], remindDaysBefore: 2 });
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [total, setTotal] = useState("");
  const [count, setCount] = useState("");
  const [dueDay, setDueDay] = useState("");
  const [paid, setPaid] = useState("");
  const scheduledIds = useRef<string[]>([]);

  useEffect(() => {
    if (!visible) return;
    void loadInstallments().then(setState);
  }, [visible]);

  const persist = (next: InstallmentState) => {
    setState(next);
    void saveInstallments(next);
    // تنبيه حقيقي قبل الخصم بعدد الأيام المختار.
    void syncInstallmentReminders(next, new Date(), isArabic, scheduledIds.current).then((result) => { scheduledIds.current = result.scheduled; });
  };

  const today = new Date();
  const summary = summarizeInstallments(state, today);
  const t = (ar: string, en: string) => (isArabic ? ar : en);

  const submit = () => {
    const totalAmount = Number(total.replace(/[^\d.]/g, ""));
    const countValue = Math.floor(Number(count.replace(/[^\d]/g, "")));
    const day = Math.floor(Number(dueDay.replace(/[^\d]/g, "")));
    const paidCount = Math.max(0, Math.floor(Number(paid.replace(/[^\d]/g, "")) || 0));
    if (!name.trim() || !totalAmount || !countValue || !day) return;
    const now = new Date();
    const plan: InstallmentPlan = {
      id: `inst-${Date.now()}`,
      name: name.trim(),
      totalAmount,
      count: countValue,
      paidCount: Math.min(paidCount, countValue),
      dueDay: Math.min(28, Math.max(1, day)),
      startMonth: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`,
    };
    persist(addPlan(state, plan));
    setName("");
    setTotal("");
    setCount("");
    setDueDay("");
    setPaid("");
    setAdding(false);
  };

  return (
    <ToolScreen visible={visible} isArabic={isArabic} title={t("الأقساط", "Installments")} subtitle={t("كل جهة، القسط الشهري، والمتبقي عليها", "Every plan, its monthly payment and what is left")} onClose={onClose}>
      <View style={S.card}>
        <Text style={S.label}>{t("إجمالي المتبقي", "Total left")}</Text>
        <Text style={S.value}>{money(summary.remaining)}</Text>
        <Text style={S.hint}>
          {summary.remainingCount > 0
            ? t(`${summary.remainingCount} قسط فاضل على ${summary.activePlans} جهة`, `${summary.remainingCount} payments left across ${summary.activePlans} plans`)
            : t("مفيش أقساط متبقية.", "Nothing left to pay.")}
        </Text>
        {summary.nextDue ? (
          <Text style={S.hint}>{t(`أقرب قسط: ${summary.nextDue.plan.name} — ${monthName(summary.nextDue.date)}`, `Next: ${summary.nextDue.plan.name} — ${monthName(summary.nextDue.date)}`)}</Text>
        ) : null}
      </View>

      <View style={S.card}>
        <Text style={S.label}>{t("التنبيه قبل الخصم", "Remind me before the charge")}</Text>
        <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 }}>
          {REMINDER_CHOICES.map((days) => (
            <Pressable key={days} onPress={() => persist(setReminderDays(state, days))} style={[S.chip, state.remindDaysBefore === days && S.chipActive]}>
              <Text style={[S.chipText, state.remindDaysBefore === days && S.chipTextActive]}>
                {days === 1 ? t("يوم", "1 day") : t(`${days} أيام`, `${days} days`)}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {state.plans.length === 0 ? <Text style={S.hint}>{t("مفيش أقساط مسجلة. ضيف أول جهة تحت.", "No plans yet. Add the first one below.")}</Text> : null}

      {state.plans.map((plan) => {
        const left = remainingCount(plan);
        const due = nextDueDate(plan, today);
        const progress = plan.count > 0 ? Math.min(100, Math.round((plan.paidCount / plan.count) * 100)) : 0;
        return (
          <View key={plan.id} style={S.card}>
            <View style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ color: D.ink, fontSize: 15, fontWeight: "900", textAlign: "right" }}>{plan.name}</Text>
              <Text style={{ color: D.gold, fontSize: 13, fontWeight: "900" }}>{money(remainingAmount(plan))}</Text>
            </View>
            <Text style={S.hint}>
              {t(`قسط شهري ${money(monthlyAmount(plan))} · يوم ${plan.dueDay}`, `${money(monthlyAmount(plan))} monthly · day ${plan.dueDay}`)}
            </Text>
            <View style={{ height: 7, borderRadius: 99, backgroundColor: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
              <View style={{ width: `${progress}%`, height: "100%", backgroundColor: D.accent }} />
            </View>
            <Text style={S.hint}>{t(`اتسدد ${plan.paidCount} من ${plan.count}${due && left > 0 ? ` · الجاي ${monthName(due)}` : ""}`, `${plan.paidCount} of ${plan.count} paid${due && left > 0 ? ` · next ${monthName(due)}` : ""}`)}</Text>
            <View style={{ flexDirection: "row-reverse", gap: 8 }}>
              {left > 0 ? (
                <Pressable style={[S.primary, { flex: 1 }]} onPress={() => { persist({ ...state, plans: state.plans.map((item) => (item.id === plan.id ? markInstallmentPaid(item) : item)) }); onRecordExpense?.({ title: t(`قسط ${plan.name}`, `${plan.name} installment`), amount: monthlyAmount(plan), category: t("أقساط", "Installments") }); }}>
                  <Text style={S.primaryText}>{t("سددت قسط", "Paid one")}</Text>
                </Pressable>
              ) : (
                <View style={[S.ghost, { flex: 1 }]}><Text style={S.ghostText}>{t("خلصت", "Finished")}</Text></View>
              )}
              <Pressable style={[S.ghost, { flex: 1 }]} onPress={() => persist(removePlan(state, plan.id))}>
                <Text style={S.ghostText}>{t("حذف", "Delete")}</Text>
              </Pressable>
            </View>
          </View>
        );
      })}

      {adding ? (
        <View style={S.card}>
          <Text style={S.label}>{t("جهة جديدة", "New plan")}</Text>
          <TextInput value={name} onChangeText={setName} placeholder={t("اسم الجهة (Mylo، Halan…)", "Name (Mylo, Halan…)")} placeholderTextColor={D.mutedDeep} style={[S.input, { textAlign: isArabic ? "right" : "left" }]} />
          <TextInput value={total} onChangeText={setTotal} keyboardType="decimal-pad" placeholder={t("المبلغ الكلي", "Total amount")} placeholderTextColor={D.mutedDeep} style={[S.input, { textAlign: isArabic ? "right" : "left" }]} />
          <TextInput value={count} onChangeText={setCount} keyboardType="number-pad" placeholder={t("عدد الأقساط", "Number of payments")} placeholderTextColor={D.mutedDeep} style={[S.input, { textAlign: isArabic ? "right" : "left" }]} />
          <TextInput value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" placeholder={t("يوم الخصم في الشهر", "Charge day of month")} placeholderTextColor={D.mutedDeep} style={[S.input, { textAlign: isArabic ? "right" : "left" }]} />
          <TextInput value={paid} onChangeText={setPaid} keyboardType="number-pad" placeholder={t("اتسدد كام قسط؟ (اختياري)", "Already paid? (optional)")} placeholderTextColor={D.mutedDeep} style={[S.input, { textAlign: isArabic ? "right" : "left" }]} />
          <Pressable style={S.primary} onPress={submit}><Text style={S.primaryText}>{t("أضف الجهة", "Add plan")}</Text></Pressable>
        </View>
      ) : (
        <Pressable style={S.primary} onPress={() => setAdding(true)}><Text style={S.primaryText}>{t("+ جهة جديدة", "+ New plan")}</Text></Pressable>
      )}
    </ToolScreen>
  );
}

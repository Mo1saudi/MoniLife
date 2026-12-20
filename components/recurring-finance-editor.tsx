import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { NativeDateTimePicker } from "@/components/native-date-time-picker";
import { RECURRING_FINANCE_REMINDER_FREQUENCIES, type RecurringFinanceReminderFrequency } from "@/lib/recurring-finance-rules";
import { D } from "@/lib/design-tokens";

export type RecurringFinanceKind = "installment" | "savings_circle" | "subscription";
export type { RecurringFinanceReminderFrequency } from "@/lib/recurring-finance-rules";
export type RecurringFinanceDraft = { title: string; amount: number; kind: RecurringFinanceKind; reminderFrequency: RecurringFinanceReminderFrequency; reminderAt: string; endsAt?: string; earlyReminderMinutes: number; months?: number };

const copy: Record<RecurringFinanceKind, { ar: string; en: string; icon: keyof typeof MaterialIcons.glyphMap }> = {
  installment: { ar: "قسط", en: "Installment", icon: "payments" },
  savings_circle: { ar: "جمعية", en: "Savings circle", icon: "groups" },
  subscription: { ar: "اشتراك", en: "Subscription", icon: "autorenew" },
};
const QUICK_EARLY_ALERTS = [0, 15, 60, 1440] as const;
const parseAmount = (value: string) => Number(value.replace(/[٠-٩]/g, (digit) => "٠١٢٣٤٥٦٧٨٩".indexOf(digit).toString()).replace(/[^0-9.]/g, ""));

export function RecurringFinanceEditor({ visible, isArabic, onClose, onSave, initialDraft }: { visible: boolean; isArabic: boolean; onClose: () => void; onSave: (draft: RecurringFinanceDraft) => void; initialDraft?: RecurringFinanceDraft | null }) {
  const [title, setTitle] = useState(""); const [amount, setAmount] = useState(""); const [kind, setKind] = useState<RecurringFinanceKind>("installment");
  const [reminderFrequency, setReminderFrequency] = useState<RecurringFinanceReminderFrequency>("monthly"); const [reminderAt, setReminderAt] = useState(() => new Date());
  const [months, setMonths] = useState(""); const [hasEndDate, setHasEndDate] = useState(false); const [endsAt, setEndsAt] = useState(() => new Date()); const [earlyReminderMinutes, setEarlyReminderMinutes] = useState("");
  const t = (ar: string, en: string) => isArabic ? ar : en;
  useEffect(() => {
    if (!visible) return;
    if (initialDraft) {
      setTitle(initialDraft.title); setAmount(String(initialDraft.amount)); setKind(initialDraft.kind); setReminderFrequency(initialDraft.reminderFrequency); setReminderAt(new Date(initialDraft.reminderAt));
      setHasEndDate(Boolean(initialDraft.endsAt)); setEndsAt(initialDraft.endsAt ? new Date(initialDraft.endsAt) : new Date());
      setEarlyReminderMinutes(initialDraft.earlyReminderMinutes ? String(initialDraft.earlyReminderMinutes) : ""); setMonths(initialDraft.months ? String(initialDraft.months) : "");
    } else {
      setTitle(""); setAmount(""); setKind("installment"); setReminderFrequency("monthly"); setReminderAt(new Date()); setHasEndDate(false); setEndsAt(new Date()); setEarlyReminderMinutes(""); setMonths("");
    }
  }, [visible, initialDraft]);
  const numericAmount = parseAmount(amount); const earlyMinutes = Math.max(0, Math.floor(Number(earlyReminderMinutes || "0"))); const endIsValid = !hasEndDate || endsAt.getTime() >= reminderAt.getTime(); const canSave = title.trim().length >= 2 && Number.isFinite(numericAmount) && numericAmount > 0 && Number.isFinite(earlyMinutes) && endIsValid;
  const quickLabel = (minutes: number) => minutes === 0 ? t("في الموعد", "At time") : minutes === 15 ? t("15 د", "15 min") : minutes === 60 ? t("ساعة", "1 hour") : t("يوم", "1 day");
  const save = () => { if (canSave) onSave({ title: title.trim(), amount: numericAmount, kind, reminderFrequency, reminderAt: reminderAt.toISOString(), endsAt: hasEndDate ? endsAt.toISOString() : undefined, earlyReminderMinutes: earlyMinutes, months: kind === "installment" && Number(months) > 0 ? Math.max(1, Math.floor(Number(months))) : undefined }); };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <View style={styles.icon}><MaterialIcons name={initialDraft ? "edit-notifications" : "add-card"} size={18} color={D.bg} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{initialDraft ? t("تعديل الالتزام والتذكير", "Edit commitment and reminder") : t("إضافة التزام مالي دوري", "Add recurring commitment")}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel={t("إغلاق", "Close")}><MaterialIcons name="close" size={18} color={D.muted} /></Pressable>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={styles.pairRow}>
              <TextInput value={title} onChangeText={setTitle} style={[styles.input, { flex: 1.25 }]} placeholder={t("اسم الالتزام، مثل: قسط هاتف", "Entry name, e.g. phone installment")} placeholderTextColor={D.muted} textAlign={isArabic ? "right" : "left"} maxLength={100} />
              <TextInput value={amount} onChangeText={setAmount} style={[styles.input, { flex: 1 }]} placeholder={t("المبلغ", "Amount")} placeholderTextColor={D.muted} keyboardType="decimal-pad" textAlign={isArabic ? "right" : "left"} />
            </View>

            <View style={styles.pairRow}>
              <View style={{ flex: 1.6 }}>
                <Text style={styles.label}>{t("النوع", "Type")}</Text>
                <View style={styles.row}>{(Object.keys(copy) as RecurringFinanceKind[]).map((item) => <Pressable key={item} onPress={() => setKind(item)} style={({ pressed }) => [styles.chip, kind === item && styles.active, pressed && styles.pressed]}><MaterialIcons name={copy[item].icon} size={14} color={kind === item ? D.accent : D.muted} /><Text style={[styles.chipText, kind === item && styles.chipTextActive]}>{isArabic ? copy[item].ar : copy[item].en}</Text></Pressable>)}</View>
              </View>
              {kind === "installment" ? (
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>{t("عدد الشهور", "Months")}</Text>
                  <TextInput value={months} onChangeText={setMonths} style={styles.input} placeholder="12" placeholderTextColor={D.muted} keyboardType="number-pad" textAlign={isArabic ? "right" : "left"} />
                </View>
              ) : null}
            </View>
            {kind === "installment" && months && Number(months) > 0 ? <Text style={styles.hint}>{t(`${numericAmount > 0 ? Math.round(numericAmount) : 0} ج.م شهريًا لمدة ${Math.floor(Number(months))} شهر`, `${numericAmount > 0 ? Math.round(numericAmount) : 0} EGP monthly for ${Math.floor(Number(months))} months`)}</Text> : null}

            <Text style={styles.label}>{t("تكرار التذكير", "Reminder cadence")}</Text>
            <View style={styles.row}>{RECURRING_FINANCE_REMINDER_FREQUENCIES.map((item) => <Pressable key={item} onPress={() => setReminderFrequency(item)} style={({ pressed }) => [styles.chip, styles.chipGrow, reminderFrequency === item && styles.active, pressed && styles.pressed]}><Text style={[styles.chipText, reminderFrequency === item && styles.chipTextActive]}>{item === "daily" ? t("يومي", "Daily") : item === "monthly" ? t("شهري", "Monthly") : t("سنوي", "Yearly")}</Text></Pressable>)}</View>

            <View style={styles.pairRow}>
              {reminderFrequency !== "daily" ? <View style={{ flex: 1 }}><NativeDateTimePicker label={reminderFrequency === "monthly" ? t("يوم التذكير", "Reminder day") : t("تاريخ التذكير", "Reminder date")} value={reminderAt} mode="date" onChange={setReminderAt} isArabic={isArabic} /></View> : null}
              <View style={{ flex: 1 }}><NativeDateTimePicker label={t("وقت التذكير", "Reminder time")} value={reminderAt} mode="time" onChange={setReminderAt} isArabic={isArabic} /></View>
            </View>

            <Text style={styles.label}>{t("تنبيه مبكر", "Early alert")}</Text>
            <View style={styles.row}>
              {QUICK_EARLY_ALERTS.map((minutes) => <Pressable key={minutes} onPress={() => setEarlyReminderMinutes(minutes ? String(minutes) : "")} style={({ pressed }) => [styles.chip, earlyMinutes === minutes && styles.active, pressed && styles.pressed]}><Text style={[styles.chipText, earlyMinutes === minutes && styles.chipTextActive]}>{quickLabel(minutes)}</Text></Pressable>)}
              <TextInput value={earlyReminderMinutes} onChangeText={setEarlyReminderMinutes} style={[styles.input, styles.inlineInput]} placeholder={t("دقائق مخصصة", "Custom min")} placeholderTextColor={D.muted} keyboardType="number-pad" textAlign={isArabic ? "right" : "left"} />
            </View>

            <View style={styles.pairRow}>
              <Pressable onPress={() => setHasEndDate((value) => !value)} style={({ pressed }) => [styles.chip, styles.chipGrow, hasEndDate && styles.active, pressed && styles.pressed]}><MaterialIcons name={hasEndDate ? "event-available" : "event"} size={15} color={hasEndDate ? D.accent : D.muted} /><Text style={[styles.chipText, hasEndDate && styles.chipTextActive]}>{hasEndDate ? t("تاريخ الانتهاء مفعّل", "End date on") : t("تحديد تاريخ انتهاء", "Set end date")}</Text></Pressable>
              {hasEndDate ? <View style={{ flex: 1 }}><NativeDateTimePicker label={t("ينتهي في", "Ends on")} value={endsAt} mode="date" minimumDate={reminderAt} onChange={setEndsAt} isArabic={isArabic} /></View> : null}
            </View>
            {!endIsValid ? <Text style={styles.error}>{t("يجب أن يكون تاريخ الانتهاء بعد أول موعد تذكير.", "The end date must be after the first reminder.")}</Text> : null}
          </ScrollView>

          <Pressable onPress={save} disabled={!canSave} style={({ pressed }) => [styles.save, (pressed || !canSave) && styles.disabled]} accessibilityRole="button">
            <MaterialIcons name="notifications-active" size={18} color={D.bg} />
            <Text style={styles.saveText}>{initialDraft ? t("حفظ التعديل وإعادة الجدولة", "Save and reschedule") : t("إضافة الالتزام وضبط التذكير", "Add entry and set reminder")}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(2,8,15,0.72)" },
  sheet: { maxHeight: "90%", paddingHorizontal: 14, paddingTop: 8, paddingBottom: 14, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: "#0E2438", borderWidth: 1, borderColor: "rgba(45,212,191,0.32)", gap: 8 },
  handle: { alignSelf: "center", width: 38, height: 4, borderRadius: 4, backgroundColor: "#2A4A63" },
  head: { flexDirection: "row-reverse", alignItems: "center", gap: 9 },
  icon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: D.accent },
  title: { color: D.ink, fontSize: 13.5, fontWeight: "900", textAlign: "right" },
  close: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  body: { flexGrow: 0 },
  bodyContent: { gap: 6, paddingBottom: 4 },
  pairRow: { flexDirection: "row-reverse", alignItems: "flex-end", gap: 8 },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 6, flexWrap: "wrap" },
  label: { color: D.muted, fontSize: 10, fontWeight: "800", textAlign: "right", marginTop: 2 },
  hint: { color: D.muted, fontSize: 9.5, textAlign: "right", lineHeight: 14 },
  input: { minHeight: 38, borderRadius: 10, borderWidth: 1, borderColor: "rgba(255,255,255,0.10)", backgroundColor: "#0B1F30", color: D.ink, paddingHorizontal: 10, fontSize: 12, paddingVertical: 0 },
  inlineInput: { flex: 1, minWidth: 78 },
  chip: { minHeight: 34, paddingHorizontal: 9, borderRadius: 9, borderWidth: 1, borderColor: "rgba(255,255,255,0.10)", backgroundColor: "#0B1F30", flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 4 },
  chipGrow: { flex: 1 },
  chipText: { color: D.muted, fontSize: 10.5, fontWeight: "800" },
  chipTextActive: { color: D.accent },
  active: { borderColor: D.accent, backgroundColor: "rgba(45,212,191,0.12)" },
  pressed: { opacity: 0.8 },
  error: { color: D.danger, fontSize: 10, textAlign: "right" },
  save: { minHeight: 46, borderRadius: 12, backgroundColor: D.accent, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 4 },
  saveText: { color: D.bg, fontSize: 12.5, fontWeight: "900" },
  disabled: { opacity: 0.45 },
});

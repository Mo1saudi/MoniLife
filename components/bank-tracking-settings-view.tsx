import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";
import { BANK_TEMPLATES } from "@/lib/bank-sms-templates";
import { hasBankNotificationAccess, openBankNotificationSettings, readAllowlist, writeAllowlist } from "@/lib/bank-notifications";
import { requestBankSmsPermission, type SmsPermissionStatus } from "@/lib/bank-sms-tracker";
import { notifyCapturedTransaction } from "@/lib/bank-transaction-notification";

const palette = { card: D.panelAlt, panel: D.panel, border: D.border, ink: D.ink, muted: D.muted, accent: D.accent, gold: D.gold, danger: D.danger };

/**
 * «إعدادات التتبع»: كل حاجة عن قراية رسايل وإشعارات البنوك في مكان واحد —
 * المفتاح الرئيسي، الصلاحيات، والبنوك اللي نقرا إشعاراتها. التتبع مقفول لحد ما المستخدم يفعّله.
 */
export function BankTrackingSettingsView({
  visible,
  isArabic,
  trackingEnabled,
  onToggleTracking,
  onClose,
}: {
  visible: boolean;
  isArabic: boolean;
  trackingEnabled: boolean;
  onToggleTracking: (enabled: boolean) => void;
  onClose: () => void;
}) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [smsStatus, setSmsStatus] = useState<SmsPermissionStatus | "unknown">("unknown");
  const [notificationsAllowed, setNotificationsAllowed] = useState<boolean | null>(null);
  const [allowlist, setAllowlist] = useState<string[]>([]);
  const [testSent, setTestSent] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    void hasBankNotificationAccess()
      .then((value) => alive && setNotificationsAllowed(value))
      .catch(() => alive && setNotificationsAllowed(false));
    void readAllowlist()
      .then((value) => alive && setAllowlist(value))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [visible]);

  const toggleBank = (id: string) => {
    const next = allowlist.includes(id) ? allowlist.filter((item) => item !== id) : [...allowlist, id];
    setAllowlist(next);
    void writeAllowlist(next).catch(() => undefined);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.head}>
            <View style={styles.icon}><MaterialIcons name="tune" size={20} color={palette.accent} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t("إعدادات التتبع", "Tracking settings")}</Text>
              <Text style={styles.subtitle}>{t("رسايل وإشعارات البنوك — كله على جهازك", "Bank messages — everything stays on your device")}</Text>
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("إغلاق", "Close")} style={styles.close}>
              <MaterialIcons name="close" size={20} color={palette.muted} />
            </Pressable>
          </View>

          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 12, paddingBottom: 6 }} showsVerticalScrollIndicator>
            <View style={styles.card}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{t("تتبع المصروفات", "Expense tracking")}</Text>
                  <Text style={styles.rowMeta}>{trackingEnabled ? t("مفتوح — بيقرا رسايل وإشعارات البنوك", "On — reading bank messages") : t("مقفول — مفيش أي قراية", "Off — nothing is read")}</Text>
                </View>
                <Switch value={trackingEnabled} onValueChange={onToggleTracking} accessibilityLabel={t("تشغيل التتبع", "Turn tracking on")} trackColor={{ false: palette.border, true: palette.accent }} thumbColor={palette.ink} />
              </View>
            </View>

            <Text style={styles.sectionLabel}>{t("اختبار", "Test")}</Text>
            <View style={styles.card}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{t("جرّب إشعار العملية", "Test the transaction notification")}</Text>
                  <Text style={styles.rowMeta}>{testSent ? t("اتبعت — بص على الإشعارات", "Sent — check your notifications") : t("بيبعت إشعار تجربة زي اللي بييجي بعد أي عملية بنكية", "Sends a sample of the notification you get after a bank transaction")}</Text>
                </View>
                <Pressable
                  onPress={() => {
                    void notifyCapturedTransaction({ id: "test", merchant: t("عملية تجربة", "Sample transaction"), amount: 145, categoryLabel: t("طعام ومشروبات", "Food & drinks"), isArabic })
                      .then((ok) => setTestSent(ok))
                      .catch(() => setTestSent(false));
                  }}
                  style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                >
                  <Text style={styles.actionText}>{t("ابعت", "Send")}</Text>
                </Pressable>
              </View>
            </View>

            <Text style={styles.sectionLabel}>{t("الصلاحيات", "Permissions")}</Text>
            <View style={styles.card}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{t("قراية رسايل البنك", "Read bank SMS")}</Text>
                  <Text style={styles.rowMeta}>
                    {smsStatus === "granted" ? t("مسموح", "Allowed") : smsStatus === "denied" ? t("مرفوض — التتبع مش هيشتغل", "Denied — tracking will not work") : t("محتاج موافقتك", "Needs your permission")}
                  </Text>
                </View>
                <Pressable
                  onPress={() => { void requestBankSmsPermission().then(setSmsStatus).catch(() => undefined); }}
                  style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                >
                  <Text style={styles.actionText}>{t("اسمح", "Allow")}</Text>
                </Pressable>
              </View>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{t("قراية إشعارات البنك", "Read bank notifications")}</Text>
                  <Text style={styles.rowMeta}>
                    {notificationsAllowed === null ? t("بنفحص…", "Checking…") : notificationsAllowed ? t("مفعّلة من إعدادات النظام", "Enabled in system settings") : t("مقفولة — تتفعّل من إعدادات النظام", "Off — enable it in system settings")}
                  </Text>
                </View>
                <Pressable onPress={() => { void openBankNotificationSettings().catch(() => undefined); }} style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]} accessibilityRole="button">
                  <Text style={styles.actionText}>{t("افتح", "Open")}</Text>
                </Pressable>
              </View>
            </View>

            <Text style={styles.sectionLabel}>{t("البنوك والمحافظ", "Banks and wallets")}</Text>
            <View style={styles.card}>
              {BANK_TEMPLATES.map((bank) => {
                const on = allowlist.length === 0 || allowlist.includes(bank.id);
                return (
                  <Pressable key={bank.id} onPress={() => toggleBank(bank.id)} style={({ pressed }) => [styles.bankRow, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={bank.label}>
                    <MaterialIcons name={on ? "check-circle" : "radio-button-unchecked"} size={17} color={on ? palette.accent : palette.muted} />
                    <Text style={[styles.bankLabel, on && styles.bankLabelOn]}>{bank.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.footnote}>{t("التحليل كله بيحصل على جهازك، ومفيش نص رسالة بيطلع من الموبايل.", "Everything is analysed on your device; no message text leaves the phone.")}</Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(3,10,18,0.80)", justifyContent: "flex-end" },
  sheet: { backgroundColor: palette.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, borderColor: palette.border, padding: 18, paddingBottom: 26, gap: 12, maxHeight: "88%" },
  head: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  icon: { width: 36, height: 36, borderRadius: 12, backgroundColor: "rgba(45,212,191,0.14)", alignItems: "center", justifyContent: "center" },
  title: { color: palette.ink, fontSize: 16, fontWeight: "900", textAlign: "right" },
  subtitle: { color: palette.muted, fontSize: 10.5, textAlign: "right", marginTop: 2 },
  close: { padding: 6 },
  card: { backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.border, borderRadius: 16, padding: 12, gap: 10 },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  rowTitle: { color: palette.ink, fontSize: 12.5, fontWeight: "900", textAlign: "right" },
  rowMeta: { color: palette.muted, fontSize: 10, textAlign: "right", marginTop: 2, lineHeight: 16 },
  actionBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: palette.accent },
  actionText: { color: palette.accent, fontSize: 10.5, fontWeight: "900" },
  sectionLabel: { color: palette.muted, fontSize: 10.5, fontWeight: "900", textAlign: "right" },
  bankRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingVertical: 5 },
  bankLabel: { color: palette.muted, fontSize: 11.5 },
  bankLabelOn: { color: palette.ink, fontWeight: "800" },
  footnote: { color: palette.muted, fontSize: 9.5, textAlign: "right", lineHeight: 15 },
  pressed: { opacity: 0.75 },
});

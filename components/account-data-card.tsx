import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";

const colors = { card: D.panelAlt, raised: D.panel, ink: D.ink, muted: D.muted, border: D.border, cyan: D.accent, coral: D.danger, canvas: D.bg };

type Props = {
  isArabic: boolean;
  email: string;
  busy: boolean;
  /** حسابات بكلمة سر بتطلب كلمة السر + DELETE. حسابات جوجل/تليجرام مالهاش كلمة سر، فبتطلب DELETE بس. */
  requiresPassword: boolean;
  lastBackupAt?: string | null;
  onBackupNow?: () => void;
  backupBusy?: boolean;
  onExportReport?: () => void;
  reportBusy?: boolean;
  onExport: () => void;
  onDelete: (pin: string | null) => Promise<boolean>;
};

/**
 * «بياناتي»: تصدير البيانات في ملف، وحذف الحساب من جوه التطبيق.
 *
 * الحذف بيتطلب كلمة السر (6 أرقام) وكتابة كلمة تأكيد، ومابيتمش من غيرهم. والحذف بيتم على السيرفر
 * من المسار الموجود أصلًا (`manualAuth.deleteAccount`)، وبعدها التطبيق بيمسح جلسته ويرجع للبداية.
 */
export function AccountDataCard({ isArabic, email, busy, requiresPassword, lastBackupAt, onBackupNow, backupBusy, onExportReport, reportBusy, onExport, onDelete }: Props) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);

  const ready = (!requiresPassword || pin.trim().length >= 6) && confirmation.trim().toUpperCase() === "DELETE";

  const submit = async () => {
    if (!ready || working) return;
    setWorking(true);
    setError("");
    const ok = await onDelete(requiresPassword ? pin.trim() : null);
    setWorking(false);
    if (!ok) setError(t("ماحصلش حذف. اتأكد من كلمة السر وجرب تاني.", "Nothing was deleted. Check the password and try again."));
  };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.icon}><MaterialIcons name="shield" size={19} color={colors.cyan} /></View>
        <View style={styles.copy}>
          <Text style={styles.title}>{t("بياناتي", "My data")}</Text>
          <Text style={styles.note}>{email || t("حساب محلي على الجهاز", "A local account on this device")}</Text>
        </View>
      </View>

      <View style={styles.backupBox}>
        <Text style={styles.backupTitle}>{t("النسخة الاحتياطية", "Backup")}</Text>
        <Text style={styles.backupBody}>
          {t("نسخة تلقائية كل أسبوع على حسابك على سيرفر OMNI LIFE — مجاني وبدون كارت، ونفس التخزين اللي التطبيق شغال عليه.", "An automatic copy every week on your OMNI LIFE account — free, no card, on the same storage the app already uses.")}
        </Text>
        <Text style={styles.backupMeta}>
          {lastBackupAt
            ? t(
                `آخر نسخة: ${new Date(lastBackupAt).toLocaleDateString("ar-EG-u-nu-latn")} · ${new Date(lastBackupAt).toLocaleTimeString("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit" })}`,
                `Last backup: ${new Date(lastBackupAt).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}`,
              )
            : t("لسه مفيش نسخة على الحساب", "No backup on the account yet")}
        </Text>
        {onBackupNow ? (
          <Pressable onPress={onBackupNow} disabled={backupBusy} style={({ pressed }) => [styles.secondary, (pressed || backupBusy) && styles.pressed]}>
            <MaterialIcons name="cloud-upload" size={17} color={colors.cyan} />
            <Text style={styles.secondaryText}>{backupBusy ? t("بياخد نسخة…", "Backing up…") : t("خد نسخة احتياطية الآن", "Back up now")}</Text>
          </Pressable>
        ) : null}
      </View>

      {onExportReport ? (
        <Pressable onPress={onExportReport} disabled={reportBusy} style={({ pressed }) => [styles.secondary, (pressed || reportBusy) && styles.pressed]}>
          <MaterialIcons name="picture-as-pdf" size={17} color={colors.cyan} />
          <Text style={styles.secondaryText}>{reportBusy ? t("بيتجهّز…", "Preparing…") : t("تقرير PDF عن كل حاجة", "PDF report")}</Text>
        </Pressable>
      ) : null}

      <Pressable onPress={onExport} disabled={busy} style={({ pressed }) => [styles.secondary, (pressed || busy) && styles.pressed]}>
        <MaterialIcons name="download" size={17} color={colors.cyan} />
        <Text style={styles.secondaryText}>{busy ? t("بيتصدّر…", "Exporting…") : t("صدّر بياناتي في ملف", "Export my data")}</Text>
      </Pressable>

      {open ? (
        <View style={styles.danger}>
          <Text style={styles.dangerTitle}>{t("حذف الحساب نهائيًا", "Delete the account permanently")}</Text>
          <Text style={styles.dangerBody}>{t("ده بيمسح حسابك وكل بياناتك من السيرفر ومن الجهاز، ومفيش رجوع فيه. لو عايز تحتفظ بنسخة، صدّر بياناتك الأول.", "This erases your account and all its data from the server and this device, and it cannot be undone. If you want a copy, export your data first.")}</Text>
          {requiresPassword ? <TextInput value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry maxLength={12} placeholder={t("كلمة السر (6 أرقام)", "Your password (6 digits)")} placeholderTextColor={colors.muted} style={[styles.input, { textAlign: isArabic ? "right" : "left" }]} /> : null}
          <TextInput value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" placeholder={t("اكتب DELETE للتأكيد", "Type DELETE to confirm")} placeholderTextColor={colors.muted} style={[styles.input, { textAlign: isArabic ? "right" : "left" }]} />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Pressable onPress={() => { void submit(); }} disabled={!ready || working} style={[styles.dangerButton, (!ready || working) && styles.disabled]}>
            <MaterialIcons name="delete-forever" size={17} color="#FFF4F4" />
            <Text style={styles.dangerButtonText}>{working ? t("بيتحذف…", "Deleting…") : t("احذف حسابي نهائيًا", "Delete my account permanently")}</Text>
          </Pressable>
          <Pressable onPress={() => { setOpen(false); setPin(""); setConfirmation(""); setError(""); }} style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}>
            <Text style={styles.cancelText}>{t("إلغاء", "Cancel")}</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={() => setOpen(true)} style={({ pressed }) => [styles.dangerLink, pressed && styles.pressed]}>
          <MaterialIcons name="delete-outline" size={17} color={colors.coral} />
          <Text style={styles.dangerLinkText}>{t("حذف حسابي", "Delete my account")}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.13)" },
  copy: { flex: 1, gap: 3 },
  title: { color: colors.ink, fontSize: 15, fontWeight: "900", textAlign: "right" },
  note: { color: colors.muted, fontSize: 12, textAlign: "right" },
  backupBox: { gap: 6, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.raised, padding: 12 },
  backupTitle: { color: colors.ink, fontSize: 13, fontWeight: "900", textAlign: "right" },
  backupBody: { color: "#D0DCE8", fontSize: 11.5, lineHeight: 19, textAlign: "right" },
  backupMeta: { color: colors.muted, fontSize: 11, textAlign: "right" },
  secondary: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingVertical: 12 },
  secondaryText: { color: colors.cyan, fontSize: 13.5, fontWeight: "800" },
  danger: { gap: 10, borderRadius: 16, borderWidth: 1, borderColor: "rgba(239,83,80,0.45)", backgroundColor: "rgba(239,83,80,0.07)", padding: 14 },
  dangerTitle: { color: colors.coral, fontSize: 14.5, fontWeight: "900", textAlign: "right" },
  dangerBody: { color: "#D0DCE8", fontSize: 12.5, lineHeight: 21, textAlign: "right" },
  input: { borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.raised, color: colors.ink, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14 },
  error: { color: colors.coral, fontSize: 12, textAlign: "right" },
  dangerButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.coral, borderRadius: 14, paddingVertical: 13 },
  dangerButtonText: { color: "#FFF4F4", fontSize: 13.5, fontWeight: "900" },
  cancel: { alignItems: "center", paddingVertical: 8 },
  cancelText: { color: colors.muted, fontSize: 13, fontWeight: "800" },
  dangerLink: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingVertical: 10 },
  dangerLinkText: { color: colors.coral, fontSize: 13, fontWeight: "800" },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
});

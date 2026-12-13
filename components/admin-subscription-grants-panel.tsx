import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { grantStatus, grantStatusLabels, grantTierLabels, validateGrantInput, type GrantStatus, type GrantTier } from "@/shared/promo-codes";

const colors = { card: "#0A1D32", canvas: "#08182B", cyan: "#2DD4BF", emerald: "#5EEAD4", ink: "#EAF7F8", muted: "#7E96A8", border: "#1C3B56", coral: "#EF5350", amber: "#F2C14E", purple: "#B59CFF" };

export type GrantListItem = { id: number; email: string; tier: GrantTier; durationDays: number | null; expiresAt: string | Date | null; revokedAt: string | Date | null; reason: string | null; createdAt: string | Date };

type Props = {
  isArabic: boolean;
  grants: GrantListItem[];
  isLoading: boolean;
  isError: boolean;
  isSaving: boolean;
  pendingId: number | null;
  onCreate: (input: { email: string; tier: GrantTier; durationDays: number | null; reason: string | null }) => Promise<boolean>;
  onRevoke: (id: number) => void;
};

export function AdminSubscriptionGrantsPanel({ isArabic, grants, isLoading, isError, isSaving, pendingId, onCreate, onRevoke }: Props) {
  const [email, setEmail] = useState("");
  const [tier, setTier] = useState<GrantTier>("pro");
  const [durationDays, setDurationDays] = useState("");
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const side = isArabic ? "right" : "left";
  const rowDir = isArabic ? "row-reverse" : "row";
  const alignment = isArabic ? "right" : "left";

  const submit = async () => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { setFormError(t("اكتب إيميل صحيح للعضو.", "Enter a valid member email.")); return; }
    const days = durationDays.trim() ? Number(durationDays.replace(/[^\d]/g, "")) : null;
    const checked = validateGrantInput({ tier, durationDays: days, reason });
    if (!checked.ok) { setFormError(checked.error); return; }
    setFormError(null);
    const saved = await onCreate({ email: email.trim().toLowerCase(), tier: checked.value.tier, durationDays: checked.value.durationDays, reason: checked.value.reason });
    if (saved) { setEmail(""); setDurationDays(""); setReason(""); }
  };

  return <View style={styles.panel}>
    <Text style={[styles.panelTitle, { textAlign: side }]}>{t("منح اشتراك استثنائي", "Grant an exceptional subscription")}</Text>
    <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder={t("إيميل العضو", "Member email")} placeholderTextColor={colors.muted} style={[styles.input, { textAlign: alignment }]} />
    <View style={[styles.typeRow, { flexDirection: rowDir }]}>
      {(["pro", "elite"] as const).map((kind) => <Pressable key={kind} accessibilityRole="button" accessibilityState={{ selected: tier === kind }} onPress={() => setTier(kind)} style={[styles.type, tier === kind && styles.typeActive]}><Text style={styles.typeText}>{isArabic ? grantTierLabels[kind].ar : grantTierLabels[kind].en}</Text></Pressable>)}
    </View>
    <TextInput value={durationDays} onChangeText={setDurationDays} keyboardType="number-pad" placeholder={t("المدة بالأيام، سيبه فاضي = إيليت بدون نهاية", "Days, leave empty for Elite without an end date")} placeholderTextColor={colors.muted} style={[styles.input, { textAlign: alignment }]} />
    <TextInput value={reason} onChangeText={setReason} placeholder={t("سبب المنح، اختياري", "Reason, optional")} placeholderTextColor={colors.muted} style={[styles.input, { textAlign: alignment }]} />
    {formError ? <Text style={styles.error}>{formError}</Text> : null}
    <Pressable disabled={isSaving} onPress={() => { void submit(); }} style={({ pressed }) => [styles.save, (pressed || isSaving) && styles.pressed]}><MaterialIcons name="card-giftcard" size={16} color={colors.canvas} /><Text style={styles.saveText}>{isSaving ? t("جارٍ المنح…", "Granting…") : t("منح الاشتراك", "Grant subscription")}</Text></Pressable>

    <Text style={[styles.panelTitle, { textAlign: side }]}>{t("الأعضاء اللي عندهم منح", "Members with a grant")}</Text>
    {isLoading ? <Text style={styles.empty}>{t("جارٍ تحميل المنح…", "Loading grants…")}</Text> : isError ? <Text style={styles.empty}>{t("تعذّر تحميل المنح.", "Could not load grants.")}</Text> : grants.length ? grants.slice(0, 20).map((item) => {
      const status: GrantStatus = grantStatus(item);
      const tone = status === "active" ? colors.emerald : status === "revoked" ? colors.coral : colors.muted;
      const end = item.expiresAt ? new Date(item.expiresAt).toLocaleDateString(isArabic ? "ar-EG" : "en-GB") : t("بدون نهاية", "no end date");
      return <View key={item.id} style={[styles.row, { flexDirection: rowDir }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.rowTitle, { textAlign: side }]}>{item.email}</Text>
          <Text style={[styles.meta, { textAlign: side }]}>{isArabic ? grantTierLabels[item.tier].ar : grantTierLabels[item.tier].en} · {end}{item.reason ? ` · ${item.reason}` : ""}</Text>
        </View>
        <Text style={[styles.status, { color: tone }]}>{isArabic ? grantStatusLabels[status].ar : grantStatusLabels[status].en}</Text>
        {status === "active" ? (confirmingId === item.id
          ? <View style={[styles.confirmRow, { flexDirection: rowDir }]}><Pressable onPress={() => setConfirmingId(null)} style={styles.cancel}><Text style={styles.cancelText}>{t("رجوع", "Back")}</Text></Pressable><Pressable disabled={pendingId === item.id} onPress={() => { setConfirmingId(null); onRevoke(item.id); }} style={styles.revoke}><Text style={styles.revokeText}>{t("تأكيد الإلغاء", "Confirm")}</Text></Pressable></View>
          : <Pressable accessibilityRole="button" onPress={() => setConfirmingId(item.id)} style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}><MaterialIcons name="block" size={16} color={colors.coral} /></Pressable>) : null}
      </View>;
    }) : <Text style={styles.empty}>{t("مفيش اشتراكات استثنائية دلوقتي.", "No exceptional subscriptions right now.")}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  panel: { gap: 9, padding: 13, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" },
  panelTitle: { color: colors.ink, fontSize: 13, fontWeight: "900", marginTop: 2 },
  input: { minHeight: 42, paddingHorizontal: 10, color: colors.ink, fontSize: 11, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: "#071522" },
  typeRow: { gap: 7 }, type: { flex: 1, minHeight: 34, alignItems: "center", justifyContent: "center", borderRadius: 9, borderWidth: 1, borderColor: colors.border }, typeActive: { backgroundColor: "rgba(181,156,255,0.16)", borderColor: "rgba(181,156,255,0.6)" }, typeText: { color: colors.ink, fontSize: 10, fontWeight: "800" },
  error: { color: colors.coral, fontSize: 10, textAlign: "right" },
  save: { minHeight: 40, borderRadius: 10, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, backgroundColor: colors.purple }, saveText: { color: colors.canvas, fontSize: 10, fontWeight: "900" },
  row: { minHeight: 50, alignItems: "center", gap: 8, padding: 9, borderRadius: 11, backgroundColor: "rgba(255,255,255,0.035)" },
  rowTitle: { color: colors.ink, fontSize: 11, fontWeight: "900" }, meta: { color: colors.muted, fontSize: 9, marginTop: 3 },
  status: { fontSize: 9, fontWeight: "900" },
  toggle: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(239,83,80,0.12)", borderWidth: 1, borderColor: "rgba(239,83,80,0.34)" },
  confirmRow: { gap: 6 }, cancel: { minHeight: 30, paddingHorizontal: 9, borderRadius: 8, justifyContent: "center", backgroundColor: "rgba(255,255,255,0.06)" }, cancelText: { color: colors.muted, fontSize: 9, fontWeight: "900" },
  revoke: { minHeight: 30, paddingHorizontal: 9, borderRadius: 8, justifyContent: "center", backgroundColor: colors.coral }, revokeText: { color: colors.ink, fontSize: 9, fontWeight: "900" },
  empty: { color: colors.muted, fontSize: 10, textAlign: "right" }, pressed: { opacity: 0.7 },
});

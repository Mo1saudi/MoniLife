import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { promoStatus, promoStatusLabels, validatePromoCodeInput, type PromoCodeLike, type PromoStatus } from "@/shared/promo-codes";
import { D } from "@/lib/design-tokens";

const colors = { card: D.panelAlt, canvas: D.bg, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: D.border, coral: D.danger, amber: D.gold };

export type PromoCodeListItem = PromoCodeLike & { id: number; maxUses: number | null; expiresAt: string | Date | null; uses: number };
export type PromoRedemptionItem = { id: number; code: string | null; email: string; discountEgp: number; createdAt: string | Date };

type Props = {
  isArabic: boolean;
  codes: PromoCodeListItem[];
  redemptions: PromoRedemptionItem[];
  isLoading: boolean;
  isError: boolean;
  isSaving: boolean;
  pendingId: number | null;
  onCreate: (input: { code: string; discountType: "percent" | "fixed"; discountValue: number; maxUses: number | null; expiresAt: string | null }) => Promise<boolean>;
  onSetActive: (id: number, active: boolean) => void;
};

export function AdminPromoCodesPanel({ isArabic, codes, redemptions, isLoading, isError, isSaving, pendingId, onCreate, onSetActive }: Props) {
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">("percent");
  const [discountValue, setDiscountValue] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const side = isArabic ? "right" : "left";
  const rowDir = isArabic ? "row-reverse" : "row";
  const alignment = isArabic ? "right" : "left";

  const submit = async () => {
    const expiresIso = expiresAt.trim() ? new Date(`${expiresAt.trim()}T23:59:59`).toISOString() : null;
    const checked = validatePromoCodeInput({ code, discountType, discountValue: Number(discountValue.replace(/[^\d]/g, "")), maxUses: maxUses.trim() ? Number(maxUses.replace(/[^\d]/g, "")) : null, expiresAt: expiresIso });
    if (!checked.ok) { setFormError(checked.error); return; }
    setFormError(null);
    const saved = await onCreate(checked.value);
    if (saved) { setCode(""); setDiscountValue(""); setMaxUses(""); setExpiresAt(""); }
  };

  return <View style={styles.panel}>
    <Text style={[styles.panelTitle, { textAlign: side }]}>{t("إنشاء كود خصم", "Create a discount code")}</Text>
    <TextInput value={code} onChangeText={setCode} autoCapitalize="characters" placeholder={t("الكود، مثال: EID25", "Code, e.g. EID25")} placeholderTextColor={colors.muted} style={[styles.input, { textAlign: alignment }]} />
    <View style={[styles.typeRow, { flexDirection: rowDir }]}>
      {(["percent", "fixed"] as const).map((kind) => <Pressable key={kind} accessibilityRole="button" accessibilityState={{ selected: discountType === kind }} onPress={() => setDiscountType(kind)} style={[styles.type, discountType === kind && styles.typeActive]}><Text style={styles.typeText}>{kind === "percent" ? t("نسبة %", "Percent %") : t("مبلغ ثابت", "Fixed amount")}</Text></Pressable>)}
    </View>
    <TextInput value={discountValue} onChangeText={setDiscountValue} keyboardType="number-pad" placeholder={discountType === "percent" ? t("النسبة من 1 لـ99", "Percent from 1 to 99") : t("المبلغ بالجنيه، أقل من 99", "Amount in EGP, below 99")} placeholderTextColor={colors.muted} style={[styles.input, { textAlign: alignment }]} />
    <TextInput value={maxUses} onChangeText={setMaxUses} keyboardType="number-pad" placeholder={t("عدد الاستخدامات، سيبه فاضي = غير محدود", "Max uses, leave empty for unlimited")} placeholderTextColor={colors.muted} style={[styles.input, { textAlign: alignment }]} />
    <TextInput value={expiresAt} onChangeText={setExpiresAt} placeholder={t("تاريخ الانتهاء YYYY-MM-DD، اختياري", "Expiry YYYY-MM-DD, optional")} placeholderTextColor={colors.muted} style={[styles.input, { textAlign: alignment }]} />
    {formError ? <Text style={styles.error}>{formError}</Text> : null}
    <Pressable disabled={isSaving} onPress={() => { void submit(); }} style={({ pressed }) => [styles.save, (pressed || isSaving) && styles.pressed]}><MaterialIcons name="add" size={16} color={colors.canvas} /><Text style={styles.saveText}>{isSaving ? t("جارٍ الحفظ…", "Saving…") : t("حفظ الكود", "Save code")}</Text></Pressable>

    <Text style={[styles.panelTitle, { textAlign: side }]}>{t("الأكواد وحالتها", "Codes and their status")}</Text>
    {isLoading ? <Text style={styles.empty}>{t("جارٍ تحميل الأكواد…", "Loading codes…")}</Text> : isError ? <Text style={styles.empty}>{t("تعذّر تحميل الأكواد.", "Could not load codes.")}</Text> : codes.length ? codes.map((item) => {
      const status: PromoStatus = promoStatus(item, item.uses);
      const tone = status === "active" ? colors.emerald : status === "disabled" ? colors.amber : colors.muted;
      const value = item.discountType === "percent" ? `${item.discountValue}%` : `${item.discountValue} ${t("ج.م", "EGP")}`;
      return <View key={item.id} style={[styles.row, { flexDirection: rowDir }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.rowTitle, { textAlign: side }]}>{item.code} · {value}</Text>
          <Text style={[styles.meta, { textAlign: side }]}>{t("استُخدم", "Used")} {item.uses}{item.maxUses ? ` / ${item.maxUses}` : ""}{item.expiresAt ? ` · ${t("ينتهي", "ends")} ${new Date(item.expiresAt).toLocaleDateString(isArabic ? "ar-EG-u-nu-latn" : "en-GB")}` : ` · ${t("بدون تاريخ انتهاء", "no expiry")}`}</Text>
        </View>
        <Text style={[styles.status, { color: tone }]}>{isArabic ? promoStatusLabels[status].ar : promoStatusLabels[status].en}</Text>
        <Pressable accessibilityRole="button" disabled={pendingId === item.id} onPress={() => onSetActive(item.id, !item.active)} style={({ pressed }) => [styles.toggle, (pressed || pendingId === item.id) && styles.pressed]}><MaterialIcons name={item.active ? "pause-circle-outline" : "play-circle-outline"} size={16} color={item.active ? colors.amber : colors.cyan} /></Pressable>
      </View>;
    }) : <Text style={styles.empty}>{t("مفيش أكواد لسه. أول كود تحفظه هيظهر هنا.", "No codes yet. The first code you save appears here.")}</Text>}

    <Text style={[styles.panelTitle, { textAlign: side }]}>{t("مين استخدم الأكواد", "Who used a code")}</Text>
    {redemptions.length ? redemptions.slice(0, 12).map((item) => <View key={item.id} style={[styles.row, { flexDirection: rowDir }]}><View style={{ flex: 1, minWidth: 0 }}><Text style={[styles.rowTitle, { textAlign: side }]}>{item.code ?? "—"}</Text><Text style={[styles.meta, { textAlign: side }]}>{item.email} · {new Date(item.createdAt).toLocaleDateString(isArabic ? "ar-EG-u-nu-latn" : "en-GB")}</Text></View><Text style={styles.discount}>−{item.discountEgp} {t("ج.م", "EGP")}</Text></View>) : <Text style={styles.empty}>{t("لسه محدش استخدم كود.", "Nobody has used a code yet.")}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  panel: { gap: 9, padding: 16, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" },
  panelTitle: { color: colors.ink, fontSize: 14, fontWeight: "900", marginTop: 2 },
  input: { minHeight: 42, paddingHorizontal: 10, color: colors.ink, fontSize: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: "#071522" },
  typeRow: { gap: 7 }, type: { flex: 1, minHeight: 34, alignItems: "center", justifyContent: "center", borderRadius: 9, borderWidth: 1, borderColor: colors.border }, typeActive: { backgroundColor: "rgba(45,212,191,0.14)", borderColor: "rgba(45,212,191,0.65)" }, typeText: { color: colors.ink, fontSize: 10, fontWeight: "800" },
  error: { color: colors.coral, fontSize: 10, textAlign: "right" },
  save: { minHeight: 40, borderRadius: 10, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, backgroundColor: colors.cyan }, saveText: { color: colors.canvas, fontSize: 10, fontWeight: "900" },
  row: { minHeight: 50, alignItems: "center", gap: 8, padding: 9, borderRadius: 11, backgroundColor: "rgba(255,255,255,0.035)" },
  rowTitle: { color: colors.ink, fontSize: 12, fontWeight: "900" }, meta: { color: colors.muted, fontSize: 10, marginTop: 3 },
  status: { fontSize: 10, fontWeight: "900" }, discount: { color: colors.emerald, fontSize: 10, fontWeight: "900" },
  toggle: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.10)", borderWidth: 1, borderColor: "rgba(45,212,191,0.24)" },
  empty: { color: colors.muted, fontSize: 10, textAlign: "right" }, pressed: { opacity: 0.7 },
});

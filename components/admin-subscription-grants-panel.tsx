import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { grantStatus, grantStatusLabels, grantTierLabels, validateGrantInput, type GrantStatus, type GrantTier } from "@/shared/promo-codes";
import { D } from "@/lib/design-tokens";

const colors = { card: D.panelAlt, canvas: D.bg, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: D.border, coral: D.danger, amber: D.gold, purple: D.purple };

export type GrantListItem = { id: number; email: string; tier: GrantTier; durationDays: number | null; expiresAt: string | Date | null; revokedAt: string | Date | null; reason: string | null; createdAt: string | Date };
export type MemberCandidate = { email: string; name: string };
export type GrantManyResult = { created: number; skipped: Array<{ email: string; reason: string }> };

type Props = {
  isArabic: boolean;
  grants: GrantListItem[];
  candidates: MemberCandidate[];
  isLoading: boolean;
  isError: boolean;
  isSaving: boolean;
  pendingId: number | null;
  onCreate: (input: { emails: string[]; tier: GrantTier; durationDays: number | null; reason: string | null }) => Promise<GrantManyResult | null>;
  onRevoke: (id: number) => void;
};

export function AdminSubscriptionGrantsPanel({ isArabic, grants, candidates, isLoading, isError, isSaving, pendingId, onCreate, onRevoke }: Props) {
  const [selected, setSelected] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [tier, setTier] = useState<GrantTier>("pro");
  const [durationDays, setDurationDays] = useState("");
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<GrantManyResult | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const side = isArabic ? "right" : "left";
  const rowDir = isArabic ? "row-reverse" : "row";
  const alignment = isArabic ? "right" : "left";

  const visibleCandidates = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const list = needle ? candidates.filter((item) => `${item.name} ${item.email}`.toLowerCase().includes(needle)) : candidates;
    return list.slice(0, 60);
  }, [candidates, search]);
  const nameFor = (email: string) => candidates.find((item) => item.email === email)?.name ?? email;
  const toggle = (email: string) => setSelected((current) => (current.includes(email) ? current.filter((item) => item !== email) : [...current, email]));

  const submit = async () => {
    if (!selected.length) { setFormError(t("اختار عضو واحد على الأقل من القائمة.", "Pick at least one member from the list.")); return; }
    const days = durationDays.trim() ? Number(durationDays.replace(/[^\d]/g, "")) : null;
    const checked = validateGrantInput({ tier, durationDays: days, reason });
    if (!checked.ok) { setFormError(checked.error); return; }
    setFormError(null);
    const outcome = await onCreate({ emails: selected, tier: checked.value.tier, durationDays: checked.value.durationDays, reason: checked.value.reason });
    if (outcome) {
      setResult(outcome);
      const granted = new Set(outcome.created ? selected : []);
      setSelected(granted.size ? [] : selected);
      if (outcome.created) { setDurationDays(""); setReason(""); }
    }
  };

  return <View style={styles.panel}>
    <Text style={[styles.panelTitle, { textAlign: side }]}>{t("منح اشتراك استثنائي", "Grant an exceptional subscription")}</Text>

    <Pressable accessibilityRole="button" onPress={() => setPickerOpen(true)} style={({ pressed }) => [styles.pickerButton, { flexDirection: rowDir }, pressed && styles.pressed]}>
      <MaterialIcons name="group-add" size={17} color={colors.purple} />
      <Text style={styles.pickerText}>{selected.length ? t(`${selected.length} عضو مختار · تعديل الاختيار`, `${selected.length} selected · change`) : t("اختار الأعضاء من القائمة", "Pick members from the list")}</Text>
      <MaterialIcons name="expand-more" size={18} color={colors.muted} />
    </Pressable>

    {selected.length ? <View style={[styles.chips, { flexDirection: rowDir }]}>{selected.map((email) => <Pressable key={email} onPress={() => toggle(email)} style={[styles.chip, { flexDirection: rowDir }]}><MaterialIcons name="close" size={12} color={colors.ink} /><Text numberOfLines={1} style={styles.chipText}>{nameFor(email)}</Text></Pressable>)}</View> : null}

    <View style={[styles.typeRow, { flexDirection: rowDir }]}>
      {(["pro", "elite"] as const).map((kind) => <Pressable key={kind} accessibilityRole="button" accessibilityState={{ selected: tier === kind }} onPress={() => setTier(kind)} style={[styles.type, tier === kind && styles.typeActive]}><Text style={styles.typeText}>{isArabic ? grantTierLabels[kind].ar : grantTierLabels[kind].en}</Text></Pressable>)}
    </View>
    <TextInput value={durationDays} onChangeText={setDurationDays} keyboardType="number-pad" placeholder={t("المدة بالأيام، سيبه فاضي = إيليت بدون نهاية", "Days, leave empty for Elite without an end date")} placeholderTextColor={colors.muted} style={[styles.input, { textAlign: alignment }]} />
    <TextInput value={reason} onChangeText={setReason} placeholder={t("سبب المنح، اختياري", "Reason, optional")} placeholderTextColor={colors.muted} style={[styles.input, { textAlign: alignment }]} />
    {formError ? <Text style={styles.error}>{formError}</Text> : null}
    <Pressable disabled={isSaving || !selected.length} onPress={() => { void submit(); }} style={({ pressed }) => [styles.save, (pressed || isSaving || !selected.length) && styles.pressed]}><MaterialIcons name="card-giftcard" size={16} color={colors.canvas} /><Text style={styles.saveText}>{isSaving ? t("جارٍ المنح…", "Granting…") : selected.length > 1 ? t(`منح الاشتراك لـ${selected.length} أعضاء`, `Grant ${selected.length} members`) : t("منح الاشتراك", "Grant subscription")}</Text></Pressable>

    {result ? <View style={styles.result}>
      {result.created ? <Text style={styles.resultOk}>{t(`تم منح الاشتراك لـ${result.created} عضو، واتبعته إشعار لكل واحد فيهم.`, `Granted to ${result.created} member(s); each one was notified.`)}</Text> : null}
      {result.skipped.map((item) => <Text key={item.email} style={styles.resultSkip}>{item.email} · {item.reason}</Text>)}
    </View> : null}

    <Text style={[styles.panelTitle, { textAlign: side }]}>{t("الأعضاء اللي عندهم منح", "Members with a grant")}</Text>
    {isLoading ? <Text style={styles.empty}>{t("جارٍ تحميل المنح…", "Loading grants…")}</Text> : isError ? <Text style={styles.empty}>{t("تعذّر تحميل المنح.", "Could not load grants.")}</Text> : grants.length ? grants.slice(0, 20).map((item) => {
      const status: GrantStatus = grantStatus(item);
      const tone = status === "active" ? colors.emerald : status === "revoked" ? colors.coral : colors.muted;
      const end = item.expiresAt ? new Date(item.expiresAt).toLocaleDateString(isArabic ? "ar-EG-u-nu-latn" : "en-GB") : t("بدون نهاية", "no end date");
      return <View key={item.id} style={[styles.row, { flexDirection: rowDir }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.rowTitle, { textAlign: side }]}>{item.email}</Text>
          <Text style={[styles.meta, { textAlign: side }]}>{isArabic ? grantTierLabels[item.tier]?.ar ?? item.tier : grantTierLabels[item.tier]?.en ?? item.tier} · {end}{item.reason ? ` · ${item.reason}` : ""}</Text>
        </View>
        <Text style={[styles.status, { color: tone }]}>{isArabic ? grantStatusLabels[status].ar : grantStatusLabels[status].en}</Text>
        {status === "active" ? (confirmingId === item.id
          ? <View style={[styles.confirmRow, { flexDirection: rowDir }]}><Pressable onPress={() => setConfirmingId(null)} style={styles.cancel}><Text style={styles.cancelText}>{t("رجوع", "Back")}</Text></Pressable><Pressable disabled={pendingId === item.id} onPress={() => { setConfirmingId(null); onRevoke(item.id); }} style={styles.revoke}><Text style={styles.revokeText}>{t("تأكيد الإلغاء", "Confirm")}</Text></Pressable></View>
          : <Pressable accessibilityRole="button" onPress={() => setConfirmingId(item.id)} style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}><MaterialIcons name="block" size={16} color={colors.coral} /></Pressable>) : null}
      </View>;
    }) : <Text style={styles.empty}>{t("مفيش اشتراكات استثنائية دلوقتي.", "No exceptional subscriptions right now.")}</Text>}

    <Modal transparent visible={pickerOpen} animationType="slide" onRequestClose={() => setPickerOpen(false)}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalSheet}>
          <View style={[styles.modalHead, { flexDirection: rowDir }]}>
            <Text style={styles.modalTitle}>{t("اختار الأعضاء", "Pick members")}</Text>
            <Pressable accessibilityRole="button" onPress={() => setPickerOpen(false)} style={styles.modalClose}><MaterialIcons name="close" size={18} color={colors.ink} /></Pressable>
          </View>
          <TextInput value={search} onChangeText={setSearch} placeholder={t("ابحث بالاسم أو الإيميل", "Search by name or email")} placeholderTextColor={colors.muted} style={[styles.input, { textAlign: alignment }]} />
          <Text style={[styles.meta, { textAlign: side }]}>{t(`${selected.length} مختار · ${visibleCandidates.length} ظاهر`, `${selected.length} selected · ${visibleCandidates.length} shown`)}</Text>
          <ScrollView style={styles.modalList} keyboardShouldPersistTaps="handled">
            {visibleCandidates.length ? visibleCandidates.map((item) => {
              const checked = selected.includes(item.email);
              return <Pressable key={item.email} accessibilityRole="button" accessibilityState={{ selected: checked }} onPress={() => toggle(item.email)} style={[styles.candidate, { flexDirection: rowDir }, checked && styles.candidateActive]}>
                <View style={[styles.check, checked && styles.checked]}>{checked ? <MaterialIcons name="check" size={14} color={colors.canvas} /> : null}</View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.candidateName, { textAlign: side }]}>{item.name}</Text>
                  {item.name !== item.email ? <Text style={[styles.meta, { textAlign: side }]}>{item.email}</Text> : null}
                </View>
              </Pressable>;
            }) : <Text style={styles.empty}>{t("مفيش عضو مطابق للبحث.", "No matching member.")}</Text>}
          </ScrollView>
          <Pressable accessibilityRole="button" onPress={() => setPickerOpen(false)} style={styles.done}><Text style={styles.doneText}>{t("تم", "Done")}</Text></Pressable>
        </View>
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  panel: { gap: 9, padding: 16, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)" },
  panelTitle: { color: colors.ink, fontSize: 14, fontWeight: "900", marginTop: 2 },
  input: { minHeight: 42, paddingHorizontal: 10, color: colors.ink, fontSize: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: "#071522" },
  pickerButton: { minHeight: 44, alignItems: "center", gap: 8, paddingHorizontal: 11, borderRadius: 11, borderWidth: 1, borderColor: "rgba(181,156,255,0.45)", backgroundColor: "rgba(181,156,255,0.10)" },
  pickerText: { flex: 1, color: colors.ink, fontSize: 12, fontWeight: "800", textAlign: "right" },
  chips: { flexWrap: "wrap", gap: 6 },
  chip: { maxWidth: "100%", alignItems: "center", gap: 4, paddingVertical: 5, paddingHorizontal: 8, borderRadius: 999, backgroundColor: "rgba(45,212,191,0.14)", borderWidth: 1, borderColor: "rgba(45,212,191,0.34)" },
  chipText: { color: colors.ink, fontSize: 10, fontWeight: "800", maxWidth: 190 },
  typeRow: { gap: 7 }, type: { flex: 1, minHeight: 34, alignItems: "center", justifyContent: "center", borderRadius: 9, borderWidth: 1, borderColor: colors.border }, typeActive: { backgroundColor: "rgba(181,156,255,0.16)", borderColor: "rgba(181,156,255,0.6)" }, typeText: { color: colors.ink, fontSize: 10, fontWeight: "800" },
  error: { color: colors.coral, fontSize: 10, textAlign: "right" },
  save: { minHeight: 40, borderRadius: 10, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, backgroundColor: colors.purple }, saveText: { color: colors.canvas, fontSize: 10, fontWeight: "900" },
  result: { gap: 4, padding: 9, borderRadius: 10, backgroundColor: "rgba(7,17,31,0.55)" },
  resultOk: { color: colors.emerald, fontSize: 10, fontWeight: "800", textAlign: "right" },
  resultSkip: { color: colors.amber, fontSize: 10, textAlign: "right" },
  row: { minHeight: 50, alignItems: "center", gap: 8, padding: 9, borderRadius: 11, backgroundColor: "rgba(255,255,255,0.035)" },
  rowTitle: { color: colors.ink, fontSize: 12, fontWeight: "900" }, meta: { color: colors.muted, fontSize: 10, marginTop: 3 },
  status: { fontSize: 10, fontWeight: "900" },
  toggle: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(239,83,80,0.12)", borderWidth: 1, borderColor: "rgba(239,83,80,0.34)" },
  confirmRow: { gap: 6 }, cancel: { minHeight: 30, paddingHorizontal: 9, borderRadius: 8, justifyContent: "center", backgroundColor: "rgba(255,255,255,0.06)" }, cancelText: { color: colors.muted, fontSize: 10, fontWeight: "900" },
  revoke: { minHeight: 30, paddingHorizontal: 9, borderRadius: 8, justifyContent: "center", backgroundColor: colors.coral }, revokeText: { color: colors.ink, fontSize: 10, fontWeight: "900" },
  empty: { color: colors.muted, fontSize: 10, textAlign: "right" }, pressed: { opacity: 0.7 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(4,10,18,0.72)", justifyContent: "flex-end" },
  modalSheet: { gap: 9, padding: 14, paddingBottom: 22, borderTopLeftRadius: 18, borderTopRightRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, maxHeight: "82%" },
  modalHead: { alignItems: "center", justifyContent: "space-between" }, modalTitle: { color: colors.ink, fontSize: 14, fontWeight: "900" },
  modalClose: { width: 30, height: 30, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.06)" },
  modalList: { maxHeight: 330 },
  candidate: { minHeight: 48, alignItems: "center", gap: 9, padding: 9, borderRadius: 10, backgroundColor: "rgba(255,255,255,0.035)", borderWidth: 1, borderColor: "transparent", marginBottom: 6 },
  candidateActive: { borderColor: "rgba(45,212,191,0.5)", backgroundColor: "rgba(45,212,191,0.09)" },
  candidateName: { color: colors.ink, fontSize: 12, fontWeight: "800" },
  check: { width: 22, height: 22, borderRadius: 7, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.muted }, checked: { borderColor: colors.cyan, backgroundColor: colors.cyan },
  done: { minHeight: 40, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.cyan }, doneText: { color: colors.canvas, fontSize: 12, fontWeight: "900" },
});

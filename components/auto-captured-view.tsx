import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";
import { getBankSmsCategoryLabel, type BankSmsCategory } from "@/lib/bank-sms-parser";

const palette = { card: D.panelAlt, panel: D.panel, border: D.border, ink: D.ink, muted: D.muted, accent: D.accent, gold: D.gold, danger: D.danger, canvas: D.bgDeep };

/** العملية زي ما جت من رسالة بنك أو إشعار، قبل أي تعديل من المستخدم. */
export type CapturedEntry = {
  id: string;
  title: string;
  amount: number;
  category: string;
  recordedAt?: string;
  source?: "manual" | "sms" | "notification";
  bank?: string;
  accountLast4?: string;
  transactionDirection?: "expense" | "income";
  flow?: string;
};

const CATEGORIES: BankSmsCategory[] = ["food", "transport", "utilities", "shopping", "health", "education", "entertainment", "cash", "transfer"];

const FLOW_LABEL: Record<string, { ar: string; en: string }> = {
  purchase: { ar: "شراء", en: "Purchase" },
  "own-transfer": { ar: "تحويل بين حساباتك", en: "Between your accounts" },
  refund: { ar: "مرتجع", en: "Refund" },
  fee: { ar: "مصاريف بنك", en: "Bank fee" },
  atm: { ar: "سحب كاش", en: "ATM cash" },
};

/**
 * «عمليات جت لوحدها»: كل عملية اتسجلت من رسالة بنك أو إشعار، بمصدرها، وزرار تصحيح التصنيف.
 * التصحيح بيتعلم منه التطبيق المرة الجاية.
 */
export function AutoCapturedView({
  visible,
  isArabic,
  entries,
  onClose,
  onCorrect,
  onOpenSettings,
}: {
  visible: boolean;
  isArabic: boolean;
  entries: CapturedEntry[];
  onClose: () => void;
  onCorrect: (id: string, category: BankSmsCategory) => void;
  onOpenSettings?: () => void;
}) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [editing, setEditing] = useState<string | null>(null);

  const rows = useMemo(
    () => (Array.isArray(entries) ? entries : []).filter((entry) => entry && (entry.source === "sms" || entry.source === "notification")),
    [entries],
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.head}>
            <View style={styles.icon}><MaterialIcons name="auto-awesome" size={20} color={palette.accent} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t("عمليات جت لوحدها", "Captured for you")}</Text>
              <Text style={styles.subtitle}>{t(`${rows.length} عملية من رسايل وإشعارات البنوك`, `${rows.length} entries from bank messages`)}</Text>
            </View>
            {onOpenSettings ? (
              <Pressable onPress={onOpenSettings} accessibilityRole="button" accessibilityLabel={t("إعدادات التتبع", "Tracking settings")} style={styles.close}>
                <MaterialIcons name="tune" size={19} color={palette.accent} />
              </Pressable>
            ) : null}
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("إغلاق", "Close")} style={styles.close}>
              <MaterialIcons name="close" size={20} color={palette.muted} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: 10 }} showsVerticalScrollIndicator={false}>
            {rows.length === 0 ? (
              <View style={styles.empty}>
                <MaterialIcons name="inbox" size={22} color={palette.muted} />
                <Text style={styles.emptyText}>{t("مفيش عمليات اتسجلت لوحدها لحد دلوقتي.", "Nothing has been captured automatically yet.")}</Text>
              </View>
            ) : null}

            {rows.map((entry) => {
              const income = entry.transactionDirection === "income";
              const flow = entry.flow && entry.flow !== "purchase" ? FLOW_LABEL[entry.flow] ?? null : null;
              const open = editing === entry.id;
              return (
                <View key={entry.id} style={styles.row}>
                  <View style={styles.rowHead}>
                    <View style={[styles.amountPill, income && styles.amountPillIncome]}>
                      <Text style={[styles.amount, income && styles.amountIncome]}>
                        {income ? "+" : "−"}{Math.round(Number.isFinite(entry.amount) ? entry.amount : 0).toLocaleString("ar-EG-u-nu-latn")}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{entry.title || t("عملية بنكية", "Bank transaction")}</Text>
                      <Text style={styles.rowMeta}>
                        {[entry.bank, entry.accountLast4 ? `••${entry.accountLast4}` : null].filter(Boolean).join(" · ") || t("بنك", "Bank")}
                        {entry.recordedAt ? ` · ${new Date(entry.recordedAt).toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "short" })}` : ""}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.badges}>
                    <View style={styles.badge}>
                      <MaterialIcons name={entry.source === "sms" ? "sms" : "notifications"} size={12} color={palette.accent} />
                      <Text style={styles.badgeText}>{entry.source === "sms" ? t("رسالة بنك", "Bank SMS") : t("إشعار بنك", "Bank notification")}</Text>
                    </View>
                    {flow ? <View style={styles.badgeWarn}><Text style={styles.badgeWarnText}>{isArabic ? flow.ar : flow.en}</Text></View> : null}
                    <Pressable
                      onPress={() => setEditing(open ? null : entry.id)}
                      style={({ pressed }) => [styles.badgeCategory, pressed && styles.pressed]}
                      accessibilityRole="button"
                      accessibilityLabel={t("صحّح التصنيف", "Correct the category")}
                    >
                      <MaterialIcons name="edit" size={12} color={palette.gold} />
                      <Text style={styles.badgeCategoryText}>{getBankSmsCategoryLabel(entry.category as BankSmsCategory, isArabic)}</Text>
                    </Pressable>
                  </View>

                  {open ? (
                    <View style={styles.categories}>
                      {CATEGORIES.map((category) => (
                        <Pressable
                          key={category}
                          onPress={() => {
                            onCorrect(entry.id, category);
                            setEditing(null);
                          }}
                          style={({ pressed }) => [styles.categoryChip, pressed && styles.pressed]}
                          accessibilityRole="button"
                        >
                          <Text style={styles.categoryText}>{getBankSmsCategoryLabel(category, isArabic)}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>

          <Text style={styles.footnote}>{t("التصحيح بيتحفظ على جهازك، والتطبيق يستخدمه في المرة الجاية.", "Corrections stay on your device and are used next time.")}</Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(3,10,18,0.80)", justifyContent: "flex-end" },
  sheet: { backgroundColor: palette.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, borderColor: palette.border, padding: 18, paddingBottom: 26, gap: 12 },
  head: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  icon: { width: 36, height: 36, borderRadius: 12, backgroundColor: "rgba(45,212,191,0.14)", alignItems: "center", justifyContent: "center" },
  title: { color: palette.ink, fontSize: 16, fontWeight: "900", textAlign: "right" },
  subtitle: { color: palette.muted, fontSize: 10.5, textAlign: "right", marginTop: 2 },
  close: { padding: 6 },
  empty: { alignItems: "center", gap: 8, paddingVertical: 26 },
  emptyText: { color: palette.muted, fontSize: 11.5, textAlign: "center" },
  row: { backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.border, borderRadius: 16, padding: 12, gap: 9 },
  rowHead: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  amountPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: "rgba(239,83,80,0.14)" },
  amountPillIncome: { backgroundColor: "rgba(45,212,191,0.16)" },
  amount: { color: palette.danger, fontSize: 12, fontWeight: "900" },
  amountIncome: { color: palette.accent },
  rowTitle: { color: palette.ink, fontSize: 13, fontWeight: "900", textAlign: "right" },
  rowMeta: { color: palette.muted, fontSize: 10, textAlign: "right", marginTop: 2 },
  badges: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 6 },
  badge: { flexDirection: "row-reverse", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: "rgba(45,212,191,0.12)" },
  badgeText: { color: palette.accent, fontSize: 9.5, fontWeight: "800" },
  badgeWarn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: "rgba(242,193,78,0.14)" },
  badgeWarnText: { color: palette.gold, fontSize: 9.5, fontWeight: "800" },
  badgeCategory: { flexDirection: "row-reverse", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: "rgba(242,193,78,0.35)" },
  badgeCategoryText: { color: palette.gold, fontSize: 9.5, fontWeight: "800" },
  categories: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 6, marginTop: 2 },
  categoryChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: palette.border },
  categoryText: { color: palette.ink, fontSize: 10, fontWeight: "800" },
  footnote: { color: palette.muted, fontSize: 9.5, textAlign: "right" },
  pressed: { opacity: 0.75 },
});

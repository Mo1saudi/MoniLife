import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useCallback, useEffect, useState } from "react";
import { AppState, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { loadInbox, saveInbox, type InboxItem } from "@/lib/bank-notification-store";
import { D } from "@/lib/design-tokens";

const palette = { canvas: D.bg, card: D.panelAlt, raised: D.panel, cyan: D.accent, ink: D.ink, muted: D.muted, border: D.border, amber: D.gold, coral: D.danger };

const CATEGORIES = ["طعام ومشروبات", "مواصلات", "فواتير وخدمات", "تسوق", "صحة", "تعليم", "ترفيه", "سحب نقدي", "تحويلات", "أخرى"];

export type PendingResolution = { action: "add" | "ignore"; amount?: number; category?: string; direction?: "expense" | "income" };

/**
 * Bank notifications the parser could not read with confidence. Nothing is recorded until the user
 * confirms or corrects it here.
 */
export function PendingBankNotificationsCard({ t, money, onResolve }: { t: (ar: string, en: string) => string; money: (amount: number) => string; onResolve: (item: InboxItem, resolution: PendingResolution) => void }) {
  const [drafts, setDrafts] = useState<Record<string, { amount: string; category: string; direction: "expense" | "income" }>>({});
  const [items, setItems] = useState<InboxItem[]>([]);
  const refresh = useCallback(async () => {
    const stored = await loadInbox();
    setItems(stored.filter((item) => item.status === "pending"));
  }, []);
  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener("change", (state: string) => { if (state === "active") void refresh(); });
    return () => subscription.remove();
  }, [refresh]);
  const resolve = (item: InboxItem, resolution: PendingResolution) => {
    onResolve(item, resolution);
    void loadInbox().then((stored) => {
      const next = stored.map((entry) => entry.id === item.id ? { ...entry, status: resolution.action === "add" ? ("added" as const) : ("ignored" as const) } : entry);
      void saveInbox(next);
      setItems(next.filter((entry) => entry.status === "pending"));
    });
  };
  if (items.length === 0) return null;
  const draftFor = (item: InboxItem) => drafts[item.id] ?? {
    amount: item.amount !== null ? String(item.amount) : "",
    category: item.category && item.category !== "other" ? categoryLabel(item.category) : "أخرى",
    direction: item.direction ?? "expense",
  };
  const patch = (item: InboxItem, value: Partial<{ amount: string; category: string; direction: "expense" | "income" }>) =>
    setDrafts((current) => ({ ...current, [item.id]: { ...draftFor(item), ...value } }));

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <MaterialIcons name="rule" size={19} color={palette.amber} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{t("محتاجة تأكيد", "Needs your review")}</Text>
          <Text style={styles.caption}>{t("إشعارات بنكية مش واضحة كفاية. راجعها قبل ما تتسجل.", "Bank notifications that were not clear enough. Check them before they count.")}</Text>
        </View>
      </View>
      {items.map((item) => {
        const draft = draftFor(item);
        const parsedAmount = Number(draft.amount.replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/,/g, "."));
        const canAdd = Number.isFinite(parsedAmount) && parsedAmount > 0;
        return (
          <View key={item.id} style={styles.item}>
            <Text style={styles.app}>{item.appLabel || t("تطبيق بنك", "Bank app")}</Text>
            <Text style={styles.raw} numberOfLines={3}>{item.rawText}</Text>
            <View style={styles.inputRow}>
              <TextInput
                value={draft.amount}
                onChangeText={(value) => patch(item, { amount: value })}
                placeholder={t("المبلغ", "Amount")}
                placeholderTextColor={palette.muted}
                keyboardType="decimal-pad"
                style={styles.amountInput}
                textAlign="right"
                accessibilityLabel={t("المبلغ", "Amount")}
              />
              {(["expense", "income"] as const).map((direction) => (
                <Pressable key={direction} onPress={() => patch(item, { direction })} style={[styles.dirChip, draft.direction === direction && styles.dirChipActive]} accessibilityRole="button">
                  <Text style={[styles.dirText, draft.direction === direction && styles.dirTextActive]}>{direction === "expense" ? t("مصروف", "Expense") : t("دخل", "Income")}</Text>
                </Pressable>
              ))}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
              {CATEGORIES.map((category) => (
                <Pressable key={category} onPress={() => patch(item, { category })} style={[styles.catChip, draft.category === category && styles.catChipActive]} accessibilityRole="button">
                  <Text style={[styles.catText, draft.category === category && styles.catTextActive]}>{category}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.actions}>
              <Pressable
                disabled={!canAdd}
                onPress={() => resolve(item, { action: "add", amount: Math.round(parsedAmount * 100) / 100, category: draft.category, direction: draft.direction })}
                style={({ pressed }) => [styles.addButton, !canAdd && { opacity: 0.4 }, pressed && { opacity: 0.75 }]}
                accessibilityRole="button"
              >
                <MaterialIcons name="check" size={16} color={palette.canvas} />
                <Text style={styles.addText}>{canAdd ? t(`أضف ${money(Math.round(parsedAmount * 100) / 100)}`, `Add ${money(Math.round(parsedAmount * 100) / 100)}`) : t("اكتب المبلغ", "Enter amount")}</Text>
              </Pressable>
              <Pressable onPress={() => resolve(item, { action: "ignore" })} style={({ pressed }) => [styles.ignoreButton, pressed && { opacity: 0.7 }]} accessibilityRole="button">
                <Text style={styles.ignoreText}>{t("تجاهل", "Ignore")}</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function categoryLabel(value: string): string {
  const map: Record<string, string> = { food: "طعام ومشروبات", transport: "مواصلات", utilities: "فواتير وخدمات", shopping: "تسوق", health: "صحة", education: "تعليم", entertainment: "ترفيه", cash: "سحب نقدي", transfer: "تحويلات", income: "أخرى", other: "أخرى" };
  return map[value] ?? "أخرى";
}

const styles = StyleSheet.create({
  card: { backgroundColor: palette.card, borderRadius: 18, borderWidth: 1, borderColor: "rgba(242,193,78,0.40)", padding: 14, gap: 10, marginBottom: 12 },
  head: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  title: { color: palette.ink, fontSize: 13.5, fontWeight: "900", textAlign: "right" },
  caption: { color: palette.muted, fontSize: 10, lineHeight: 15, marginTop: 2, textAlign: "right" },
  item: { backgroundColor: palette.raised, borderRadius: 14, padding: 11, gap: 7 },
  app: { color: palette.cyan, fontSize: 10.5, fontWeight: "800", textAlign: "right" },
  raw: { color: palette.ink, fontSize: 10.5, lineHeight: 16, textAlign: "right" },
  inputRow: { flexDirection: "row-reverse", alignItems: "center", gap: 7 },
  amountInput: { flex: 1, minHeight: 38, borderRadius: 10, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.canvas, color: palette.ink, paddingHorizontal: 10, fontSize: 12 },
  dirChip: { minHeight: 34, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: palette.border, alignItems: "center", justifyContent: "center" },
  dirChipActive: { borderColor: palette.cyan, backgroundColor: "rgba(45,212,191,0.12)" },
  dirText: { color: palette.muted, fontSize: 10, fontWeight: "800" },
  dirTextActive: { color: palette.cyan },
  catRow: { gap: 6, paddingVertical: 2 },
  catChip: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 9, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.card },
  catChipActive: { borderColor: palette.cyan, backgroundColor: "rgba(45,212,191,0.12)" },
  catText: { color: palette.muted, fontSize: 9.5, fontWeight: "700" },
  catTextActive: { color: palette.cyan },
  actions: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  addButton: { flex: 1, minHeight: 40, borderRadius: 11, backgroundColor: palette.cyan, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 5 },
  addText: { color: palette.canvas, fontSize: 11.5, fontWeight: "900" },
  ignoreButton: { minHeight: 40, paddingHorizontal: 12, borderRadius: 11, borderWidth: 1, borderColor: palette.border, alignItems: "center", justifyContent: "center" },
  ignoreText: { color: palette.muted, fontSize: 11, fontWeight: "800" },
});

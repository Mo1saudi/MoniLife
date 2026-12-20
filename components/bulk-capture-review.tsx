import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { TASK_PRIORITIES, TASK_PRIORITY_META, type TaskPriority } from "@/lib/task-priority";
import type { BulkCaptureDraft } from "@/lib/bulk-capture";
import { D } from "@/lib/design-tokens";

const palette = { canvas: D.bg, card: D.panelAlt, raised: D.panel, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: D.border, amber: D.gold, coral: D.danger, purple: "#B7A6FF", track: "rgba(255,255,255,0.08)" };

type DateChoice = "none" | "today" | "tomorrow" | "keep";

/** Arabic counted noun: 1 مهمة، 2 مهمتين، 3-10 مهام، 11+ مهمة. */
function arabicCount(count: number) {
  const digits = count.toLocaleString("ar-EG-u-nu-latn", { maximumFractionDigits: 0 });
  if (count === 1) return `${digits} مهمة`;
  if (count === 2) return "مهمتين";
  if (count >= 3 && count <= 10) return `${digits} مهام`;
  return `${digits} مهمة`;
}

function startOfTomorrow(now: Date) {
  const next = new Date(now);
  next.setDate(next.getDate() + 1);
  next.setHours(9, 0, 0, 0);
  return next;
}

function startOfToday(now: Date) {
  const next = new Date(now);
  next.setHours(Math.max(now.getHours() + 1, 9), 0, 0, 0);
  return next;
}

export function BulkCaptureReview({ drafts, isArabic, onClose, onConfirm }: { drafts: BulkCaptureDraft[] | null; isArabic: boolean; onClose: () => void; onConfirm: (drafts: BulkCaptureDraft[]) => void }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const [rows, setRows] = useState<BulkCaptureDraft[]>(drafts ?? []);

  useEffect(() => {
    setRows(drafts ?? []);
  }, [drafts]);

  const update = (index: number, patch: Partial<BulkCaptureDraft>) => {
    setRows((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));
  };

  const chooseDate = (index: number, choice: DateChoice) => {
    const now = new Date();
    if (choice === "none") return update(index, { dueAt: null });
    if (choice === "today") return update(index, { dueAt: startOfToday(now).toISOString() });
    if (choice === "tomorrow") return update(index, { dueAt: startOfTomorrow(now).toISOString() });
  };

  const dateLabel = (dueAt: string | null) => {
    if (!dueAt) return t("بدون وقت", "No time");
    const date = new Date(dueAt);
    const day = date.toLocaleDateString(isArabic ? "ar-EG-u-nu-latn" : "en-GB", { weekday: "short", day: "numeric", month: "short" });
    const time = date.toLocaleTimeString(isArabic ? "ar-EG-u-nu-latn" : "en-GB", { hour: "2-digit", minute: "2-digit" });
    return `${day} · ${time}`;
  };

  const usable = rows.filter((row) => row.title.trim().length >= 2);

  return (
    <Modal visible={Boolean(drafts)} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.head}>
            <View style={styles.headIcon}><MaterialIcons name="playlist-add-check" size={21} color={palette.cyan} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t(`لقيت ${arabicCount(usable.length)} في الجملة`, `I found ${usable.length} ${usable.length === 1 ? "task" : "tasks"} in that sentence`)}</Text>
              <Text style={styles.subtitle}>{t("راجعها وعدّل أي حاجة قبل الحفظ. مفيش حاجة بتتحفظ لوحدها.", "Review and adjust anything before saving. Nothing is saved on its own.")}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel={t("إغلاق", "Close")}><MaterialIcons name="close" size={20} color={palette.muted} /></Pressable>
          </View>

          <ScrollView style={styles.list} contentContainerStyle={{ gap: 10 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {rows.map((row, index) => (
              <View key={`${index}-${row.title}`} style={styles.card}>
                <View style={styles.cardHead}>
                  <Text style={styles.index}>{index + 1}</Text>
                  <TextInput
                    value={row.title}
                    onChangeText={(value) => update(index, { title: value })}
                    style={styles.input}
                    placeholder={t("عنوان المهمة", "Task title")}
                    placeholderTextColor={palette.muted}
                    textAlign="right"
                  />
                  <Pressable onPress={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))} style={styles.remove} accessibilityRole="button" accessibilityLabel={t("احذف البند", "Remove item")}><MaterialIcons name="delete-outline" size={17} color={palette.coral} /></Pressable>
                </View>
                <View style={styles.chipRow}>
                  <Chip label={t("النهاردة", "Today")} active={Boolean(row.dueAt) && new Date(row.dueAt as string).toDateString() === new Date().toDateString()} onPress={() => chooseDate(index, "today")} />
                  <Chip label={t("بكرة", "Tomorrow")} active={Boolean(row.dueAt) && new Date(row.dueAt as string).toDateString() === startOfTomorrow(new Date()).toDateString()} onPress={() => chooseDate(index, "tomorrow")} />
                  <Chip label={t("بدون وقت", "No time")} active={!row.dueAt} onPress={() => chooseDate(index, "none")} />
                </View>
                {row.dueAt ? <Text style={styles.dateValue} numberOfLines={1}>{dateLabel(row.dueAt)}</Text> : null}
                <View style={styles.chipRow}>
                  {TASK_PRIORITIES.map((value) => (
                    <Chip
                      key={value}
                      label={isArabic ? TASK_PRIORITY_META[value].labelAr : TASK_PRIORITY_META[value].labelEn}
                      active={row.priority === value}
                      color={TASK_PRIORITY_META[value].color}
                      onPress={() => update(index, { priority: value as TaskPriority })}
                    />
                  ))}
                </View>
              </View>
            ))}
            {rows.length === 0 ? <Text style={styles.empty}>{t("مفيش بنود. اقفل واكتب الجملة من تاني.", "Nothing left. Close and retype the sentence.")}</Text> : null}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable onPress={onClose} style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.8 }]} accessibilityRole="button"><Text style={styles.secondaryText}>{t("إلغاء", "Cancel")}</Text></Pressable>
            <Pressable
              onPress={() => { if (usable.length) onConfirm(usable); }}
              style={({ pressed }) => [styles.primary, pressed && { opacity: 0.85 }, usable.length === 0 && { opacity: 0.4 }]}
              accessibilityRole="button"
              disabled={usable.length === 0}
            >
              <MaterialIcons name="check" size={18} color={palette.canvas} />
              <Text style={styles.primaryText}>{t(`أضف ${usable.length} مهام`, `Add ${usable.length} tasks`)}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Chip({ label, active, color = palette.cyan, onPress }: { label: string; active: boolean; color?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.chip, active && { borderColor: color, backgroundColor: "rgba(45,212,191,0.12)" }, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityState={{ selected: active }}>
      <Text style={[styles.chipText, active && { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(3,10,18,0.72)", justifyContent: "flex-end" },
  sheet: { backgroundColor: palette.raised, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 22, maxHeight: "88%" },
  head: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  headIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.12)", borderWidth: 1, borderColor: "rgba(45,212,191,0.35)" },
  title: { color: palette.ink, fontSize: 14, fontWeight: "900", textAlign: "right" },
  subtitle: { color: palette.muted, fontSize: 10.5, lineHeight: 15, textAlign: "right", marginTop: 2 },
  close: { width: 30, height: 30, alignItems: "center", justifyContent: "center" },
  list: { marginTop: 14 },
  card: { backgroundColor: palette.card, borderRadius: 16, borderWidth: 1, borderColor: palette.border, padding: 12, gap: 9 },
  cardHead: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  index: { color: palette.cyan, fontSize: 12, fontWeight: "900", minWidth: 14, textAlign: "center" },
  input: { flex: 1, minHeight: 40, borderRadius: 11, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.canvas, color: palette.ink, paddingHorizontal: 10, fontSize: 12.5 },
  remove: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  chipRow: { flexDirection: "row-reverse", alignItems: "center", gap: 6, flexWrap: "wrap" },
  chip: { minHeight: 30, paddingHorizontal: 9, borderRadius: 9, borderWidth: 1, borderColor: palette.border, alignItems: "center", justifyContent: "center" },
  chipText: { color: palette.muted, fontSize: 10, fontWeight: "800" },
  dateValue: { color: palette.muted, fontSize: 9.5, textAlign: "right", paddingHorizontal: 2 },
  empty: { color: palette.muted, fontSize: 11, textAlign: "center", paddingVertical: 18 },
  footer: { flexDirection: "row-reverse", gap: 10, marginTop: 14 },
  primary: { flex: 1, minHeight: 46, borderRadius: 13, backgroundColor: palette.cyan, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6 },
  primaryText: { color: palette.canvas, fontSize: 12.5, fontWeight: "900" },
  secondary: { minHeight: 46, paddingHorizontal: 16, borderRadius: 13, borderWidth: 1, borderColor: palette.border, alignItems: "center", justifyContent: "center" },
  secondaryText: { color: palette.muted, fontSize: 12, fontWeight: "800" },
});

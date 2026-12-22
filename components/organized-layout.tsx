import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";

/**
 * نظام التخطيط الموحّد لكل التابات: رأس واحد، بلوكات بعنوان صغير، ومربعات متساوية.
 *
 * القاعدة اللي محمد وافق عليها: كل تاب يبدأ بعنوان وسطر واحد يشرحه، والشاشة تتقسم لبلوكات
 * كل واحدة بعنوان، وأي قائمة أدوات طويلة تبقى مربعات متساوية بدل صفوف طويلة.
 */

const palette = { ink: D.ink, muted: D.muted, panel: D.panel, border: "rgba(255,255,255,0.06)", accent: D.accent, gold: D.gold };

/** رأس التاب: عنوان + سطر واحد + خط دهبي رفيع، وجنبهم أيقونة إعدادات لو فيه. */
export function ScreenHead({ title, subtitle, isArabic, onSettings, settingsLabel, rakkas }: { title: string; subtitle?: string; isArabic: boolean; onSettings?: () => void; settingsLabel?: string; rakkas?: boolean }) {
  return (
    <View style={styles.head}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.title, rakkas ? styles.titleRakkas : null]}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        <View style={styles.rule} />
      </View>
      {onSettings ? (
        <Pressable onPress={onSettings} accessibilityRole="button" accessibilityLabel={settingsLabel ?? (isArabic ? "الإعدادات" : "Settings")} style={({ pressed }) => [styles.gear, pressed && styles.pressed]}>
          <MaterialIcons name="settings" size={17} color={palette.accent} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** عنوان بلوك: كلمة صغيرة، وجنبها لينك «الكل» لو البلوك طويل. */
export function SectionRow({ title, actionLabel, onAction }: { title: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" accessibilityLabel={actionLabel} style={({ pressed }) => [pressed && styles.pressed]}>
          <Text style={styles.sectionAction}>{actionLabel}</Text>
        </Pressable>
      ) : actionLabel ? (
        <Text style={styles.sectionCount}>{actionLabel}</Text>
      ) : <View />}
    </View>
  );
}

export type LayoutTile = { id: string; label: string; icon: string; color?: string; onPress: () => void; badge?: number };

/** شبكة مربعات 4 في الصف: أيقونة وكلمة، من غير شرح طويل. */
export function TileGrid({ items }: { items: LayoutTile[] }) {
  return (
    <View style={styles.grid}>
      {items.map((item) => {
        const color = item.color ?? palette.accent;
        return (
          <Pressable
            key={item.id}
            onPress={item.onPress}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
          >
            <View style={[styles.tileIcon, { backgroundColor: `${color}1A`, borderColor: `${color}33` }]}>
              <MaterialIcons name={item.icon as never} size={17} color={color} />
            </View>
            <Text style={styles.tileLabel} numberOfLines={2}>{item.label}</Text>
            {item.badge ? (
              <View style={styles.tileBadge}><Text style={styles.tileBadgeText}>{item.badge}</Text></View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** صف مضغوط: أيقونة، عنوان، وسطر شرح واحد بس، وفي الآخر سهم أو قيمة. */
export function CompactRow({ icon, color = D.accent, title, note, right, onPress, trailing, first }: { icon: string; color?: string; title: string; note?: string; right?: string; onPress?: () => void; trailing?: ReactNode; first?: boolean }) {
  const content = (
    <>
      <View style={[styles.rowIcon, { backgroundColor: `${color}1A`, borderColor: `${color}33` }]}>
        <MaterialIcons name={icon as never} size={16} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
        {note ? <Text style={styles.rowNote} numberOfLines={1}>{note}</Text> : null}
      </View>
      {trailing ?? (right ? <Text style={styles.rowTrailing}>{right}</Text> : <MaterialIcons name="chevron-left" size={15} color="rgba(242,193,78,0.65)" />)}
    </>
  );
  const rowStyle = [styles.row, first && { borderTopWidth: 0 }];
  if (!onPress) return <View style={rowStyle}>{content}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [styles.row, first && { borderTopWidth: 0 }, pressed && styles.rowPressed]}>
      {content}
    </Pressable>
  );
}

/** الغلاف اللي بيجمع صفوف متجاورة في كارت واحد بفواصل خفيفة. */
export function RowGroup({ children }: { children: ReactNode }) {
  return <View style={styles.group}>{children}</View>;
}

/** كارت عادي بنفس نصف القطر والحدود في كل الشاشات. */
export function LayoutCard({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  title: { color: palette.ink, fontSize: 20, fontWeight: "900", lineHeight: 32, textAlign: "right" },
  titleRakkas: { fontFamily: "Rakkas", fontSize: 28, lineHeight: 44, fontWeight: "400" },
  subtitle: { color: palette.muted, fontSize: 12, marginTop: 2, textAlign: "right", lineHeight: 18 },
  rule: { width: 46, height: 1, backgroundColor: "rgba(242,193,78,0.35)", marginTop: 8, alignSelf: "flex-end" },
  gear: { width: 34, height: 32, borderRadius: 10, backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.border, alignItems: "center", justifyContent: "center" },
  section: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 2 },
  sectionTitle: { color: palette.ink, fontSize: 14, fontWeight: "900", textAlign: "right" },
  sectionAction: { color: palette.accent, fontSize: 10, fontWeight: "900" },
  sectionCount: { color: palette.muted, fontSize: 10, fontWeight: "700" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  tile: { width: "22.5%", flexGrow: 1, backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.border, borderRadius: 16, paddingVertical: 11, paddingHorizontal: 4, alignItems: "center", gap: 7 },
  tileIcon: { width: 36, height: 36, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  tileLabel: { color: palette.ink, fontSize: 10, fontWeight: "800", textAlign: "center", lineHeight: 14 },
  tileBadge: { position: "absolute", top: 6, left: 6, minWidth: 15, height: 15, paddingHorizontal: 3, borderRadius: 8, backgroundColor: D.danger, alignItems: "center", justifyContent: "center" },
  tileBadgeText: { color: D.bgDeep, fontSize: 10, fontWeight: "900" },
  group: { backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.border, borderRadius: 20, overflow: "hidden" },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 11, paddingVertical: 12, paddingHorizontal: 13, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.05)" },
  rowPressed: { backgroundColor: "rgba(255,255,255,0.03)" },
  rowIcon: { width: 34, height: 34, borderRadius: 11, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  rowTitle: { color: palette.ink, fontSize: 14, fontWeight: "800", textAlign: "right" },
  rowNote: { color: palette.muted, fontSize: 10, marginTop: 2, textAlign: "right" },
  rowTrailing: { color: palette.muted, fontSize: 10, fontWeight: "700" },
  card: { backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.border, borderRadius: 20, padding: 16 },
  pressed: { opacity: 0.75 },
});

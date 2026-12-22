import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import { loadMutedSections, toggleMutedSection } from "@/lib/notification-sections";
import { NOTIFICATION_SECTIONS, type NotificationSection } from "../shared/notification-sections";
import { D } from "@/lib/design-tokens";

const colors = { cyan: D.accent, muted: D.muted, card: D.panelAlt, ink: D.ink, coral: D.danger };

type Props = {
  t: (ar: string, en: string) => string;
  scope: string;
  isArabic: boolean;
  onMutedChange?: (muted: NotificationSection[]) => void;
};

/** One switch per section. Turning a section off silences its in-app card and its phone push together. */
export function NotificationSectionMutes({ t, scope, isArabic, onMutedChange }: Props) {
  const [muted, setMuted] = useState<NotificationSection[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadMutedSections(scope).then((sections) => {
      if (!cancelled) {
        setMuted(sections);
        setReady(true);
      }
    });
    return () => { cancelled = true; };
  }, [scope]);

  const flip = useCallback(async (section: NotificationSection) => {
    const next = await toggleMutedSection(scope, section, !muted.includes(section));
    setMuted(next);
    onMutedChange?.(next);
  }, [muted, onMutedChange, scope]);

  return <View style={styles.card}>
    <View style={styles.titleRow}>
      <MaterialIcons name="tune" size={19} color={colors.cyan} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{t("أقسام الإشعارات", "Notification sections")}</Text>
        <Text style={styles.caption}>{t("المفتاح الواحد بيوقف نفس التنبيه جوه التطبيق وعلى الهاتف.", "One switch stops the same alert in the app and on the phone.")}</Text>
      </View>
    </View>
    <View style={styles.grid}>
      {NOTIFICATION_SECTIONS.map((section) => {
        const off = muted.includes(section.id);
        return <Pressable
          key={section.id}
          accessibilityRole="switch"
          accessibilityState={{ checked: !off }}
          accessibilityLabel={isArabic ? section.ar : section.en}
          onPress={() => { void flip(section.id); }}
          style={({ pressed }) => [styles.chip, off ? styles.chipOff : styles.chipOn, pressed && styles.pressed]}
        >
          <MaterialIcons name={section.icon as keyof typeof MaterialIcons.glyphMap} size={15} color={off ? colors.coral : colors.cyan} />
          <Text style={[styles.chipText, { color: off ? colors.coral : colors.cyan }]}>{isArabic ? section.ar : section.en}</Text>
          <Text style={styles.state}>{ready ? (off ? t("موقوف", "Off") : t("شغال", "On")) : "…"}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(45,212,191,0.28)", borderRadius: 16, padding: 16, gap: 12, marginTop: 4 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 9 },
  title: { color: colors.ink, fontSize: 14, fontWeight: "900" },
  caption: { color: colors.muted, fontSize: 10, lineHeight: 14, marginTop: 2 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexGrow: 1, minWidth: "46%", minHeight: 40, borderRadius: 11, borderWidth: 1, paddingHorizontal: 9, flexDirection: "row", alignItems: "center", gap: 6 },
  chipOn: { borderColor: "rgba(45,212,191,0.45)", backgroundColor: "rgba(45,212,191,0.10)" },
  chipOff: { borderColor: "rgba(239,83,80,0.45)", backgroundColor: "rgba(239,83,80,0.10)" },
  chipText: { fontSize: 12, fontWeight: "900", flex: 1 },
  state: { color: colors.muted, fontSize: 10, fontWeight: "800" },
  pressed: { opacity: 0.7 },
});

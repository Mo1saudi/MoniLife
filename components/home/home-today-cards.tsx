import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { minutesToClock, type DoseSlot } from "@/lib/health-store";
import { projectProgress, type Project } from "@/lib/projects-store";
import { D } from "@/lib/design-tokens";

const palette = { card: D.panelAlt, raised: D.panel, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: D.border, amber: D.gold, coral: D.danger, purple: "#B7A6FF" };

type CardShellProps = {
  isArabic: boolean;
  title: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  color: string;
  actionLabel: string;
  onAction: () => void;
  children: React.ReactNode;
};

/** كارت واحد في «اليوم»: عنوان، زر صغير يفتح القسم، ومحتوى السطر. */
function CardShell({ isArabic, title, icon, color, actionLabel, onAction, children }: CardShellProps) {
  return (
    <View style={styles.card}>
      <View style={[styles.head, isArabic && styles.rowReverse]}>
        <View style={[styles.iconPill, { backgroundColor: `${color}22` }]}>
          <MaterialIcons name={icon} size={16} color={color} />
        </View>
        <Text style={[styles.title, { textAlign: isArabic ? "right" : "left" }]}>{title}</Text>
        <Pressable onPress={onAction} accessibilityRole="button" accessibilityLabel={actionLabel} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <Text style={styles.actionText}>{actionLabel}</Text>
          <MaterialIcons name={isArabic ? "chevron-left" : "chevron-right"} size={15} color={palette.cyan} />
        </Pressable>
      </View>
      {children}
    </View>
  );
}

export function HomeMedicationCard({ isArabic, doses, onOpen }: { isArabic: boolean; doses: DoseSlot[]; onOpen: () => void }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const now = Date.now();
  const upcoming = doses.filter((slot) => slot.at.getTime() >= now);
  const missed = doses.filter((slot) => slot.late);
  const next = upcoming[0] ?? null;

  return (
    <CardShell isArabic={isArabic} title={t("دوا النهاردة", "Today’s medication")} icon="medication" color={palette.cyan} actionLabel={t("افتح", "Open")} onAction={onOpen}>
      {doses.length === 0 ? (
        <Text style={[styles.line, { textAlign: isArabic ? "right" : "left" }]}>{t("مفيش دوا مسجل النهاردة.", "No medication scheduled today.")}</Text>
      ) : (
        <>
          <Text style={[styles.value, { textAlign: isArabic ? "right" : "left" }]}>
            {next ? t(`الجاي: ${next.name} · ${minutesToClock(next.at.getHours() * 60 + next.at.getMinutes())}`, `Next: ${next.name} · ${minutesToClock(next.at.getHours() * 60 + next.at.getMinutes())}`) : t("كل جرعات النهاردة عدّت.", "Every dose today has passed.")}
          </Text>
          <Text style={[styles.line, { textAlign: isArabic ? "right" : "left" }]}>
            {t(`فاضل ${upcoming.length} من ${doses.length} جرعة`, `${upcoming.length} of ${doses.length} doses left`)}
            {missed.length ? t(` · ${missed.length} فاتت`, ` · ${missed.length} missed`) : ""}
          </Text>
        </>
      )}
    </CardShell>
  );
}

export function HomeWorkoutCard({ isArabic, sessionsToday, active, onOpen }: { isArabic: boolean; sessionsToday: number; active: boolean; onOpen: () => void }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  return (
    <CardShell isArabic={isArabic} title={t("تمرين النهاردة", "Today’s workout")} icon="fitness-center" color={palette.purple} actionLabel={t("افتح", "Open")} onAction={onOpen}>
      <Text style={[styles.value, { textAlign: isArabic ? "right" : "left" }]}>
        {active
          ? t("في تمرين شغال دلوقتي.", "A workout is running now.")
          : sessionsToday
            ? t(`${sessionsToday} تمرين متسجل النهاردة.`, `${sessionsToday} workouts logged today.`)
            : t("مفيش تمرين مسجل النهاردة.", "No workout logged today.")}
      </Text>
    </CardShell>
  );
}

export function HomeProjectsCard({ isArabic, projects, onOpen }: { isArabic: boolean; projects: Project[]; onOpen: () => void }) {
  const t = (ar: string, en: string) => (isArabic ? ar : en);
  const shown = projects.slice(0, 3);
  return (
    <CardShell isArabic={isArabic} title={t("المشاريع", "Projects")} icon="workspaces" color={palette.amber} actionLabel={t("افتح", "Open")} onAction={onOpen}>
      {shown.length === 0 ? (
        <Text style={[styles.line, { textAlign: isArabic ? "right" : "left" }]}>{t("مفيش مشاريع لسه. ابدأ بمشروع واحد.", "No projects yet. Start with one.")}</Text>
      ) : (
        shown.map((project) => {
          const progress = projectProgress(project);
          return (
            <View key={project.id} style={styles.projectRow}>
              <View style={[styles.projectHead, isArabic && styles.rowReverse]}>
                <Text style={[styles.projectName, { textAlign: isArabic ? "right" : "left" }]} numberOfLines={1}>{project.name}</Text>
                <Text style={styles.projectCount}>{t(`${progress.done} من ${progress.total}`, `${progress.done} of ${progress.total}`)}</Text>
              </View>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${progress.percent}%` }]} />
              </View>
            </View>
          );
        })
      )}
    </CardShell>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: palette.card, borderRadius: 16, borderWidth: 1, borderColor: palette.border, padding: 12, gap: 6 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowReverse: { flexDirection: "row-reverse" },
  iconPill: { width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, color: palette.ink, fontSize: 13.5, fontWeight: "800" },
  action: { flexDirection: "row", alignItems: "center", gap: 2 },
  actionText: { color: palette.cyan, fontSize: 11.5, fontWeight: "800" },
  pressed: { opacity: 0.85 },
  value: { color: palette.ink, fontSize: 12.5, fontWeight: "700" },
  line: { color: palette.muted, fontSize: 11.5, lineHeight: 17 },
  projectRow: { gap: 4, marginTop: 2 },
  projectHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  projectName: { flex: 1, color: palette.ink, fontSize: 12, fontWeight: "700" },
  projectCount: { color: palette.muted, fontSize: 10.5 },
  bar: { height: 6, borderRadius: 999, backgroundColor: palette.raised, overflow: "hidden" },
  barFill: { height: 6, borderRadius: 999, backgroundColor: palette.cyan },
});

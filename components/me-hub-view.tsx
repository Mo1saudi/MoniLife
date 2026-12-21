import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Pressable, ScrollView, Share, StyleSheet, Switch, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";
import { D } from "@/lib/design-tokens";

const palette = { canvas: D.bg, card: D.panelAlt, raised: D.panel, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: D.border, amber: D.gold, coral: D.danger, purple: "#B7A6FF" };

export type MeHubTarget = "tasks" | "habits" | "community" | "settings" | "reports" | "relationships" | "advisor";

/**
 * «أنا»: everything that does not need its own tab. The bottom bar keeps five places, and the
 * screens that used to sit on it live here, one tap away.
 */
export function MeHubView({ t, name, counts, onOpen, onOpenSharing, onOpenCalendarSync, onOpenTrash, trashCount, onExportTasksHabits, exercisesVisible, onInviteFriend, onOpenWeeklyReview, onOpenAutoCaptured, autoCapturedCount, onToggleExercises }: {
  t: (ar: string, en: string) => string;
  name: string;
  counts: { tasks: number; habits: number };
  onOpen: (target: MeHubTarget) => void;
  onOpenSharing?: () => void;
  onOpenCalendarSync?: () => void;
  onOpenTrash?: () => void;
  trashCount?: number;
  onExportTasksHabits?: () => void;
  exercisesVisible?: boolean;
  onToggleExercises?: () => void;
  onInviteFriend?: () => void;
  /** مراجعة الأسبوع: نفس الشيت اللي بيتفتح من شاشة التقرير، بس من مكان واضح. */
  onOpenWeeklyReview?: () => void;
  /** العمليات اللي اتسجلت لوحدها من رسايل/إشعارات البنوك. */
  onOpenAutoCaptured?: () => void;
  autoCapturedCount?: number;
}) {
  const tiles: { key: MeHubTarget; icon: keyof typeof MaterialIcons.glyphMap; title: string; meta: string; tone: string }[] = [
    { key: "tasks", icon: "task-alt", title: t("المهام", "Tasks"), meta: t(`${counts.tasks} مفتوحة`, `${counts.tasks} open`), tone: palette.cyan },
    { key: "habits", icon: "local-fire-department", title: t("العادات", "Habits"), meta: t(`${counts.habits} عادات`, `${counts.habits} habits`), tone: palette.amber },
    { key: "community", icon: "forum", title: t("المجتمع", "Community"), meta: t("الأصدقاء والتحديات", "Friends and challenges"), tone: palette.cyan },
    { key: "relationships", icon: "groups", title: t("العلاقات", "Relationships"), meta: t("جهاتك المهمة", "Your key contacts"), tone: palette.purple },
    { key: "advisor", icon: "psychology", title: t("المستشار", "Advisor"), meta: t("خطوة عملية", "Next practical step"), tone: palette.cyan },
    { key: "reports", icon: "insights", title: t("التقارير", "Reports"), meta: t("أسبوعي وشهري", "Weekly and monthly"), tone: palette.purple },
    { key: "settings", icon: "settings", title: t("الإعدادات", "Settings"), meta: t("اللغة والصوت والنسخ", "Language, sound, backup"), tone: palette.cyan },
  ];

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View>
        <Text style={styles.title}>{t("أنا", "Me")}</Text>
        <Text style={styles.subtitle}>{t("كل اللي مش محتاج تاب لوحده، في مكان واحد مرتب.", "Everything that does not need its own tab, in one place.")}</Text>
      </View>

      <Text style={styles.sectionTitle}>{t("حسابي", "My account")}</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{name.trim().charAt(0) || "م"}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{name || t("حسابك", "Your account")}</Text>
            <Text style={styles.muted}>{t("الحساب والنسخ الاحتياطي واللغة", "Account, backup and language")}</Text>
          </View>
        </View>
      </View>

      <Text style={styles.sectionTitle}>{t("أدوات", "Tools")}</Text>
      {onOpenAutoCaptured ? (
        <Pressable onPress={onOpenAutoCaptured} style={({ pressed }) => [styles.card, { flexDirection: "row-reverse", alignItems: "center", gap: 12 }, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={t("عمليات جت لوحدها", "Captured for you")}>
          <View style={[styles.icon, { backgroundColor: `${palette.amber}22` }]}>
            <MaterialIcons name="auto-awesome" size={17} color={palette.amber} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.tileTitle}>{t("عمليات جت لوحدها", "Captured for you")}</Text>
            <Text style={styles.muted}>{t(`${autoCapturedCount ?? 0} عملية من رسايل وإشعارات البنوك`, `${autoCapturedCount ?? 0} entries from bank messages`)}</Text>
          </View>
          <MaterialIcons name="chevron-left" size={18} color={palette.muted} />
        </Pressable>
      ) : null}

      {onOpenWeeklyReview ? (
        <Pressable onPress={onOpenWeeklyReview} style={({ pressed }) => [styles.card, { flexDirection: "row-reverse", alignItems: "center", gap: 12 }, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={t("مراجعة الأسبوع", "Weekly review")}>
          <View style={[styles.icon, { backgroundColor: `${palette.cyan}22` }]}>
            <MaterialIcons name="description" size={17} color={palette.cyan} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.tileTitle}>{t("مراجعة الأسبوع", "Weekly review")}</Text>
            <Text style={styles.muted}>{t("أرقامك + 3 أسئلة تجاوبها بنفسك", "Your numbers plus three questions you answer")}</Text>
          </View>
          <MaterialIcons name="chevron-left" size={18} color={palette.muted} />
        </Pressable>
      ) : null}

      {onInviteFriend ? (
        <Pressable onPress={onInviteFriend} style={({ pressed }) => [styles.card, { flexDirection: "row-reverse", alignItems: "center", gap: 12 }, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={t("ادعُ صاحبك", "Invite a friend")}>
          <View style={[styles.icon, { backgroundColor: `${palette.emerald}22` }]}>
            <MaterialIcons name="share" size={17} color={palette.emerald} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.tileTitle}>{t("ادعُ صاحبك", "Invite a friend")}</Text>
            <Text style={styles.muted}>{t("ابعتله لينك التحميل على واتساب", "Send the download link on WhatsApp")}</Text>
          </View>
          <MaterialIcons name="chevron-left" size={18} color={palette.muted} />
        </Pressable>
      ) : null}

      {onOpenSharing ? (
        <Pressable onPress={onOpenSharing} style={({ pressed }) => [styles.card, { flexDirection: "row-reverse", alignItems: "center", gap: 12 }, pressed && styles.pressed]}>
          <View style={[styles.icon, { backgroundColor: `${palette.purple}22` }]}>
            <MaterialIcons name="group-add" size={17} color={palette.purple} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.tileTitle}>{t("المشترك", "Shared")}</Text>
            <Text style={styles.muted}>{t("مصروف يتقسم، أو مهمة تتبعت لحد", "Split an expense or send a task")}</Text>
          </View>
          <MaterialIcons name="chevron-left" size={18} color={palette.muted} />
        </Pressable>
      ) : null}

      {onExportTasksHabits ? (
        <Pressable onPress={onExportTasksHabits} style={({ pressed }) => [styles.card, { flexDirection: "row-reverse", alignItems: "center", gap: 12 }, pressed && styles.pressed]}>
          <View style={[styles.icon, { backgroundColor: `${palette.emerald}22` }]}>
            <MaterialIcons name="file-download" size={17} color={palette.emerald} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.tileTitle}>{t("تصدير المهام والعادات", "Export tasks & habits")}</Text>
            <Text style={styles.muted}>{t("ملف CSV يفتح في Excel", "A CSV file that opens in Excel")}</Text>
          </View>
          <MaterialIcons name="chevron-left" size={18} color={palette.muted} />
        </Pressable>
      ) : null}

      {onOpenTrash ? (
        <Pressable onPress={onOpenTrash} style={({ pressed }) => [styles.card, { flexDirection: "row-reverse", alignItems: "center", gap: 12 }, pressed && styles.pressed]}>
          <View style={[styles.icon, { backgroundColor: `${palette.coral}22` }]}>
            <MaterialIcons name="restore-from-trash" size={17} color={palette.coral} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.tileTitle}>{t("سلة المحذوفات", "Recently deleted")}</Text>
            <Text style={styles.muted}>{trashCount ? t(`${trashCount} عنصر — ترجّعهم لحد 30 يوم`, `${trashCount} items — restorable for 30 days`) : t("مفيش حاجة محذوفة", "Nothing deleted")}</Text>
          </View>
          <MaterialIcons name="chevron-left" size={18} color={palette.muted} />
        </Pressable>
      ) : null}

      {onOpenCalendarSync ? (
        <Pressable onPress={onOpenCalendarSync} style={({ pressed }) => [styles.card, { flexDirection: "row-reverse", alignItems: "center", gap: 12 }, pressed && styles.pressed]}>
          <View style={[styles.icon, { backgroundColor: `${palette.cyan}22` }]}>
            <MaterialIcons name="event-available" size={17} color={palette.cyan} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.tileTitle}>{t("مزامنة الكالندر", "Calendar sync")}</Text>
            <Text style={styles.muted}>{t("كالندر OMNI LIFE على جهازك", "The OMNI LIFE calendar on your device")}</Text>
          </View>
          <MaterialIcons name="chevron-left" size={18} color={palette.muted} />
        </Pressable>
      ) : null}

      <Text style={styles.sectionTitle}>{t("الأقسام", "Sections")}</Text>
      <View style={styles.grid}>
        {tiles.map((tile) => (
          <Pressable key={tile.key} onPress={() => onOpen(tile.key)} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
            <View style={[styles.icon, { backgroundColor: `${tile.tone}22` }]}>
              <MaterialIcons name={tile.icon} size={17} color={tile.tone} />
            </View>
            <Text style={styles.tileTitle}>{tile.title}</Text>
            <Text style={styles.muted}>{tile.meta}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.sectionTitle}>{t("إعدادات", "Settings")}</Text>
      {onToggleExercises ? <View style={[styles.card, { marginTop: 10, paddingVertical: 14, paddingHorizontal: 14, flexDirection: "row-reverse", alignItems: "center", gap: 10 }]}>
        <MaterialIcons name="fitness-center" size={20} color={palette.cyan} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: palette.ink, fontSize: 13, fontWeight: "900", textAlign: "right" }}>{t("قسم التمارين", "Exercises")}</Text>
          <Text style={{ color: palette.muted, fontSize: 10.5, textAlign: "right", marginTop: 2 }}>{exercisesVisible ? t("ظاهر في التطبيق — اقفله واختفي من غير ما يتمسح حاجة.", "Shown in the app. Turn it off to hide it; nothing is deleted.") : t("مخفي — فعّله لو حبيت ترجع التمارين.", "Hidden. Turn it on to bring exercises back.")}</Text>
        </View>
        <Switch value={Boolean(exercisesVisible)} onValueChange={onToggleExercises} accessibilityLabel={t("إظهار قسم التمارين", "Show exercises")} trackColor={{ true: "rgba(45,212,191,0.5)", false: "rgba(255,255,255,0.15)" }} thumbColor={exercisesVisible ? palette.cyan : palette.muted} />
      </View> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 18, paddingBottom: 120, gap: 14 },
  title: { color: palette.ink, fontSize: 22, lineHeight: 31, fontWeight: "900" },
  sectionTitle: { color: palette.muted, fontSize: 11, fontWeight: "900", marginTop: 4, textAlign: "right" },
  subtitle: { color: palette.muted, fontSize: 11.5, marginTop: 5, lineHeight: 18 },
  card: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 18, padding: 14 },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 11 },
  avatar: { width: 40, height: 40, borderRadius: 13, backgroundColor: "rgba(45,212,191,0.14)", alignItems: "center", justifyContent: "center" },
  avatarText: { color: palette.emerald, fontSize: 18, fontWeight: "900" },
  name: { color: palette.ink, fontSize: 14, fontWeight: "900" },
  muted: { color: palette.muted, fontSize: 10, lineHeight: 16, marginTop: 2 },
  grid: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 10 },
  tile: { width: "48%", flexGrow: 1, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 16, padding: 12, gap: 6 },
  icon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  tileTitle: { color: palette.ink, fontSize: 12.5, fontWeight: "900" },
  footNote: { color: palette.muted, fontSize: 9.5, textAlign: "center", marginTop: 4 },
  pressed: { opacity: 0.75 },
});

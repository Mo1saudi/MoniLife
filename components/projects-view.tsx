import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { OmniText as Text } from "@/components/omni-text";

import {
  PROJECT_STATUS_LABELS,
  addStep,
  makeProject,
  nextStep,
  projectProgress,
  sortProjects,
  toggleStep,
  type Project,
  type ProjectStatus,
} from "@/lib/projects-store";
import { D } from "@/lib/design-tokens";
import { ScreenHead } from "@/components/organized-layout";

const palette = { canvas: D.bg, card: D.panelAlt, raised: D.panel, cyan: D.accent, emerald: D.accentSoft, ink: D.ink, muted: D.muted, border: D.border, amber: D.gold, coral: D.danger, purple: "#B7A6FF" };

/** تاب «المشاريع»: كل مشروع بخطواته ونسبة إنجازه، والحالة بتتغيّر من نفس الكارت. */
export function ProjectsView({ t, projects, onChange, tasks = [], onOpenTasks, onAddTaskToProject }: {
  t: (ar: string, en: string) => string;
  projects: Project[];
  onChange: (next: Project[]) => void;
  /** المهمة بتتبع مشروع بالاسم، فبنعرض مهام كل مشروع جوه كارت المشروع. */
  tasks?: { id: string; title: string; done: boolean; project?: string }[];
  onOpenTasks?: () => void;
  /** مهمة بتتضاف جوه المشروع، فبتفضل تابعة له. */
  onAddTaskToProject?: (projectName: string, title: string) => void;
}) {
  const [name, setName] = useState("");
  const [stepDrafts, setStepDrafts] = useState<Record<string, string>>({});
  const [taskDrafts, setTaskDrafts] = useState<Record<string, string>>({});
  const ordered = useMemo(() => sortProjects(projects), [projects]);
  const activeCount = projects.filter((project) => project.status === "active").length;

  const addProject = () => {
    const project = makeProject(name);
    if (!project) return;
    onChange([project, ...projects]);
    setName("");
  };

  const patch = (id: string, updater: (project: Project) => Project) => {
    onChange(projects.map((project) => (project.id === id ? updater(project) : project)));
  };

  const setStatus = (project: Project, status: ProjectStatus) => {
    patch(project.id, (current) => ({ ...current, status, updatedAt: Date.now() }));
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <ScreenHead
        title={t("المشاريع", "Projects")}
        subtitle={activeCount === 0 ? t("مفيش مشروع شغال دلوقتي.", "No project running right now.") : t(`${activeCount} مشروع شغال`, `${activeCount} active projects`)}
        isArabic={t("ar", "en") === "ar"}
      />

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t("مشروع جديد", "New project")}</Text>
        <View style={styles.row}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={t("اسم المشروع", "Project name")}
            placeholderTextColor={palette.muted}
            style={styles.input}
            onSubmitEditing={addProject}
            returnKeyType="done"
          />
          <Pressable onPress={addProject} style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
            <MaterialIcons name="add" size={18} color={palette.canvas} />
            <Text style={styles.primaryText}>{t("إضافة", "Add")}</Text>
          </Pressable>
        </View>
      </View>

      {ordered.length === 0 ? (
        <View style={styles.startCard}>
          <View style={styles.startHead}>
            <View style={styles.startIcon}><MaterialIcons name="workspaces" size={24} color={palette.cyan} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.startTitle}>{t("ابدأ بأول مشروع", "Start your first project")}</Text>
              <Text style={styles.startHint}>{t("المشروع = هدف كبير متقسم خطوات صغيرة، وكل خطوة بتتقفل بضغطة.", "A project is one goal split into small steps, and each step closes with a tap.")}</Text>
            </View>
          </View>
          <Text style={styles.startLabel}>{t("كيف يشتغل المشروع", "How a project works")}</Text>
          <View style={styles.stepsGuide}>
            {[
              { n: 1, text: t("سمّي المشروع من الخانة اللي فوق", "Name the project in the field above") },
              { n: 2, text: t("ضيف خطواته الصغيرة واحد ورا التاني", "Add its small steps one by one") },
              { n: 3, text: t("علّم كل خطوة لما تخلص، والنسبة بتتحسب لوحدها", "Tick each step and the percentage updates itself") },
            ].map((row) => (
              <View key={row.n} style={styles.guideRow}>
                <View style={styles.guideBadge}><Text style={styles.guideNumber}>{row.n}</Text></View>
                <Text style={styles.guideText}>{row.text}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.startLabel}>{t("ابدأ من قالب جاهز", "Start from a template")}</Text>
          <View style={styles.templateGrid}>
            {[
              { key: "goal", icon: "flag" as const, title: t("هدف بمدة محددة", "Goal with a deadline"), steps: [t("اكتب النتيجة النهائية", "Write the end result"), t("قسّمها لخطوات أسبوعية", "Split it into weekly steps"), t("ابدأ أول خطوة النهاردة", "Start the first step today")] },
              { key: "learn", icon: "school" as const, title: t("مشروع تعلّم", "Learning project"), steps: [t("اختار المصدر الأساسي", "Pick the main source"), t("خطة أسبوعية ثابتة", "Set a weekly plan"), t("مراجعة كل أسبوع", "Review every week")] },
              { key: "work", icon: "work" as const, title: t("مشروع شغل", "Work project"), steps: [t("حدد التسليم والموعد", "Define the deliverable and date"), t("قسّم المهام على أيام", "Spread tasks across days"), t("مراجعة قبل التسليم", "Review before delivery")] },
            ].map((template) => (
              <Pressable
                key={template.key}
                accessibilityRole="button"
                accessibilityLabel={template.title}
                onPress={() => {
                  const created = makeProject(template.title);
                  if (!created) return;
                  const filled = template.steps.reduce((project, step) => addStep(project, step), created);
                  onChange([filled, ...projects]);
                }}
                style={({ pressed }) => [styles.templateTile, pressed && styles.pressed]}
              >
                <View style={styles.templateIcon}><MaterialIcons name={template.icon} size={18} color={palette.cyan} /></View>
                <Text style={styles.templateTitle}>{template.title}</Text>
                <Text style={styles.templateMeta}>{t(`${template.steps.length} خطوات جاهزة`, `${template.steps.length} ready steps`)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {ordered.map((project) => {
        const progress = projectProgress(project);
        const upcoming = nextStep(project);
        const linked = tasks.filter((task) => (task.project ?? "").trim() === project.name.trim());
        const statusLabel = PROJECT_STATUS_LABELS[project.status];
        return (
          <View key={project.id} style={[styles.card, project.status === "done" && styles.cardDone]}>
            <View style={styles.projectHead}>
              <View style={styles.projectTitleWrap}>
                <Text style={styles.projectTitle}>{project.name}</Text>
                <Text style={styles.muted}>{`${progress.done} ${t("من", "of")} ${progress.total} ${t("خطوة", "steps")} · ${progress.percent}%`}</Text>
              </View>
              <View style={[styles.statusPill, project.status === "active" && styles.statusActive, project.status === "done" && styles.statusDone]}>
                <Text style={[styles.statusText, project.status === "active" && styles.statusTextActive]}>{t(statusLabel.ar, statusLabel.en)}</Text>
              </View>
            </View>

            <View style={styles.bar}>
              <View style={[styles.barFill, { width: `${progress.percent}%` }]} />
            </View>

            {upcoming ? (
              <Text style={styles.nextLine}>{`${t("الخطوة الجاية", "Next")}: ${upcoming.title}`}</Text>
            ) : progress.total > 0 ? (
              <Text style={styles.nextLine}>{t("كل الخطوات خلصت.", "Every step is done.")}</Text>
            ) : null}

            {project.steps.map((step) => (
              <Pressable
                key={step.id}
                onPress={() => patch(project.id, (current) => toggleStep(current, step.id))}
                style={({ pressed }) => [styles.stepRow, pressed && styles.pressed]}
              >
                <MaterialIcons name={step.done ? "check-circle" : "radio-button-unchecked"} size={18} color={step.done ? palette.cyan : palette.muted} />
                <Text style={[styles.stepText, step.done && styles.stepTextDone]}>{step.title}</Text>
              </Pressable>
            ))}

            {onAddTaskToProject ? (
              <View style={styles.row}>
                <TextInput
                  value={taskDrafts[project.id] ?? ""}
                  onChangeText={(text) => setTaskDrafts((current) => ({ ...current, [project.id]: text }))}
                  placeholder={t("مهمة جديدة في المشروع", "New task in this project")}
                  placeholderTextColor={palette.muted}
                  style={styles.input}
                  onSubmitEditing={() => {
                    const title = (taskDrafts[project.id] ?? "").trim();
                    if (!title) return;
                    onAddTaskToProject(project.name, title);
                    setTaskDrafts((current) => ({ ...current, [project.id]: "" }));
                  }}
                  returnKeyType="done"
                />
                <Pressable
                  onPress={() => {
                    const title = (taskDrafts[project.id] ?? "").trim();
                    if (!title) return;
                    onAddTaskToProject(project.name, title);
                    setTaskDrafts((current) => ({ ...current, [project.id]: "" }));
                  }}
                  style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
                >
                  <MaterialIcons name="playlist-add" size={18} color={palette.cyan} />
                </Pressable>
              </View>
            ) : null}

            {linked.length ? (
              <Pressable onPress={onOpenTasks} style={({ pressed }) => [styles.linkedCard, pressed && styles.pressed]}>
                <Text style={styles.linkedTitle}>{t(`مهام المشروع (${linked.filter((task) => !task.done).length} مفتوحة)`, `Project tasks (${linked.filter((task) => !task.done).length} open)`)}</Text>
                {linked.slice(0, 3).map((task) => (
                  <Text key={task.id} style={[styles.linkedTask, task.done && styles.stepTextDone]} numberOfLines={1}>{task.done ? "✓" : "•"} {task.title}</Text>
                ))}
              </Pressable>
            ) : null}

            <View style={styles.row}>
              <TextInput
                value={stepDrafts[project.id] ?? ""}
                onChangeText={(text) => setStepDrafts((current) => ({ ...current, [project.id]: text }))}
                placeholder={t("خطوة جديدة", "New step")}
                placeholderTextColor={palette.muted}
                style={styles.input}
                onSubmitEditing={() => {
                  patch(project.id, (current) => addStep(current, stepDrafts[project.id] ?? ""));
                  setStepDrafts((current) => ({ ...current, [project.id]: "" }));
                }}
                returnKeyType="done"
              />
              <Pressable
                onPress={() => {
                  patch(project.id, (current) => addStep(current, stepDrafts[project.id] ?? ""));
                  setStepDrafts((current) => ({ ...current, [project.id]: "" }));
                }}
                style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
              >
                <MaterialIcons name="add" size={18} color={palette.cyan} />
              </Pressable>
            </View>

            <View style={styles.actions}>
              {project.status !== "active" ? (
                <Pressable onPress={() => setStatus(project, "active")} style={styles.chip}>
                  <Text style={styles.chipText}>{t("رجّعه شغال", "Resume")}</Text>
                </Pressable>
              ) : (
                <Pressable onPress={() => setStatus(project, "paused")} style={styles.chip}>
                  <Text style={styles.chipText}>{t("وقّفه", "Pause")}</Text>
                </Pressable>
              )}
              {project.status !== "done" ? (
                <Pressable onPress={() => setStatus(project, "done")} style={styles.chip}>
                  <Text style={styles.chipText}>{t("خلص", "Finish")}</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => onChange(projects.filter((item) => item.id !== project.id))} style={[styles.chip, styles.chipDanger]}>
                <Text style={[styles.chipText, styles.chipDangerText]}>{t("حذف", "Delete")}</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 120, gap: 12 },
  head: { gap: 3 },
  title: { color: palette.ink, fontSize: 18, fontWeight: "900", textAlign: "right" },
  muted: { color: palette.muted, fontSize: 11.5, textAlign: "right" },
  card: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.border, borderRadius: 18, padding: 14, gap: 10 },
  cardDone: { opacity: 0.75 },
  cardTitle: { color: palette.ink, fontSize: 13.5, fontWeight: "900", textAlign: "right" },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  input: { flex: 1, minHeight: 40, borderRadius: 10, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.raised, color: palette.ink, paddingHorizontal: 10, fontSize: 12.5, textAlign: "right" },
  primary: { flexDirection: "row-reverse", alignItems: "center", gap: 5, backgroundColor: palette.cyan, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 11 },
  primaryText: { color: palette.canvas, fontSize: 12.5, fontWeight: "800" },
  pressed: { opacity: 0.85 },
  startCard: { backgroundColor: palette.card, borderRadius: 20, borderWidth: 1, borderColor: "rgba(45,212,191,0.24)", padding: 15, gap: 11 },
  startHead: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  startIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.12)" },
  startTitle: { color: palette.ink, fontSize: 15, fontWeight: "900", textAlign: "right" },
  startHint: { color: palette.muted, fontSize: 10.5, lineHeight: 16, marginTop: 3, textAlign: "right" },
  startLabel: { color: palette.muted, fontSize: 9.5, fontWeight: "900", textAlign: "right" },
  stepsGuide: { gap: 7, backgroundColor: "rgba(255,255,255,0.03)", borderRadius: 14, borderWidth: 1, borderColor: "rgba(255,255,255,0.06)", padding: 11 },
  guideRow: { flexDirection: "row-reverse", alignItems: "center", gap: 9 },
  guideBadge: { width: 22, height: 22, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.14)" },
  guideNumber: { color: palette.cyan, fontSize: 11, fontWeight: "900" },
  guideText: { flex: 1, color: palette.ink, fontSize: 10.5, lineHeight: 16, textAlign: "right" },
  templateGrid: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  templateTile: { flexBasis: "31%", flexGrow: 1, minHeight: 104, borderRadius: 15, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", backgroundColor: "rgba(255,255,255,0.03)", padding: 10, gap: 6, alignItems: "center", justifyContent: "center" },
  templateIcon: { width: 32, height: 32, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(45,212,191,0.12)" },
  templateTitle: { color: palette.ink, fontSize: 10.5, fontWeight: "900", textAlign: "center", lineHeight: 15 },
  templateMeta: { color: palette.muted, fontSize: 8.5, textAlign: "center" },
  empty: { alignItems: "center", gap: 8, paddingVertical: 24 },
  emptyText: { color: palette.muted, fontSize: 11.5, textAlign: "center", lineHeight: 18 },
  projectHead: { flexDirection: "row-reverse", alignItems: "flex-start", gap: 8 },
  projectTitleWrap: { flex: 1, gap: 2 },
  projectTitle: { color: palette.ink, fontSize: 14, fontWeight: "800", textAlign: "right" },
  statusPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8, backgroundColor: palette.raised, borderWidth: 1, borderColor: palette.border },
  statusActive: { backgroundColor: "rgba(45,212,191,0.16)", borderColor: palette.cyan },
  statusDone: { backgroundColor: "rgba(242,193,78,0.14)", borderColor: palette.amber },
  statusText: { color: palette.muted, fontSize: 9.5, fontWeight: "900" },
  statusTextActive: { color: palette.cyan },
  linkedCard: { backgroundColor: palette.raised, borderRadius: 10, borderWidth: 1, borderColor: palette.border, padding: 9, gap: 3, marginTop: 4 },
  linkedTitle: { color: palette.cyan, fontSize: 11, fontWeight: "800", textAlign: "right" },
  linkedTask: { color: palette.ink, fontSize: 11, textAlign: "right" },
  bar: { height: 6, borderRadius: 4, backgroundColor: palette.raised, overflow: "hidden" },
  barFill: { height: 6, borderRadius: 4, backgroundColor: palette.cyan },
  nextLine: { color: palette.emerald, fontSize: 11, textAlign: "right" },
  stepRow: { flexDirection: "row-reverse", alignItems: "center", gap: 8, paddingVertical: 6, borderTopWidth: 1, borderColor: "rgba(255,255,255,0.06)" },
  stepText: { flex: 1, color: palette.ink, fontSize: 12.5, textAlign: "right" },
  stepTextDone: { color: palette.muted, textDecorationLine: "line-through" },
  iconBtn: { width: 40, height: 40, borderRadius: 10, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.raised, alignItems: "center", justifyContent: "center" },
  actions: { flexDirection: "row-reverse", gap: 8, flexWrap: "wrap" },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.raised },
  chipText: { color: palette.muted, fontSize: 11, fontWeight: "800" },
  chipDanger: { borderColor: "rgba(239,83,80,0.5)" },
  chipDangerText: { color: palette.coral },
});

import AsyncStorage from "@react-native-async-storage/async-storage";

/** مشروع: اسم، خطوات بتتعلّم عليها، وحالة. كل حاجة محفوظة على الجهاز. */
export type ProjectStep = { id: string; title: string; done: boolean };

export type ProjectStatus = "active" | "paused" | "done";

export type Project = {
  id: string;
  name: string;
  note?: string;
  status: ProjectStatus;
  steps: ProjectStep[];
  createdAt: number;
  updatedAt: number;
  /** السنة اللي الهدف مربوط بيها. null أو مش موجود = هدف مفتوح من غير سنة. */
  year?: number | null;
  /** النتيجة النهائية اللي الهدف بيوصلها بكلام المستخدم. */
  outcome?: string;
  /** العادات اللي بتخدم الهدف (معرّفات عادات موجودة). */
  habitIds?: string[];
  completedAt?: number;
};

const KEY = "omni.projects.v1";

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, { ar: string; en: string }> = {
  active: { ar: "شغال", en: "Active" },
  paused: { ar: "واقف", en: "Paused" },
  done: { ar: "خلص", en: "Done" },
};

export function projectProgress(project: Project) {
  const total = project.steps.length;
  const done = project.steps.filter((step) => step.done).length;
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

/** الخطوة اللي بعدها في المشروع، أو null لو كل الخطوات خلصت أو مفيش خطوات. */
export function nextStep(project: Project): ProjectStep | null {
  return project.steps.find((step) => !step.done) ?? null;
}

/** الشغال الأول، وبعده الواقف، والمخلص آخر واحد — وكل مجموعة الأحدث تعديلًا الأول. */
export function sortProjects(projects: Project[]): Project[] {
  const rank: Record<ProjectStatus, number> = { active: 0, paused: 1, done: 2 };
  return [...projects].sort((left, right) => {
    if (rank[left.status] !== rank[right.status]) return rank[left.status] - rank[right.status];
    return right.updatedAt - left.updatedAt;
  });
}

export function makeProject(name: string, now = Date.now()): Project | null {
  const clean = name.trim();
  if (!clean) return null;
  return { id: `project-${now}`, name: clean, status: "active", steps: [], createdAt: now, updatedAt: now };
}

/** هدف جديد: نفس المشروع، بس ممكن يكون مربوط بسنة ونتيجة نهائية وعادات بتخدمه. */
export function makeGoal(input: { name: string; outcome?: string; year?: number | null; habitIds?: string[]; steps?: string[] }, now = Date.now()): Project | null {
  const base = makeProject(input.name, now);
  if (!base) return null;
  return {
    ...base,
    year: input.year ?? null,
    outcome: input.outcome?.trim() || undefined,
    habitIds: input.habitIds?.filter(Boolean) ?? [],
    steps: (input.steps ?? []).map((title, index) => ({ id: `step-${now}-${index}`, title: title.trim(), done: false })).filter((step) => step.title.length > 0),
  };
}

/** الهدف مربوط بسنة معيّنة؟ (الهدف المفتوح مالوش سنة). */
export function isYearGoal(project: Project, year: number): boolean {
  return project.year === year;
}

export function goalKind(project: Project, year: number): "year" | "open" {
  return isYearGoal(project, year) ? "year" : "open";
}

export function toggleStep(project: Project, stepId: string, now = Date.now()): Project {
  return {
    ...project,
    updatedAt: now,
    steps: project.steps.map((step) => (step.id === stepId ? { ...step, done: !step.done } : step)),
  };
}

export function addStep(project: Project, title: string, now = Date.now()): Project {
  const clean = title.trim();
  if (!clean) return project;
  return {
    ...project,
    updatedAt: now,
    steps: [...project.steps, { id: `step-${now}`, title: clean, done: false }],
  };
}

export async function loadProjects(): Promise<Project[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is Project => Boolean(item && typeof item === "object" && typeof (item as Project).id === "string" && typeof (item as Project).name === "string")).map((item) => ({
      ...item,
      status: item.status === "paused" || item.status === "done" ? item.status : "active",
      steps: Array.isArray(item.steps) ? item.steps.filter((step) => step && typeof step.title === "string") : [],
      createdAt: Number(item.createdAt) || Date.now(),
      updatedAt: Number(item.updatedAt) || Date.now(),
    }));
  } catch {
    return [];
  }
}

export async function saveProjects(projects: Project[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(projects)).catch(() => undefined);
}

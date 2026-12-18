import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(async (key: string) => store.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => { store.set(key, value); }),
    removeItem: vi.fn(async (key: string) => { store.delete(key); }),
  },
}));

const { addStep, loadProjects, makeProject, nextStep, projectProgress, saveProjects, sortProjects, toggleStep } = await import("../lib/projects-store");

describe("projects", () => {
  beforeEach(() => store.clear());

  it("makes a project from a name and refuses an empty one", () => {
    expect(makeProject("   ")).toBeNull();
    const project = makeProject("  تطبيق الموبايل ", 1000);
    expect(project?.name).toBe("تطبيق الموبايل");
    expect(project?.status).toBe("active");
    expect(project?.steps).toEqual([]);
    expect(project?.createdAt).toBe(1000);
  });

  it("counts progress and names the next step", () => {
    let project = makeProject("مشروع", 1000)!;
    project = addStep(project, "أول خطوة", 1001);
    project = addStep(project, "تاني خطوة", 1002);
    expect(projectProgress(project)).toEqual({ done: 0, total: 2, percent: 0 });
    expect(nextStep(project)?.title).toBe("أول خطوة");
    project = toggleStep(project, project.steps[0].id, 1003);
    expect(projectProgress(project)).toEqual({ done: 1, total: 2, percent: 50 });
    expect(nextStep(project)?.title).toBe("تاني خطوة");
    project = toggleStep(project, project.steps[1].id, 1004);
    expect(nextStep(project)).toBeNull();
    expect(projectProgress(project).percent).toBe(100);
  });

  it("keeps a project with no steps at zero instead of dividing by nothing", () => {
    const project = makeProject("فاضي", 1000)!;
    expect(projectProgress(project)).toEqual({ done: 0, total: 0, percent: 0 });
    expect(nextStep(project)).toBeNull();
  });

  it("puts running projects first, then paused, then finished", () => {
    const base = makeProject("أ", 1000)!;
    const paused = { ...makeProject("ب", 1001)!, status: "paused" as const };
    const done = { ...makeProject("ج", 1002)!, status: "done" as const };
    const ordered = sortProjects([done, paused, base]);
    expect(ordered.map((item) => item.name)).toEqual(["أ", "ب", "ج"]);
  });

  it("saves and reads back, and survives a broken entry", async () => {
    const project = addStep(makeProject("مشروع", 1000)!, "خطوة", 1001);
    await saveProjects([project]);
    const loaded = await loadProjects();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].name).toBe("مشروع");
    expect(loaded[0].steps[0].title).toBe("خطوة");
    store.set("omni.projects.v1", "not json");
    expect(await loadProjects()).toEqual([]);
  });
});

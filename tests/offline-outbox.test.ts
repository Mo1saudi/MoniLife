import { beforeEach, describe, expect, it, vi } from "vitest";

const disk = new Map<string, string>();
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => disk.get(key) ?? null,
    setItem: async (key: string, value: string) => { disk.set(key, value); },
  },
}));
import {
  acknowledgeLifeSnapshot,
  enqueueLifeSnapshot,
  loadOmniLifeData,
  readCloudRevision,
  readPendingLifeSnapshots,
  replaceCleanLocalSnapshot,
} from "../lib/life-data-storage";

const scope = "owner@example.test";
const snapshot = (title: string) => ({ tasks: [{ id: "t1", title }], habits: [], ideas: [], subscriptions: [], habitCompletionCounts: {}, dailyEnergy: "high", dailyMood: "good" });

describe("offline edits survive a restart and upload once", () => {
  beforeEach(() => disk.clear());

  it("keeps the offline edit on disk and in the outbox", async () => {
    await enqueueLifeSnapshot(scope, snapshot("مهمة أوفلاين") as never, true);
    // "restart": read both stores fresh, exactly what the app does on launch.
    const local = await loadOmniLifeData(scope);
    const pending = await readPendingLifeSnapshots(scope);
    expect((local as { tasks: { title: string }[] }).tasks[0].title).toBe("مهمة أوفلاين");
    expect(pending).toHaveLength(1);
    expect((pending[0].snapshot as unknown as { tasks: { title: string }[] }).tasks[0].title).toBe("مهمة أوفلاين");
  });

  it("removes exactly one queued upload when the server accepts it", async () => {
    await enqueueLifeSnapshot(scope, snapshot("أول") as never, true);
    await enqueueLifeSnapshot(scope, snapshot("تاني") as never, true);
    const [first] = await readPendingLifeSnapshots(scope);
    await acknowledgeLifeSnapshot(scope, first.id, 7);
    const left = await readPendingLifeSnapshots(scope);
    expect(left).toHaveLength(1);
    expect(await readCloudRevision(scope)).toBe(7);
  });

  it("does not queue anything when nothing changed", async () => {
    await enqueueLifeSnapshot(scope, snapshot("نفس الحاجة") as never, false);
    expect(await readPendingLifeSnapshots(scope)).toHaveLength(0);
  });

  it("refuses a restore that would overwrite a newer local edit", async () => {
    const previous = snapshot("قديم");
    await enqueueLifeSnapshot(scope, previous as never, true);
    await enqueueLifeSnapshot(scope, snapshot("أحدث") as never, true);
    const replaced = await replaceCleanLocalSnapshot(scope, previous as never, snapshot("من السحابة") as never);
    expect(replaced).toBe(false);
  });
});

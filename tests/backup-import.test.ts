import { expect, it } from "vitest";
import { mergeImportRows, readImportRows } from "../lib/backup-import";
const task = { id: "one", title: "مهمة", detail: "", energy: "medium", done: false, reschedules: 0 };
const read = (tasks: unknown[]) => readImportRows(JSON.stringify({ schemaVersion: 1, data: { tasks } }));
it("adds only new records, keeps device conflicts, and strips device-specific notification IDs", () => {
  const current = { tasks: [{ ...task, title: "Edited on device" }], habits: [], ideas: [], subscriptions: [], habitCompletionCounts: {}, dailyEnergy: "high", dailyMood: "good" };
  const result = mergeImportRows(current, read([task, { ...task, id: "two", reminderNotificationIds: ["old-device"] }, { ...task, id: "two" }]));
  expect(result.total).toBe(1);
  expect(result.merged.tasks).toEqual([current.tasks[0], { ...task, id: "two" }]);
  expect(current.tasks).toHaveLength(1);
});
it("rejects malformed entries before allowing any import", () => {
  expect(() => read([{ ...task, done: "false" }])).toThrow("format");
  expect(() => readImportRows('{"schemaVersion":2,"data":{}}')).toThrow("format");
});

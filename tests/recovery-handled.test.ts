import { describe, expect, it } from "vitest";

import { isRecoveryHandled } from "../lib/recovery-handled";

describe("recovery card dismissals", () => {
  const scheduled = "2026-12-21T09:00:00.000Z";

  it("shows the card when the item was never handled", () => {
    expect(isRecoveryHandled({}, "task-1", scheduled)).toBe(false);
  });

  it("hides the card after the user pressed either button", () => {
    const map = { "task-1": "2026-12-22T21:00:00.000Z" };
    expect(isRecoveryHandled(map, "task-1", scheduled)).toBe(true);
  });

  it("shows it again when the item was rescheduled after the dismissal", () => {
    const map = { "task-1": "2026-12-22T21:00:00.000Z" };
    expect(isRecoveryHandled(map, "task-1", "2026-12-23T09:00:00.000Z")).toBe(false);
  });

  it("keeps habits handled even without a schedule", () => {
    const map = { "habit-1": "2026-12-22T21:00:00.000Z" };
    expect(isRecoveryHandled(map, "habit-1")).toBe(true);
    expect(isRecoveryHandled(map, "habit-2")).toBe(false);
  });

  it("ignores a broken timestamp instead of hiding the card forever", () => {
    expect(isRecoveryHandled({ "task-1": "not-a-date" }, "task-1", scheduled)).toBe(false);
  });
});

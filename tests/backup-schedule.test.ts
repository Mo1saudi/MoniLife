import { describe, expect, it } from "vitest";

import { shouldRunWeeklyBackup } from "../lib/backup-schedule";

const now = new Date("2026-12-19T08:00:00Z");

describe("weekly backup schedule", () => {
  it("takes a backup when the account never had one", () => {
    expect(shouldRunWeeklyBackup(null, now)).toBe(true);
  });

  it("waits a full week", () => {
    expect(shouldRunWeeklyBackup("2026-12-13T08:00:00Z", now)).toBe(false);
    expect(shouldRunWeeklyBackup("2026-12-12T08:00:00Z", now)).toBe(true);
  });

  it("treats a broken timestamp as never backed up", () => {
    expect(shouldRunWeeklyBackup("not-a-date", now)).toBe(true);
  });
});

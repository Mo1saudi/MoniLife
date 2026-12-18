import { describe, expect, it } from "vitest";

import { BUNDLED_CHANGELOG, formatChangelogDate, mergeChangelog, normalizeChangelog } from "../lib/changelog";
import appConfig from "../app.config";

describe("what's new", () => {
  it("keeps the newest release first and the bundled file is the single source", () => {
    const entries = BUNDLED_CHANGELOG.entries;
    expect(entries.length).toBeGreaterThan(0);
    for (let index = 1; index < entries.length; index += 1) {
      expect(entries[index - 1].versionCode).toBeGreaterThan(entries[index].versionCode);
    }
    expect(entries[0].version).toBe(appConfig.version);
  });

  it("takes a newer release from the remote copy without repeating an older one", () => {
    const bundled = { updatedAt: "2026-12-18", entries: [{ version: "1.0.111", versionCode: 10111, date: "2026-12-18", items: ["أ"] }] };
    const remote = {
      updatedAt: "2026-12-25",
      entries: [
        { version: "1.0.112", versionCode: 10112, date: "2026-12-25", items: ["ب"] },
        { version: "1.0.111", versionCode: 10111, date: "2026-12-18", items: ["أ", "جديد"] },
      ],
    };
    const merged = mergeChangelog(bundled, remote);
    expect(merged.entries.map((entry) => entry.version)).toEqual(["1.0.112", "1.0.111"]);
    expect(merged.entries[1].items).toEqual(["أ", "جديد"]);
  });

  it("falls back to the bundled copy when the remote copy is unusable", () => {
    expect(mergeChangelog(BUNDLED_CHANGELOG, null).entries.length).toBe(BUNDLED_CHANGELOG.entries.length);
    expect(normalizeChangelog({ entries: [{ version: "", versionCode: 1, items: ["x"] }] })).toBeNull();
    expect(normalizeChangelog({ entries: [{ version: "1.0.1", versionCode: 10001, items: [] }] })).toBeNull();
  });

  it("writes the date in Arabic for the screen", () => {
    expect(formatChangelogDate({ version: "1.0.111", versionCode: 10111, date: "2026-12-18", items: ["x"] })).toBe("18 ديسمبر 2026");
  });
});

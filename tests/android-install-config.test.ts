import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const appConfig = readFileSync("app.config.ts", "utf8");

describe("Android installation replacement configuration", () => {
  it("keeps the display version, the integer versionCode, and the bundled build info in sync", async () => {
    const versionName = /^\s*version:\s*"([^"]+)"/m.exec(appConfig)?.[1] ?? "";
    const versionCode = /^\s*versionCode:\s*(\d+)/m.exec(appConfig)?.[1] ?? "";
    expect(versionName).toMatch(/^\d+\.\d+\.\d+$/);
    expect(Number(versionCode)).toBeGreaterThan(0);
    const { BUILD_VERSION_CODE, BUILD_VERSION_NAME } = await import("../shared/build-info");
    expect(BUILD_VERSION_NAME).toBe(versionName);
    expect(BUILD_VERSION_CODE).toBe(Number(versionCode));
  });

  it("keeps the stable package and universal phone ABIs", () => {
    expect(appConfig).toContain('const rawBundleId = "com.app.omnilifecenter"');
    expect(appConfig).toContain('buildArchs: ["armeabi-v7a", "arm64-v8a"]');
  });
});

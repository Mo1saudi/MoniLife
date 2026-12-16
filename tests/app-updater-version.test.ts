import { beforeEach, describe, expect, it, vi } from "vitest";

const embeddedConfig: { version: string; android: { versionCode: number } } = { version: "1.0.90", android: { versionCode: 10090 } };

vi.mock("expo-constants", () => ({
  default: {
    get expoConfig() {
      return embeddedConfig;
    },
  },
}));
vi.mock("expo-file-system/legacy", () => ({}));
vi.mock("expo-intent-launcher", () => ({ startActivityAsync: vi.fn() }));
vi.mock("react-native", () => ({
  Platform: { OS: "android" },
  Linking: { openURL: vi.fn(async () => undefined) },
  AppState: { addEventListener: vi.fn(() => ({ remove: vi.fn() })) },
}));

const { BUILD_VERSION_CODE, BUILD_VERSION_NAME } = await import("../shared/build-info");
const { currentVersionCode, currentVersionName, isNewer } = await import("../lib/app-updater");

const manifest = (versionCode: number) => ({ versionCode, versionName: `code-${versionCode}`, apkUrl: "https://example.test/app.apk" });

describe("installed version detection", () => {
  beforeEach(() => {
    // The APK that shipped 1.0.91 carries an assets/app.config still saying 1.0.90.
    embeddedConfig.version = "1.0.90";
    embeddedConfig.android.versionCode = 10090;
  });

  it("trusts the bundle version over a stale embedded app.config", () => {
    expect(currentVersionCode()).toBe(BUILD_VERSION_CODE);
    expect(currentVersionName()).toBe(BUILD_VERSION_NAME);
  });

  it("does not offer the version that is already installed", () => {
    expect(isNewer(manifest(BUILD_VERSION_CODE))).toBe(false);
    expect(isNewer(manifest(BUILD_VERSION_CODE - 1))).toBe(false);
    expect(isNewer(manifest(BUILD_VERSION_CODE + 1))).toBe(true);
  });

  it("still reads the embedded config when it is the newer of the two", () => {
    // Written relative to the bundle so a version bump cannot break the intent of the test:
    // the embedded config here is the newer of the two.
    embeddedConfig.version = "9.9.9";
    embeddedConfig.android.versionCode = BUILD_VERSION_CODE + 1;
    expect(currentVersionCode()).toBe(BUILD_VERSION_CODE + 1);
    expect(currentVersionName()).toBe("9.9.9");
  });

  it("falls back to the display version when the config has no integer code", () => {
    embeddedConfig.version = "1.1.0";
    embeddedConfig.android.versionCode = 0;
    expect(currentVersionCode()).toBe(Math.max(10100, BUILD_VERSION_CODE));
  });
});

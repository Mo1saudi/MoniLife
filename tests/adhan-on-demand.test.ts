import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/adhan-bundled", () => ({ BUNDLED_ADHAN_FILES: { full: 101, short: 102 } }));

import { ADHAN_CATALOG, BUNDLED_ADHAN_ID, adhanEntry, adhanFileName, adhanPlaybackSource, adhanRemoteUrl, isBundledAdhan } from "../lib/adhan-library";

describe("adhan sounds download on demand", () => {
  it("keeps exactly one bundled default", () => {
    const bundled = ADHAN_CATALOG.filter((entry) => entry.bundled).map((entry) => entry.id);
    expect(bundled).toEqual([BUNDLED_ADHAN_ID]);
    expect(isBundledAdhan(BUNDLED_ADHAN_ID)).toBe(true);
    expect(isBundledAdhan("madinah")).toBe(false);
  });

  it("gives every other sound a stable download address", () => {
    for (const entry of ADHAN_CATALOG.filter((item) => !item.bundled)) {
      expect(adhanRemoteUrl(entry.id, "full")).toBe(
        `https://github.com/Mo1saudi/omni-life-updates/releases/download/adhan-audio-v1/${entry.id}.m4a`,
      );
      expect(adhanRemoteUrl(entry.id, "short")).toBe(
        `https://github.com/Mo1saudi/omni-life-updates/releases/download/adhan-audio-v1/${entry.id}-short.m4a`,
      );
    }
  });

  it("names the downloaded file exactly like the native player expects", () => {
    expect(adhanFileName("madinah", "full")).toBe("madinah.m4a");
    expect(adhanFileName("madinah", "short")).toBe("madinah-short.m4a");
  });

  it("falls back to the bundled sound when the chosen one is not on the device", () => {
    const bundledFull = adhanEntry(BUNDLED_ADHAN_ID).full;
    const source = adhanPlaybackSource("madinah", "full");
    expect(typeof source).toBe("number");
    expect(source).toBe(bundledFull);
  });

  it("plays the downloaded file when it is there", () => {
    const source = adhanPlaybackSource("madinah", "full", "file:///data/user/0/com.app.omnilifecenter/files/adhan/madinah.m4a");
    expect(source).toEqual({ uri: "file:///data/user/0/com.app.omnilifecenter/files/adhan/madinah.m4a" });
  });
});

describe("1.0.129 — الترقية والافتراضي", () => {
  it("الصوت الافتراضي في الإعدادات هو الصوت المضمّن، فالتشغيل الأول أوفلاين مسموع", async () => {
    const { DEFAULT_PRAYER_SETTINGS } = await import("../lib/prayer-settings");
    const { isBundledAdhan } = await import("../lib/adhan-library");
    expect(isBundledAdhan(DEFAULT_PRAYER_SETTINGS.adhanId)).toBe(true);
  });

  it("اختيار المستخدم من 1.0.128 بيفضل زي ما هو بعد الترقية", async () => {
    const { normalizePrayerSettings } = await import("../lib/prayer-settings");
    const stored = { adhanId: "madinah", adhanSound: "short", methodId: "egyptian", placeId: "cairo" };
    const settings = normalizePrayerSettings(stored);
    expect(settings.adhanId).toBe("madinah");
    expect(settings.adhanSound).toBe("short");
  });

  it("مسار الـmanifest التاني مش بيعتمد على أحدث إصدار في ريبو التحديثات", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync("lib/app-updater.ts", "utf8");
    // إصدار الأصوات (adhan-audio-*) بيبقى أحدث إصدار، فلو الـfallback اتسند على releases/latest هيرجع 404.
    expect(source).toContain("cdn.jsdelivr.net/gh/Mo1saudi/omni-life-updates@main/version.json");
    const order = source.indexOf("UPDATE_MANIFEST_URLS = [");
    const list = source.slice(order, source.indexOf("]", order));
    expect(list.indexOf("UPDATE_MANIFEST_URL")).toBeLessThan(list.indexOf("UPDATE_MANIFEST_CDN_URL"));
    expect(list.indexOf("UPDATE_MANIFEST_CDN_URL")).toBeLessThan(list.indexOf("UPDATE_MANIFEST_FALLBACK_URL"));
  });
});

describe("1.0.130 — كل صوت بيشغّل تسجيله", () => {
  it("صوت مش مضمّن ومش على الجهاز لازم يتنزّل قبل التشغيل (مش يرجع للمضمّن)", async () => {
    const { adhanNeedsDownload, BUNDLED_ADHAN_ID } = await import("../lib/adhan-library");
    expect(adhanNeedsDownload("madinah", null)).toBe(true);
    expect(adhanNeedsDownload("tablawi", null)).toBe(true);
    expect(adhanNeedsDownload(BUNDLED_ADHAN_ID, null)).toBe(false);
    expect(adhanNeedsDownload("madinah", "file:///data/user/0/x/files/adhan/madinah.m4a")).toBe(false);
  });

  it("كل صوت في المكتبة له رابط وملف باسم مختلف", async () => {
    const { ADHAN_CATALOG, adhanFileName, adhanRemoteUrl } = await import("../lib/adhan-library");
    const names = new Set(ADHAN_CATALOG.map((entry) => adhanFileName(entry.id, "full")));
    const urls = new Set(ADHAN_CATALOG.map((entry) => adhanRemoteUrl(entry.id, "full")));
    expect(names.size).toBe(ADHAN_CATALOG.length);
    expect(urls.size).toBe(ADHAN_CATALOG.length);
  });
});

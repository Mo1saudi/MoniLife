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

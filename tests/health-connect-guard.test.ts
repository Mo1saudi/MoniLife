import { afterEach, describe, expect, it, vi } from "vitest";

import { METRIC_ORDER } from "../lib/health-metrics";

/**
 * التطبيق بيركب من أندرويد 7، ومكتبة Health Connect بتطلب 26. الحماية في الكود: تحت API 26
 * مابنلمسش الموديول خالص، والنتيجة إن الكارت يقول «مش متاح» بدل ما التطبيق يقع.
 */
async function loadWithSdk(version: number) {
  vi.resetModules();
  vi.doMock("react-native", () => ({ Platform: { OS: "android", Version: version } }));
  return import("../lib/health-connect");
}

afterEach(() => {
  vi.doUnmock("react-native");
  vi.resetModules();
});

describe("Health Connect on an old Android", () => {
  it("reports unavailable below API 26 without touching the native module", async () => {
    const { healthConnectInfo, connectHealthConnect } = await loadWithSdk(24);
    const info = await healthConnectInfo();
    expect(info.status).toBe("unavailable");
    expect(info.granted).toEqual([]);
    expect(info.missing).toHaveLength(METRIC_ORDER.length);
    const attempted = await connectHealthConnect();
    expect(attempted.status).toBe("unavailable");
  });

  it("still reports unavailable on API 26 and 27, where the Health Connect app itself cannot exist", async () => {
    for (const sdk of [26, 27]) {
      const { healthConnectInfo } = await loadWithSdk(sdk);
      const info = await healthConnectInfo();
      // المكتبة موجودة من 26، بس مفيش Health Connect على الجهاز، فالنتيجة نفسها: مش متاح.
      expect(info.status).toBe("unavailable");
    }
  });
});

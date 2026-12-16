import { describe, expect, it } from "vitest";

import { arabicMinutes } from "@/lib/arabic-durations";

describe("arabicMinutes", () => {
  it("uses the singular for one and for eleven and up", () => {
    expect(arabicMinutes(1)).toBe("دقيقة");
    expect(arabicMinutes(11)).toBe("11 دقيقة");
    expect(arabicMinutes(30)).toBe("30 دقيقة");
    expect(arabicMinutes(59)).toBe("59 دقيقة");
  });

  it("uses the dual for two", () => {
    expect(arabicMinutes(2)).toBe("دقيقتين");
  });

  it("uses the plural from three to ten", () => {
    expect(arabicMinutes(3)).toBe("3 دقايق");
    expect(arabicMinutes(5)).toBe("5 دقايق");
    expect(arabicMinutes(10)).toBe("10 دقايق");
  });
});

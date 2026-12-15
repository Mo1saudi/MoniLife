import { describe, expect, it } from "vitest";

import { ONBOARDING_TOUR } from "../lib/onboarding-tour";

describe("first-launch onboarding tour", () => {
  it("guides new Arabic users through the core OMNI LIFE workflows", () => {
    expect(ONBOARDING_TOUR).toHaveLength(8);
    expect(ONBOARDING_TOUR.map((slide) => slide.title)).toEqual(expect.arrayContaining([
      "مرحبًا بك في OMNI LIFE",
      "خطط وأنجز بدون ضغط",
      "افهم مالك بوضوح",
      "اعتنِ بعلاقاتك وأفكارك",
      "تنبيهات تساعدك لا تزعجك",
      "اربط Telegram بأمان",
      "الصلاحيات تحت سيطرتك",
      "ابدأ بخطوة واحدة",
    ]));
    expect(ONBOARDING_TOUR.every((slide) => slide.highlights.length === 3)).toBe(true);
  });
});

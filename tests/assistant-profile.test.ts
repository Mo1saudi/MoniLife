import { describe, expect, it } from "vitest";

import { ASSISTANT_QUESTIONS, isRepeatedSuggestion, normalizeProfile, profileComplete, profilePromptLine, pushSuggestionHistory, suggestionFingerprint } from "@/lib/assistant-profile";

describe("assistant profile", () => {
  it("has five short questions with 3-4 options each", () => {
    expect(ASSISTANT_QUESTIONS.length).toBe(5);
    for (const question of ASSISTANT_QUESTIONS) {
      expect(question.options.length).toBeGreaterThanOrEqual(3);
      expect(question.options.length).toBeLessThanOrEqual(4);
    }
  });

  it("keeps only known answers", () => {
    const profile = normalizeProfile({ dayShape: "early", freeTime: "nonsense", blocker: "phone" });
    expect(profile.dayShape).toBe("early");
    expect(profile.blocker).toBe("phone");
    expect(profile.freeTime).toBeUndefined();
    expect(profileComplete(profile)).toBe(false);
  });

  it("builds a prompt line from the answers", () => {
    const profile = normalizeProfile({ dayShape: "early", freeTime: "m30" });
    expect(profilePromptLine(profile)).toContain("مزدحم من الصبح");
    expect(profilePromptLine(profile)).toContain("30 دقيقة");
  });

  it("treats the same suggestion as a repeat", () => {
    const recent = ["اقرأ 10 صفحات قبل النوم كل يوم"];
    expect(isRepeatedSuggestion("اقرأ 10 صفحات قبل النوم كل يوم!", recent)).toBe(true);
    expect(isRepeatedSuggestion("امشي 20 دقيقة بعد العصر", recent)).toBe(false);
  });

  it("keeps only the last five suggestions without duplicates", () => {
    let history: string[] = [];
    for (const item of ["أ", "ب", "ج", "د", "ه", "و"]) history = pushSuggestionHistory(history, item);
    expect(history).toHaveLength(5);
    expect(history[0]).toBe("و");
    history = pushSuggestionHistory(history, "و");
    expect(history.filter((item) => suggestionFingerprint(item) === suggestionFingerprint("و"))).toHaveLength(1);
  });
});

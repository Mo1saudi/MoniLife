import { describe, expect, it } from "vitest";

import { parseExercisesVisible, serializeExercisesVisible } from "../lib/fitness-prefs";

describe("exercises visibility", () => {
  it("is on by default so nothing disappears for existing users", () => {
    expect(parseExercisesVisible(null)).toBe(true);
    expect(parseExercisesVisible("")).toBe(true);
  });

  it("stays off only when the user turned it off", () => {
    expect(parseExercisesVisible("false")).toBe(false);
    expect(serializeExercisesVisible(false)).toBe("false");
    expect(serializeExercisesVisible(true)).toBe("true");
    expect(parseExercisesVisible(serializeExercisesVisible(true))).toBe(true);
  });
});

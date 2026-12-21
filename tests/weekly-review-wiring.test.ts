import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * الشيت مش بيتفتح من غير تلات حاجات متوصّلة: مدخل بينده الدالة، الدالة بتغيّر الحالة،
 * والشيت متعرّض بالحالة دي. الاختبار ده بيمسك أي واحدة منهم لو اتكسرت.
 */
const shell = readFileSync(resolve(process.cwd(), "components/omni-life-center.tsx"), "utf8");
const hub = readFileSync(resolve(process.cwd(), "components/me-hub-view.tsx"), "utf8");
const sheet = readFileSync(resolve(process.cwd(), "components/weekly-review-text-view.tsx"), "utf8");

describe("weekly review sheet wiring", () => {
  it("opens from the Me hub row", () => {
    expect(hub).toContain("onOpenWeeklyReview");
    expect(shell).toContain("onOpenWeeklyReview={() =>");
    expect(shell).toContain("setWeeklyVoiceOpen(true)");
  });

  it("is mounted with the state that the button sets", () => {
    expect(shell).toContain("<WeeklyReviewTextView visible={weeklyVoiceOpen}");
    expect(shell).toContain("onClose={() => setWeeklyVoiceOpen(false)}");
  });

  it("shows the three reflection questions inside the sheet", () => {
    expect(sheet).toContain("WEEKLY_REFLECTION_QUESTIONS");
    expect(sheet).toContain("saveWeeklyReflection");
  });

  it("does not close itself on the same tap that opens it", () => {
    expect(sheet).toContain("canDismiss");
  });
});

import { describe, expect, it } from "vitest";

import { nextTaskOccurrence } from "@/lib/task-recurrence";

const at = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m - 1, d, h, min, 0);

describe("next task occurrence", () => {
  it("moves a daily task one day forward, keeping the clock time", () => {
    const next = nextTaskOccurrence(at(2026, 12, 24), { kind: "daily" }, at(2026, 12, 24, 10));
    expect(next.getDate()).toBe(25);
    expect(next.getHours()).toBe(9);
  });

  it("lands on the next allowed weekday", () => {
    // الخميس ٢٤ ديسمبر ٢٠٢٦ → أيام الأحد والاتنين بس → الأحد ٢٧
    const next = nextTaskOccurrence(at(2026, 12, 24), { kind: "weekdays", days: [0, 1] }, at(2026, 12, 24, 10));
    expect(next.getDay()).toBe(0);
    expect(next.getDate()).toBe(27);
  });

  it("clamps a month-end date to the next month's last day", () => {
    const next = nextTaskOccurrence(at(2027, 1, 31), { kind: "monthly", day: 31 }, at(2027, 1, 31, 10));
    expect(next.getMonth()).toBe(1);
    expect(next.getDate()).toBe(28);
  });

  it("skips forward past a long overdue date", () => {
    const next = nextTaskOccurrence(at(2026, 12, 1), { kind: "daily" }, at(2026, 12, 20));
    expect(next.getDate()).toBe(21);
  });

  it("respects an every-N-days rule", () => {
    const next = nextTaskOccurrence(at(2026, 12, 24), { kind: "everyNDays", days: 3 }, at(2026, 12, 24, 10));
    expect(next.getDate()).toBe(27);
  });
});

import { describe, expect, it } from "vitest";

import { addPlan, markInstallmentPaid, monthlyAmount, nextDueDate, plansDueSoon, remainingAmount, remainingCount, summarizeInstallments, type InstallmentPlan, type InstallmentState } from "../lib/installments";

const plan = (over: Partial<InstallmentPlan> = {}): InstallmentPlan => ({
  id: "p1", name: "Mylo", totalAmount: 12000, count: 12, paidCount: 7, dueDay: 5, startMonth: "2026-01", ...over,
});

describe("installments math", () => {
  it("splits the total across the count", () => {
    expect(monthlyAmount(plan())).toBe(1000);
    expect(remainingAmount(plan())).toBe(5000);
    expect(remainingCount(plan())).toBe(5);
  });

  it("rounds the monthly amount to piasters", () => {
    expect(monthlyAmount(plan({ totalAmount: 1000, count: 3 }))).toBe(333.33);
  });

  it("finds the next due date from the paid count", () => {
    const today = new Date(2026, 7, 1);
    const due = nextDueDate(plan(), today);
    expect(due?.getFullYear()).toBe(2026);
    expect(due?.getMonth()).toBe(7);
    expect(due?.getDate()).toBe(5);
  });

  it("rolls to next month when the due day already passed", () => {
    const today = new Date(2026, 7, 10);
    const due = nextDueDate(plan(), today);
    expect(due?.getMonth()).toBe(8);
    expect(due?.getDate()).toBe(5);
  });

  it("returns nothing for a finished plan", () => {
    expect(nextDueDate(plan({ paidCount: 12 }), new Date(2026, 7, 1))).toBeNull();
  });

  it("lists plans due within the reminder window", () => {
    const today = new Date(2026, 7, 3);
    const state: InstallmentState = { remindDaysBefore: 2, plans: [plan({ dueDay: 5 }), plan({ id: "p2", dueDay: 20 })] };
    const soon = plansDueSoon(state, today, 2);
    expect(soon.map((item) => item.id)).toEqual(["p1"]);
  });

  it("summarises the remaining money and the nearest due date", () => {
    const state: InstallmentState = { remindDaysBefore: 2, plans: [plan(), plan({ id: "p2", name: "Halan", totalAmount: 1600, count: 4, paidCount: 3, dueDay: 12 })] };
    const summary = summarizeInstallments(state, new Date(2026, 7, 1));
    expect(summary.remaining).toBe(5400);
    expect(summary.remainingCount).toBe(6);
    expect(summary.activePlans).toBe(2);
    expect(summary.nextDue?.plan.id).toBe("p1");
  });

  it("marks a payment without going past the count", () => {
    expect(markInstallmentPaid(plan({ paidCount: 11 })).paidCount).toBe(12);
    expect(markInstallmentPaid(plan({ paidCount: 12 })).paidCount).toBe(12);
  });

  it("keeps new plans at the front", () => {
    const state = addPlan({ plans: [], remindDaysBefore: 2 }, plan({ id: "new" }));
    expect(state.plans[0].id).toBe("new");
  });
});

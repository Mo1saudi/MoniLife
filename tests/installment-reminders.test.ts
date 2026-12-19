import { it, expect } from "vitest";
import { buildInstallmentReminders } from "@/lib/installment-reminders";
import type { InstallmentPlan, InstallmentState } from "@/lib/installments";

const plan = (overrides: Partial<InstallmentPlan> = {}): InstallmentPlan => ({ id: "p1", name: "Mylo", totalAmount: 1200, count: 6, paidCount: 0, dueDay: 25, startMonth: "2026-12", ...overrides });
const state = (plans: InstallmentPlan[], remindDaysBefore = 2): InstallmentState => ({ plans, remindDaysBefore });
const today = new Date(2026, 11, 19, 12, 0, 0);

it("the reminder fires the default two days before the charge", () => {
  const reminders = buildInstallmentReminders(state([plan()]), today, true);
  expect(reminders).toHaveLength(1);
  expect(reminders[0].at.getFullYear()).toBe(2026);
  expect(reminders[0].at.getMonth()).toBe(11);
  expect(reminders[0].at.getDate()).toBe(23);
  expect(reminders[0].at.getHours()).toBe(10);
  expect(reminders[0].identifier).toBe("installment-p1-2026-12");
});

it("a plan can carry its own reminder window", () => {
  const reminders = buildInstallmentReminders(state([plan({ dueDay: 28, remindDaysBefore: 7 })]), today, true);
  expect(reminders[0].at.getDate()).toBe(21);
});

it("finished plans and reminders already in the past are dropped", () => {
  expect(buildInstallmentReminders(state([plan({ paidCount: 6 })]), today, true)).toHaveLength(0);
  expect(buildInstallmentReminders(state([plan({ dueDay: 20 })], 7), today, true)).toHaveLength(0);
});

it("the copy names the plan and the number of days left", () => {
  const reminders = buildInstallmentReminders(state([plan()]), today, false);
  expect(reminders[0].title).toContain("Mylo");
  expect(reminders[0].body).toContain("2 days");
});

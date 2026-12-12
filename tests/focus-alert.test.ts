import { expect, it, vi } from "vitest";
import { createFocusAlertController } from "../lib/focus-alert";

it("schedules exactly one alert for repeated renders of one session", async () => {
  const schedule = vi.fn(async () => undefined);
  const cancel = vi.fn(async () => undefined);
  const set = createFocusAlertController(schedule, cancel, () => 0);
  await Promise.all(Array.from({ length: 7 }, () => set({ id: "focus", deadline: 12000, input: {} })));
  expect(schedule).toHaveBeenCalledTimes(1);
  expect(cancel).not.toHaveBeenCalled();
});

it("replaces an extended deadline and cancels the outstanding alert on exit", async () => {
  const actions: string[] = [];
  const set = createFocusAlertController(async ({ deadline }) => { actions.push(`set:${deadline}`); }, async (id) => { actions.push(`cancel:${id}`); }, () => 0);
  await set({ id: "focus", deadline: 10, input: {} });
  await set({ id: "focus", deadline: 20, input: {} });
  await set(null);
  expect(actions).toEqual(["set:10", "cancel:focus", "set:20", "cancel:focus"]);
});

it("cancels a notification whose native scheduling finishes after dismissal", async () => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const cancel = vi.fn(async () => undefined);
  const set = createFocusAlertController(() => pending, cancel, () => 0);
  void set({ id: "focus", deadline: 100, input: {} });
  await Promise.resolve();
  await Promise.resolve();
  const stopped = set(null);
  release();
  await stopped;
  expect(cancel).toHaveBeenCalledWith("focus");
});

import { createFocusExitGate } from "../lib/focus-alert";
it("emits one return nudge per background visit, only during a live focus session", () => {
  let now = 0;
  const gate = createFocusExitGate(() => now);
  expect(gate("inactive", 100, true)).toBe(false);
  expect(gate("background", 100, true)).toBe(true);
  expect(gate("background", 100, true)).toBe(false);
  expect(gate("active", 100, true)).toBe(false);
  expect(gate("background", 100, true)).toBe(true);
  gate("active", 100, true);
  now = 101;
  expect(gate("background", 100, true)).toBe(false);
});

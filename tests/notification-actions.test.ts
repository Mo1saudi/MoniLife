import { it, expect } from "vitest";
import { OMNI_DONE_ACTION, OMNI_HABIT_CATEGORY, OMNI_TASK_CATEGORY, categoryForTarget, parseOmniNotificationAction } from "@/lib/notification-actions";

it("only habit and task reminders carry an action category", () => {
  expect(categoryForTarget("habit")).toBe(OMNI_HABIT_CATEGORY);
  expect(categoryForTarget("task")).toBe(OMNI_TASK_CATEGORY);
  expect(categoryForTarget("finance")).toBeNull();
  expect(categoryForTarget("dashboard")).toBeNull();
});

it("the done action reads the habit or task from the notification data", () => {
  const base = { actionIdentifier: OMNI_DONE_ACTION };
  expect(parseOmniNotificationAction({ ...base, notification: { request: { content: { data: { target: { kind: "habit", id: "h1" } } } } } })).toEqual({ kind: "habit", id: "h1" });
  expect(parseOmniNotificationAction({ ...base, notification: { request: { content: { data: { target: { kind: "task", id: "t1" } } } } } })).toEqual({ kind: "task", id: "t1" });
});

it("a plain tap or an unrelated target is ignored", () => {
  expect(parseOmniNotificationAction({ actionIdentifier: "expo.modules.notifications.actions.DEFAULT", notification: { request: { content: { data: { target: { kind: "habit", id: "h1" } } } } } })).toBeNull();
  expect(parseOmniNotificationAction({ actionIdentifier: OMNI_DONE_ACTION, notification: { request: { content: { data: { target: { kind: "finance", id: "x" } } } } } })).toBeNull();
  expect(parseOmniNotificationAction({ actionIdentifier: OMNI_DONE_ACTION })).toBeNull();
});

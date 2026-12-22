/**
 * الودجات التلاتة التانية على الشاشة الرئيسية: المهام، اليوم والتاريخ، والتركيز.
 * التطبيق بيبعت البيانات، والودجة بترسمها بنفسها من غير ما تفتح التطبيق.
 */

import { hasExtraWidget, pinExtraWidget, takeTasksWidgetToggles, updateDateWidget, updateFocusWidget, updateTasksWidget } from "@/modules/prayer-widget";

export type ExtraWidgetKind = "tasks" | "date" | "focus";

export async function syncTasksWidget(items: Array<{ id: string; title: string; done: boolean }>): Promise<boolean> {
  try {
    return await updateTasksWidget(items);
  } catch {
    return false;
  }
}

export async function readTasksWidgetToggles(): Promise<string[]> {
  try {
    return await takeTasksWidgetToggles();
  } catch {
    return [];
  }
}

export async function syncDateWidget(data: { day: string; month: string; weekday: string; hijriDay: string; hijriMonth: string; hijriYear: string }): Promise<boolean> {
  try {
    return await updateDateWidget(data);
  } catch {
    return false;
  }
}

export async function syncFocusWidget(data: { minutes: number; goal: number; sessions: number }): Promise<boolean> {
  try {
    return await updateFocusWidget(data);
  } catch {
    return false;
  }
}

export async function hasExtraWidgets(kind: ExtraWidgetKind): Promise<boolean> {
  try {
    return await hasExtraWidget(kind);
  } catch {
    return false;
  }
}

export async function pinExtraWidgetOnHome(kind: ExtraWidgetKind): Promise<boolean> {
  try {
    return await pinExtraWidget(kind);
  } catch {
    return false;
  }
}

/**
 * ودجت العادات: بنبعت عادات النهاردة للودجت، وبنقرا الضغطات اللي اتعملت جوه الودجت.
 * كل حاجة محلية على الجهاز.
 */

import { hasHabitWidgets, takeHabitWidgetToggles, updateHabitWidget } from "@/modules/prayer-widget";
import type { HabitWidgetItem } from "@/lib/habit-widget-items";

export { buildHabitWidgetItems } from "@/lib/habit-widget-items";
export type { HabitWidgetItem } from "@/lib/habit-widget-items";

export async function syncHabitWidget(items: HabitWidgetItem[]): Promise<boolean> {
  try {
    return await updateHabitWidget(items);
  } catch {
    return false;
  }
}

export async function readHabitWidgetToggles(): Promise<string[]> {
  try {
    return await takeHabitWidgetToggles();
  } catch {
    return [];
  }
}

export async function hasHabitWidget(): Promise<boolean> {
  try {
    return await hasHabitWidgets();
  } catch {
    return false;
  }
}

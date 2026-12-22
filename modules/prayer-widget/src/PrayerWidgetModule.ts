import { NativeModule, requireOptionalNativeModule } from "expo";

import type { PrayerWidgetJson } from "./PrayerWidget.types";

declare class PrayerWidgetModule extends NativeModule {
  isAvailableAsync(): Promise<boolean>;
  configureAsync(json: string): Promise<boolean>;
  refreshAsync(): Promise<boolean>;
  getConfigAsync(): Promise<string | null>;
  hasWidgetsAsync(): Promise<boolean>;
  requestPinAsync(): Promise<boolean>;
  consumeLaunchRouteAsync(): Promise<string | null>;
  scheduleAdhanAsync(planJson: string, soundId: string, variant: string): Promise<boolean>;
  cancelAdhanAsync(): Promise<boolean>;
  getAdhanStatusAsync(): Promise<{ scheduled?: number; lastScheduledAt?: string; lastFiredAt?: number; exactAlarmAllowed?: boolean; sound?: string; variant?: string }>;
  stopAdhanAsync(): Promise<boolean>;
  renderPreviewAsync(json: string, widthDp: number, heightDp: number): Promise<string>;
  updateWaterAsync(ml: number, goalMl: number): Promise<boolean>;
  hasWaterWidgetAsync(): Promise<boolean>;
  updateHabitsAsync(json: string): Promise<boolean>;
  hasHabitWidgetAsync(): Promise<boolean>;
  takeHabitTogglesAsync(): Promise<string>;
  updateTasksAsync(json: string): Promise<boolean>;
  takeTasksTogglesAsync(): Promise<string>;
  updateDateAsync(json: string): Promise<boolean>;
  updateFocusAsync(json: string): Promise<boolean>;
  hasExtraWidgetsAsync(kind: string): Promise<boolean>;
  pinExtraWidgetAsync(kind: string): Promise<boolean>;
}

/** Android-only; resolves to null on iOS, web and Expo Go. */
export const PrayerWidgetNative = requireOptionalNativeModule<PrayerWidgetModule>("PrayerWidget");

export async function configurePrayerWidget(config: PrayerWidgetJson) {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.configureAsync(JSON.stringify(config));
}

/** ودجت المية: بياخد اللي شربته والهدف، والودجت بيرسمه بنفسه. */
export async function updateWaterWidget(ml: number, goalMl: number) {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.updateWaterAsync(Math.max(0, Math.round(ml)), Math.max(250, Math.round(goalMl)));
}

/** ودجت العادات: عادات النهاردة وحالتها، والضغط جوه الودجت بيرجع هنا كتسجيل. */
export async function updateHabitWidget(items: Array<{ id: string; title: string; done: boolean }>) {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.updateHabitsAsync(JSON.stringify(items));
}

export async function hasHabitWidgets() {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.hasHabitWidgetAsync();
}

export async function takeHabitWidgetToggles(): Promise<string[]> {
  if (!PrayerWidgetNative) return [];
  try {
    const raw = await PrayerWidgetNative.takeHabitTogglesAsync();
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

/** ودجة المهام على الشاشة الرئيسية: [{id,title,done}] */
export async function updateTasksWidget(items: Array<{ id: string; title: string; done: boolean }>) {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.updateTasksAsync(JSON.stringify(items));
}

export async function takeTasksWidgetToggles(): Promise<string[]> {
  if (!PrayerWidgetNative) return [];
  try {
    const raw = await PrayerWidgetNative.takeTasksTogglesAsync();
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

/** ودجة اليوم والتاريخ: {day,month,weekday,hijriDay,hijriMonth,hijriYear} */
export async function updateDateWidget(data: { day: string; month: string; weekday: string; hijriDay: string; hijriMonth: string; hijriYear: string }) {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.updateDateAsync(JSON.stringify(data));
}

/** ودجة التركيز: {minutes,goal,sessions} */
export async function updateFocusWidget(data: { minutes: number; goal: number; sessions: number }) {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.updateFocusAsync(JSON.stringify(data));
}

export async function hasExtraWidget(kind: "tasks" | "date" | "focus") {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.hasExtraWidgetsAsync(kind);
}

/** بيفتح شيت التثبيت بتاع أندرويد للودجة المطلوبة. */
export async function pinExtraWidget(kind: "tasks" | "date" | "focus") {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.pinExtraWidgetAsync(kind);
}

export async function hasWaterWidgets() {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.hasWaterWidgetAsync();
}

export async function refreshPrayerWidget() {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.refreshAsync();
}

export async function readPrayerWidgetConfig() {
  if (!PrayerWidgetNative) return null;
  return PrayerWidgetNative.getConfigAsync();
}

export async function hasPrayerWidgets() {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.hasWidgetsAsync();
}

export async function requestPinPrayerWidget() {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.requestPinAsync();
}

export async function consumePrayerWidgetLaunchRoute() {
  if (!PrayerWidgetNative) return null;
  const route = await PrayerWidgetNative.consumeLaunchRouteAsync();
  return route === "prayer" || route === "widgetSettings" || route === "mushaf" || route === "mushaf-page" || route === "ayah-tafsir" ? route : null;
}

export type PrayerWidgetPreview = {
  uri: string;
  /** مكان العدّاد اللي الرسمة سايبة له فراغ، عشان المعاينة تحط Chronometer حقيقي فوقه. */
  countdown: { x: number; baseline: number; sizePx: number; color: number; width: number; height: number; endAt: number } | null;
};

/** The real renderer's PNG as a data URL plus the countdown slot, for the settings preview. */
export async function renderPrayerWidgetPreview(config: PrayerWidgetJson, widthDp = 280, heightDp = 130): Promise<PrayerWidgetPreview | null> {
  if (!PrayerWidgetNative) return null;
  const raw = await PrayerWidgetNative.renderPreviewAsync(JSON.stringify(config), widthDp, heightDp);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { png?: string; box?: PrayerWidgetPreview["countdown"] };
    if (!parsed?.png) return null;
    return { uri: `data:image/png;base64,${parsed.png}`, countdown: parsed.box ?? null };
  } catch {
    return { uri: `data:image/png;base64,${raw}`, countdown: null };
  }
}

export default PrayerWidgetNative;

export type AdhanStatus = { scheduled: number; lastScheduledAt: string; lastFiredAt: number; exactAlarmAllowed: boolean; sound: string; variant: string };

/** Replaces the adhan alarm plan; the native side keeps it across reboots. */
export async function scheduleAdhanAlarms(plan: Array<{ key: string; at: number }>, soundId: string, variant: "full" | "short") {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.scheduleAdhanAsync(JSON.stringify(plan), soundId, variant);
}

export async function cancelAdhanAlarms() {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.cancelAdhanAsync();
}

export async function readAdhanStatus(): Promise<AdhanStatus | null> {
  if (!PrayerWidgetNative) return null;
  const status = await PrayerWidgetNative.getAdhanStatusAsync();
  return {
    scheduled: Number(status?.scheduled ?? 0),
    lastScheduledAt: String(status?.lastScheduledAt ?? ""),
    lastFiredAt: Number(status?.lastFiredAt ?? 0),
    exactAlarmAllowed: status?.exactAlarmAllowed !== false,
    sound: String(status?.sound ?? ""),
    variant: String(status?.variant ?? "full"),
  };
}

export async function stopAdhan() {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.stopAdhanAsync();
}

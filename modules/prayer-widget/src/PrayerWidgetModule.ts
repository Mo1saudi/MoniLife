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
}

/** Android-only; resolves to null on iOS, web and Expo Go. */
export const PrayerWidgetNative = requireOptionalNativeModule<PrayerWidgetModule>("PrayerWidget");

export async function configurePrayerWidget(config: PrayerWidgetJson) {
  if (!PrayerWidgetNative) return false;
  return PrayerWidgetNative.configureAsync(JSON.stringify(config));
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

/** The real renderer's PNG as a data URL, for the settings preview. */
export async function renderPrayerWidgetPreview(config: PrayerWidgetJson, widthDp = 280, heightDp = 130) {
  if (!PrayerWidgetNative) return null;
  const png = await PrayerWidgetNative.renderPreviewAsync(JSON.stringify(config), widthDp, heightDp);
  return png ? `data:image/png;base64,${png}` : null;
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

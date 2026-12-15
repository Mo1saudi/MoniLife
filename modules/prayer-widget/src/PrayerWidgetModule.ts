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
  return route === "prayer" ? "prayer" : null;
}

export default PrayerWidgetNative;

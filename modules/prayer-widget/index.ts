export type { AdhanStatus } from "./src/PrayerWidgetModule";
export * from "./src/PrayerWidget.types";
export {
  configurePrayerWidget,
  consumePrayerWidgetLaunchRoute,
  hasPrayerWidgets,
  PrayerWidgetNative,
  readPrayerWidgetConfig,
  cancelAdhanAlarms,
  readAdhanStatus,
  refreshPrayerWidget,
  renderPrayerWidgetPreview,
  requestPinPrayerWidget,
  updateWaterWidget,
  hasWaterWidgets,
  scheduleAdhanAlarms,
  stopAdhan,
} from "./src/PrayerWidgetModule";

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
  updateHabitWidget,
  hasHabitWidgets,
  takeHabitWidgetToggles,
  scheduleAdhanAlarms,
  stopAdhan,
} from "./src/PrayerWidgetModule";

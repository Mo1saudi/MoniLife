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
  requestPinPrayerWidget,
  scheduleAdhanAlarms,
  stopAdhan,
} from "./src/PrayerWidgetModule";

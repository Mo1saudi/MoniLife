import { NativeModule, requireOptionalNativeModule } from 'expo';

declare class OmniFocusDndModule extends NativeModule {
  isAvailableAsync(): Promise<boolean>;
  hasPolicyAccessAsync(): Promise<boolean>;
  requestPolicyAccessAsync(): Promise<boolean>;
  setFocusDndAsync(enabled: boolean): Promise<boolean>;
  schedulePersistentReminderAsync(id: string, title: string, body: string, atMillis: number, route: string, channelId: string, repeat: string): Promise<boolean>;
  cancelPersistentReminderAsync(id: string): Promise<boolean>;
  updateTaskWidgetAsync(tasksJson: string): Promise<boolean>;
  refreshTaskWidgetAsync(): Promise<boolean>;
  consumeTaskWidgetActionAsync(): Promise<string | null>;
  setSmsReceiverEnabledAsync(enabled: boolean): Promise<boolean>;
  drainIncomingSmsAsync(): Promise<string>;
  getBackgroundReliabilityStatusAsync(): Promise<{ available: boolean; exactAlarmAllowed: boolean; batteryOptimizationIgnored: boolean }>;
  openExactAlarmSettingsAsync(): Promise<boolean>;
  openBatteryOptimizationSettingsAsync(): Promise<boolean>;
  hasBankNotificationAccessAsync(): Promise<boolean>;
  openBankNotificationSettingsAsync(): Promise<boolean>;
  setBankNotificationCaptureEnabledAsync(enabled: boolean): Promise<boolean>;
  getBankNotificationAllowlistAsync(): Promise<string>;
  setBankNotificationAllowlistAsync(packagesJson: string): Promise<boolean>;
  drainBankNotificationsAsync(): Promise<string>;
  listInstalledAppsAsync(): Promise<string>;
  startCompassAsync(): Promise<boolean>;
  stopCompassAsync(): Promise<boolean>;
  addListener(eventName: 'onHeading', listener: (payload: { heading: number; accuracy: string }) => void): { remove: () => void };
}

// Some managed Android builds do not include this optional custom bridge.
// Returning null lets the app use its existing unavailable/fallback behavior
// instead of terminating during startup.
export default requireOptionalNativeModule<OmniFocusDndModule>('OmniFocusDnd');

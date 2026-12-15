/**
 * The app screens a notification can open. An internal target is a deep link: the same screen opens
 * from the phone notification, from the in-app notification center, and when the app was closed.
 */
export const NOTIFICATION_SCREENS = [
  { id: "dashboard", ar: "الرئيسية والويدجت", en: "Home & widget", icon: "dashboard" },
  { id: "prayer", ar: "الصلاة والمواقيت", en: "Prayer & times", icon: "mosque" },
  { id: "habits", ar: "العادات", en: "Habits", icon: "local-fire-department" },
  { id: "tasks", ar: "المهام", en: "Tasks", icon: "task-alt" },
  { id: "finance", ar: "المصروفات", en: "Money", icon: "account-balance-wallet" },
  { id: "wealth", ar: "الثروة", en: "Wealth", icon: "savings" },
  { id: "ideas", ar: "الأفكار", en: "Ideas", icon: "lightbulb-outline" },
  { id: "relationships", ar: "العلاقات", en: "Relationships", icon: "people-alt" },
  { id: "community", ar: "الباقات والاشتراك", en: "Plans & subscription", icon: "workspace-premium" },
  { id: "notifications", ar: "مركز الإشعارات", en: "Notification center", icon: "notifications" },
  { id: "settings", ar: "الإعدادات", en: "Settings", icon: "settings" },
] as const;

export type NotificationScreen = (typeof NOTIFICATION_SCREENS)[number]["id"];

const SCREEN_IDS = NOTIFICATION_SCREENS.map((screen) => screen.id);

export function isNotificationScreen(value: unknown): value is NotificationScreen {
  return typeof value === "string" && (SCREEN_IDS as readonly string[]).includes(value);
}

export function notificationScreenLabel(value: string, isArabic: boolean) {
  const found = NOTIFICATION_SCREENS.find((screen) => screen.id === value);
  if (!found) return isArabic ? "داخل التطبيق" : "In the app";
  return isArabic ? found.ar : found.en;
}

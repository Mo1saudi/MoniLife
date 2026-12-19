/**
 * أزرار جوه الإشعار: «تم» بتسجّل العادة أو تخلّص المهمة من غير ما التطبيق يتفتح.
 * الكاتيجوري بيتسجل مرة واحدة، والرد بيتقرا من نفس مسار إشعارات التطبيق.
 */

export const OMNI_HABIT_CATEGORY = "omni-habit-reminder";
export const OMNI_TASK_CATEGORY = "omni-task-reminder";
export const OMNI_DONE_ACTION = "OMNI_DONE";

export type OmniNotificationAction = { kind: "habit" | "task"; id: string };

/** الكاتيجوري بتتحط على إشعارات العادات والمهام بس — باقي الإشعارات زي ما هي. */
export function categoryForTarget(kind: string): string | null {
  if (kind === "habit") return OMNI_HABIT_CATEGORY;
  if (kind === "task") return OMNI_TASK_CATEGORY;
  return null;
}

export async function registerOmniNotificationCategories(): Promise<boolean> {
  try {
    const { Platform } = await import("react-native");
    if (Platform.OS === "web") return false;
    const Notifications = await import("expo-notifications");
    const action = {
      identifier: OMNI_DONE_ACTION,
      buttonTitle: "تم",
      options: { opensAppToForeground: false as const },
    };
    await Notifications.setNotificationCategoryAsync(OMNI_HABIT_CATEGORY, [action]);
    await Notifications.setNotificationCategoryAsync(OMNI_TASK_CATEGORY, [action]);
    return true;
  } catch {
    return false;
  }
}

/** بيقرا رد الزرار من إشعار: لازم actionIdentifier = «تم» وفيه target.id. */
export function parseOmniNotificationAction(response: {
  actionIdentifier?: string;
  notification?: { request?: { content?: { data?: unknown } } };
}): OmniNotificationAction | null {
  if (response.actionIdentifier !== OMNI_DONE_ACTION) return null;
  const data = response.notification?.request?.content?.data as { target?: { kind?: string; id?: string } } | undefined;
  const kind = data?.target?.kind;
  const id = data?.target?.id;
  if (!id) return null;
  if (kind === "habit") return { kind: "habit", id };
  if (kind === "task") return { kind: "task", id };
  return null;
}

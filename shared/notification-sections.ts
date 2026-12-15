/**
 * One notification has exactly one section. The section decides where a tap lands when the
 * notification carries no link, and it is the unit the user mutes: turning off "habits" must never
 * silence tasks.
 */
export type NotificationSection = "tasks" | "habits" | "relationships" | "other";

export const NOTIFICATION_SECTIONS: ReadonlyArray<{ id: NotificationSection; ar: string; en: string; icon: string }> = [
  { id: "tasks", ar: "مهام", en: "Tasks", icon: "task-alt" },
  { id: "habits", ar: "عادات", en: "Habits", icon: "local-fire-department" },
  { id: "relationships", ar: "علاقات", en: "Relationships", icon: "people-alt" },
  { id: "other", ar: "أخرى", en: "Other", icon: "notifications" },
];

export const DEFAULT_NOTIFICATION_SECTION: NotificationSection = "other";

const SECTION_IDS = NOTIFICATION_SECTIONS.map((item) => item.id);

export function isNotificationSection(value: unknown): value is NotificationSection {
  return typeof value === "string" && SECTION_IDS.includes(value as NotificationSection);
}

export function normalizeNotificationSection(value: unknown): NotificationSection {
  return isNotificationSection(value) ? value : DEFAULT_NOTIFICATION_SECTION;
}

/** Campaigns created before sections existed only carried a category; map them over once. */
export function sectionForCategory(category: unknown): NotificationSection {
  switch (category) {
    case "habit_tip":
      return "habits";
    case "task_tip":
      return "tasks";
    default:
      return "other";
  }
}

export function parseMutedSections(raw: unknown): NotificationSection[] {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",") : [];
  const unique = new Set<NotificationSection>();
  for (const item of list) {
    const value = typeof item === "string" ? item.trim() : item;
    if (isNotificationSection(value)) unique.add(value);
  }
  return [...unique];
}

export function serializeMutedSections(sections: NotificationSection[]) {
  return parseMutedSections(sections).join(",");
}

/** A muted section is skipped for both the in-app card and the phone push, from one setting. */
export function isSectionDeliverable(section: NotificationSection, muted: NotificationSection[]) {
  return !parseMutedSections(muted).includes(section);
}

export function notificationSectionLabel(section: NotificationSection, isArabic: boolean) {
  const found = NOTIFICATION_SECTIONS.find((item) => item.id === section);
  if (!found) return isArabic ? "أخرى" : "Other";
  return isArabic ? found.ar : found.en;
}

/** Where a tap lands when the notification carries no link of its own. */
export function notificationSectionScreen(section: NotificationSection): "tasks" | "habits" | "relationships" | "notifications" {
  switch (normalizeNotificationSection(section)) {
    case "tasks":
      return "tasks";
    case "habits":
      return "habits";
    case "relationships":
      return "relationships";
    default:
      return "notifications";
  }
}

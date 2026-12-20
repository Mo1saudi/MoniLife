/**
 * Device calendar access.
 *
 * Permission is requested only when the user opens the calendar card or asks to
 * put a task on their calendar. Nothing runs at launch, and nothing is written
 * to the calendar without that explicit tap.
 */
import * as Calendar from "expo-calendar";
import { Platform } from "react-native";
import { OMNI_LIFE_CALENDAR_NAME } from "@/lib/calendar-sync";
import { D } from "@/lib/design-tokens";

export type DeviceCalendarEvent = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  calendarTitle: string;
};

export type CalendarAccess = "granted" | "denied" | "unsupported";

export async function requestCalendarAccess(): Promise<CalendarAccess> {
  if (Platform.OS === "web") return "unsupported";
  const existing = await Calendar.getCalendarPermissionsAsync();
  if (existing.granted) return "granted";
  const requested = await Calendar.requestCalendarPermissionsAsync();
  return requested.granted ? "granted" : "denied";
}

export async function loadTodayEvents(now: Date = new Date()): Promise<DeviceCalendarEvent[]> {
  if (Platform.OS === "web") return [];
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  if (!calendars.length) return [];
  const events = await Calendar.getEventsAsync(calendars.map((calendar) => calendar.id), start, end);
  return events
    .map((event) => ({
      id: event.id,
      title: event.title?.trim() || "—",
      startsAt: new Date(event.startDate as unknown as string).toISOString(),
      endsAt: new Date(event.endDate as unknown as string).toISOString(),
      allDay: Boolean(event.allDay),
      calendarTitle: calendars.find((calendar) => calendar.id === event.calendarId)?.title ?? "",
    }))
    .sort((left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt));
}

async function writableCalendarId(): Promise<string | null> {
  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const writable = calendars.find((calendar) => calendar.allowsModifications && calendar.isPrimary) ?? calendars.find((calendar) => calendar.allowsModifications);
  return writable?.id ?? null;
}

export async function addTaskToDeviceCalendar(input: { title: string; notes?: string; startsAt: Date; minutes?: number }): Promise<string | null> {
  if (Platform.OS === "web") return null;
  const access = await requestCalendarAccess();
  if (access !== "granted") return null;
  const calendarId = await writableCalendarId();
  if (!calendarId) return null;
  const end = new Date(input.startsAt.getTime() + Math.max(15, input.minutes ?? 30) * 60_000);
  return Calendar.createEventAsync(calendarId, {
    title: input.title,
    notes: input.notes ?? "",
    startDate: input.startsAt,
    endDate: end,
    timeZone: undefined,
  });
}

/**
 * قراءة حالة إذن الكالندر من غير ما نطلبه. الشاشات اللي بتحضّر بس مبتطلبش إذن.
 */
export async function checkCalendarAccess(): Promise<CalendarAccess> {
  if (Platform.OS === "web") return "unsupported";
  const existing = await Calendar.getCalendarPermissionsAsync();
  return existing.granted ? "granted" : "denied";
}

/** كالندر «OMNI LIFE» على الجهاز: بنستخدمه لو موجود، وبننشئه لو مش موجود. */
export async function ensureOmniLifeCalendar(name: string = "OMNI LIFE"): Promise<string | null> {
  if (Platform.OS === "web") return null;
  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const existing = calendars.find((calendar) => calendar.title === name && calendar.allowsModifications);
  if (existing) return existing.id;
  const writable = calendars.find((calendar) => calendar.allowsModifications);
  if (!writable) return null;
  return Calendar.createCalendarAsync({
    title: name,
    color: D.accent,
    entityType: Calendar.EntityTypes.EVENT,
    name,
    ownerAccount: writable.ownerAccount ?? "personal",
    accessLevel: Calendar.CalendarAccessLevel.OWNER,
    sourceId: writable.sourceId,
    source: writable.source ?? { isLocalAccount: true, name, type: Calendar.SourceType.LOCAL },
  });
}

/**
 * بيكتب البنود في كالندر «OMNI LIFE» مرة واحدة بس (بعلامة في الملاحظات تمنع التكرار).
 * مبيطلبش أي إذن: لو الإذن مش متاح بيرجّع null والشاشة بتقول للمستخدم.
 */
export async function syncItemsToOmniLifeCalendar(items: { key: string; title: string; notes: string; startsAt: Date; minutes: number }[]): Promise<{ created: number; calendarTitle: string } | null> {
  if (Platform.OS === "web") return null;
  const access = await checkCalendarAccess();
  if (access !== "granted") return null;
  const calendarId = await ensureOmniLifeCalendar();
  if (!calendarId) return null;

  const now = Date.now();
  const written = await Calendar.getEventsAsync([calendarId], new Date(now - 365 * 86_400_000), new Date(now + 2 * 365 * 86_400_000));
  const notes = written.map((event) => (event.notes ?? "").trim());
  let created = 0;
  for (const item of items) {
    if (notes.includes(item.notes.trim())) continue;
    await Calendar.createEventAsync(calendarId, {
      title: item.title,
      notes: item.notes,
      startDate: item.startsAt,
      endDate: new Date(item.startsAt.getTime() + Math.max(15, item.minutes) * 60_000),
      calendarId,
    });
    created += 1;
  }
  return { created, calendarTitle: OMNI_LIFE_CALENDAR_NAME };
}

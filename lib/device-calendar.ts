/**
 * Device calendar access.
 *
 * Permission is requested only when the user opens the calendar card or asks to
 * put a task on their calendar. Nothing runs at launch, and nothing is written
 * to the calendar without that explicit tap.
 */
import * as Calendar from "expo-calendar";
import { Platform } from "react-native";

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

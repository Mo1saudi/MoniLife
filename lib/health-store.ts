import AsyncStorage from "@react-native-async-storage/async-storage";

/** One medication the user takes, with the times of day it is due. */
export type Medication = {
  id: string;
  name: string;
  dose: string;
  /** "HH:MM" in 24-hour form, one entry per daily dose. */
  times: string[];
  /** ISO dates, optional: a course that ends. */
  startDate?: string;
  endDate?: string;
  /** Notification identifiers so a deleted medicine stops ringing. */
  reminderIds?: string[];
};

/** One appointment or lab visit. */
export type HealthAppointment = {
  id: string;
  title: string;
  place?: string;
  at: string;
  note?: string;
  reminderId?: string | null;
};

export type HealthState = { medications: Medication[]; appointments: HealthAppointment[] };

export const EMPTY_HEALTH: HealthState = { medications: [], appointments: [] };

const KEY = "omni.health.v1";

export async function loadHealth(): Promise<HealthState> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return EMPTY_HEALTH;
    const parsed = JSON.parse(raw) as Partial<HealthState>;
    return {
      medications: Array.isArray(parsed.medications) ? parsed.medications : [],
      appointments: Array.isArray(parsed.appointments) ? parsed.appointments : [],
    };
  } catch {
    return EMPTY_HEALTH;
  }
}

export async function saveHealth(state: HealthState): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => undefined);
}

/** The next dose of one medicine today, in minutes from midnight, or null when it already passed. */
export function nextDoseToday(times: string[], now = new Date()) {
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  const upcoming = times
    .map((time) => {
      const [hours, minutes] = time.split(":").map((value) => Number.parseInt(value, 10) || 0);
      return hours * 60 + minutes;
    })
    .filter((value) => value >= minutesNow)
    .sort((left, right) => left - right);
  return upcoming.length ? upcoming[0] : null;
}

export function minutesToClock(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const suffix = hours < 12 ? "ص" : "م";
  const twelve = hours % 12 === 0 ? 12 : hours % 12;
  return `${twelve}:${String(rest).padStart(2, "0")} ${suffix}`;
}

/** Appointments still ahead, soonest first. */
export function upcomingAppointments(appointments: HealthAppointment[], now = new Date()) {
  return [...appointments]
    .filter((appointment) => new Date(appointment.at).getTime() >= now.getTime() - 60_000)
    .sort((left, right) => left.at.localeCompare(right.at));
}

export function nextAppointment(appointments: HealthAppointment[], now = new Date()) {
  return upcomingAppointments(appointments, now)[0] ?? null;
}

/** «بكرة 11:30 ص» style label, so a date reads the same way everywhere in the tab. */
export function appointmentLabel(iso: string, now = new Date()) {
  const date = new Date(iso);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((day - today) / 86_400_000);
  const clock = minutesToClock(date.getHours() * 60 + date.getMinutes());
  if (diffDays === 0) return `النهاردة ${clock}`;
  if (diffDays === 1) return `بكرة ${clock}`;
  if (diffDays === -1) return `امبارح ${clock}`;
  return `${date.getDate()} ${date.toLocaleDateString("ar-EG-u-nu-latn", { month: "long" })} · ${clock}`;
}

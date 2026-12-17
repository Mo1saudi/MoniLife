import { describe, expect, it } from "vitest";

import { appointmentLabel, minutesToClock, nextAppointment, nextDoseToday, upcomingAppointments } from "../lib/health-store";

const at = (h: number, m: number) => new Date(2026, 11, 17, h, m);

describe("health tab", () => {
  it("finds the next dose of the day and rolls over when the day is done", () => {
    expect(nextDoseToday(["09:00", "21:00"], at(8, 0))).toBe(540);
    expect(nextDoseToday(["09:00", "21:00"], at(12, 0))).toBe(1260);
    expect(nextDoseToday(["09:00", "21:00"], at(22, 0))).toBeNull();
  });

  it("prints the clock in the app's own form, Latin digits", () => {
    expect(minutesToClock(540)).toBe("9:00 ص");
    expect(minutesToClock(1260)).toBe("9:00 م");
    expect(minutesToClock(0)).toBe("12:00 ص");
  });

  it("sorts appointments and keeps past ones out of the way", () => {
    const appointments = [
      { id: "b", title: "تحليل دم", at: new Date(2026, 11, 19, 11, 30).toISOString() },
      { id: "a", title: "دكتور", at: new Date(2026, 11, 18, 9, 0).toISOString() },
      { id: "c", title: "قديم", at: new Date(2026, 11, 10, 9, 0).toISOString() },
    ];
    expect(upcomingAppointments(appointments, at(12, 0)).map((item) => item.id)).toEqual(["a", "b"]);
    expect(nextAppointment(appointments, at(12, 0))?.id).toBe("a");
  });

  it("labels today and tomorrow in words, with the time beside them", () => {
    const now = at(12, 0);
    expect(appointmentLabel(new Date(2026, 11, 17, 15, 30).toISOString(), now)).toBe("النهاردة 3:30 م");
    expect(appointmentLabel(new Date(2026, 11, 18, 9, 0).toISOString(), now)).toBe("بكرة 9:00 ص");
  });
});

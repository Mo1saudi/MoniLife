export type PrayerWidgetFont = "cairo" | "aref" | "amiri" | "reem" | "scheherazade" | "rakkas";

export type PrayerWidgetElement = {
  color: string;
  size: number;
  font: PrayerWidgetFont;
  bold: boolean;
};

export type PrayerWidgetElementKey = string;

export type PrayerWidgetBackground = {
  mode: "none" | "color";
  color: string;
  /** 0–100. 0 is fully transparent, 100 fully opaque. */
  opacity: number;
  /** Card corner radius in dp (0–40). */
  radius: number;
};

export type PrayerWidgetContent = {
  /** The current time, e.g. "9:04 م"; the widget repaints it every minute. */
  now: string;
  city: string;
  hijri: string;
  /** «17 ديسمبر 2026» — التاريخ الميلادي اللي بيتعرض جنب الهجري. */
  gregorian?: string;
  weather: string;
  nextName: string;
  nextTime: string;
  countdown: string;
  countdownLabel: string;
  prayers: { name: string; time: string; next: boolean }[];
  /**
   * The prayers as absolute instants (today's six plus tomorrow's fajr), so the widget can work out
   * the next prayer and the countdown itself every minute instead of showing a frozen string.
   */
  schedule?: { key: string; name: string; at: number }[];
  updatedAt: number;
};

export type PrayerWidgetLayout = {
  /** Preview-only backdrop behind the widget mock, never sent to the home screen. */
  backdrop: "cloud" | "black" | "petrol";
  dayName: "chip" | "plain" | "none";
  prayerRow: "single" | "twoRows" | "columns";
  topLine: "weather+hijri+city" | "hijri+city" | "hijri";
  /** Which prayer rows to draw and in what order: any subset of the six, sunrise included. */
  prayerOrder: string[];
};

export type PrayerWidgetJson = {
  v: 1;
  /** Which design the saved element defaults belong to; 2 is the approved layout. */
  design?: number;
  preset: "roofa" | "omni";
  layout: PrayerWidgetLayout;
  /** The coordinates the widget uses to fetch the weather itself while the app is closed. */
  place?: { latitude: number; longitude: number };
  weatherUnit?: "c" | "f";
  theme: "dark" | "light";
  background: PrayerWidgetBackground;
  textShadow: boolean;
  elements: Record<string, PrayerWidgetElement>;
  /** Free-form switches so a new option never needs a schema change. */
  options: Record<string, boolean>;
  content: PrayerWidgetContent;
};

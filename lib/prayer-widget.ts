import AsyncStorage from "@react-native-async-storage/async-storage";

import { configurePrayerWidget, hasPrayerWidgets, requestPinPrayerWidget } from "@/modules/prayer-widget";
import type {
  PrayerWidgetContent,
  PrayerWidgetElement,
  PrayerWidgetElementKey,
  PrayerWidgetFont,
  PrayerWidgetJson,
} from "@/modules/prayer-widget/src/PrayerWidget.types";
import { findPrayerPlace, resolveDevicePlace } from "@/lib/prayer-location";
import { loadPrayerSettings } from "@/lib/prayer-settings";
import { cityOffsetMinutes, computePrayerTimes, gregorianDate, hijriDate, PRAYER_LABELS, type PrayerKey } from "@/lib/prayer-times";
import { widgetWeatherText } from "@/lib/weather";
import { buildPrayerWidgetContent, DEFAULT_PRAYER_ORDER, orderPrayerRows, WIDGET_DISPLAY_KEYS, WIDGET_PRAYER_KEYS, type ContentInput } from "@/lib/prayer-widget-content";
import { D } from "@/lib/design-tokens";

export { buildPrayerWidgetContent, DEFAULT_PRAYER_ORDER, WIDGET_DISPLAY_KEYS, WIDGET_PRAYER_KEYS };

export type { PrayerWidgetContent, PrayerWidgetElement, PrayerWidgetElementKey, PrayerWidgetFont, PrayerWidgetJson };

const KEY_PREFIX = "omni-life:prayer-widget:";

/** The six rows the widget shows, in reading order. */


export const WIDGET_FONTS: ReadonlyArray<{ id: PrayerWidgetFont; ar: string }> = [
  { id: "cairo", ar: "كايرو" },
  { id: "aref", ar: "رقعة" },
  { id: "amiri", ar: "أميري" },
  { id: "reem", ar: "ريم كوفي" },
  { id: "scheherazade", ar: "شهرزاد" },
  { id: "rakkas", ar: "رقّاص" },
];

export type WidgetElementDef = {
  id: string;
  ar: string;
  /** Slider bounds in design units (the widget is drawn at a 360dp reference width). */
  min: number;
  max: number;
  step: number;
  group: "main" | "meta" | "row";
};

/**
 * Every element the widget can style. Adding an option means adding a def here plus the matching
 * draw call in the Android renderer; nothing else in the pipeline is element-specific.
 */
export const WIDGET_ELEMENT_DEFS: ReadonlyArray<WidgetElementDef> = [
  { id: "countdown", ar: "العدّاد", min: 24, max: 140, step: 2, group: "main" },
  { id: "name", ar: "اسم الصلاة", min: 18, max: 110, step: 2, group: "main" },
  { id: "label", ar: "سطر «باقي على»", min: 6, max: 24, step: 1, group: "main" },
  { id: "city", ar: "المدينة", min: 6, max: 24, step: 1, group: "meta" },
  { id: "date", ar: "التاريخ الهجري", min: 6, max: 24, step: 1, group: "meta" },
  { id: "weather", ar: "الجو", min: 6, max: 24, step: 1, group: "meta" },
  { id: "prayers", ar: "أسماء الصلوات", min: 6, max: 22, step: 1, group: "row" },
  { id: "times", ar: "أوقات الصلوات", min: 6, max: 24, step: 1, group: "row" },
];

export const WIDGET_ELEMENT_LABELS: Record<string, string> = Object.fromEntries(
  WIDGET_ELEMENT_DEFS.map((item) => [item.id, item.ar]),
);

/** Free-form switches; the renderer reads them by id and ignores the ones it does not know. */
export const WIDGET_OPTION_DEFS: ReadonlyArray<{ id: string; ar: string; fallback: boolean }> = [
  { id: "showCity", ar: "اسم المكان", fallback: true },
  { id: "showHijri", ar: "التاريخ الهجري", fallback: true },
  { id: "showWeather", ar: "الجو والحرارة", fallback: true },
  { id: "showClock", ar: "الساعة الكبيرة", fallback: true },
  { id: "showDayName", ar: "اسم اليوم المزخرف", fallback: true },
  { id: "showDuration", ar: "سطر «باقي على»", fallback: true },
  { id: "showSeconds", ar: "العدّاد بالثواني", fallback: true },
  { id: "use24Hour", ar: "نظام 24 ساعة", fallback: false },
];

/** Roofa's eight colours, in Roofa's order: برتقالي، بنفسجي، أزرق، أخضر، أصفر، أحمر، أسود، أبيض. */
export const WIDGET_PALETTE = ["#F5B400", "#7C3AED", "#3B82F6", "#22C55E", "#FDE047", "#EF4444", "#111114", D.white];

export const WIDGET_PALETTE_NAMES = ["برتقالي", "بنفسجي", "أزرق", "أخضر", "أصفر", "أحمر", "أسود", "أبيض"];

const omniElements: Record<string, PrayerWidgetElement> = {
  countdown: { color: "#25E0C4", size: 58, font: "cairo", bold: true },
  // The day name follows the rest of the widget: the calligraphic faces drew «الخميس» as
  // scattered letters at widget size, so the hero name is Cairo bold like everything else.
  name: { color: "#EAF2FF", size: 46, font: "cairo", bold: true },
  text: { color: "#93A6C4", size: 12, font: "cairo", bold: true },
  next: { color: "#25E0C4", size: 11, font: "cairo", bold: true },
  date: { color: "#93A6C4", size: 12, font: "cairo", bold: true },
  city: { color: "#93A6C4", size: 12, font: "cairo", bold: true },
  weather: { color: "#93A6C4", size: 12, font: "cairo", bold: true },
  label: { color: "#93A6C4", size: 11, font: "cairo", bold: true },
  prayers: { color: "#B9CCE4", size: 10, font: "cairo", bold: true },
  times: { color: "#DCE7F7", size: 11, font: "cairo", bold: true },
};

const roofaElements: Record<string, PrayerWidgetElement> = {
  countdown: { color: D.gold, size: 40, font: "cairo", bold: true },
  name: { color: D.white, size: 50, font: "cairo", bold: true },
  text: { color: D.white, size: 11, font: "cairo", bold: true },
  next: { color: D.gold, size: 11, font: "cairo", bold: true },
  date: { color: "#9FB0C4", size: 10.5, font: "cairo", bold: true },
  city: { color: "#C6D3E2", size: 11, font: "cairo", bold: true },
  weather: { color: "#9FB0C4", size: 11, font: "cairo", bold: true },
  label: { color: "#9FB0C4", size: 9.5, font: "cairo", bold: true },
  prayers: { color: D.white, size: 9, font: "cairo", bold: true },
  times: { color: D.white, size: 11.5, font: "cairo", bold: true },
};

export const DEFAULT_WIDGET_LAYOUT: PrayerWidgetJson["layout"] = { backdrop: "cloud", dayName: "plain", prayerRow: "single", topLine: "weather+hijri+city", prayerOrder: [...DEFAULT_PRAYER_ORDER] };

export const WIDGET_BACKDROPS: ReadonlyArray<{ id: PrayerWidgetJson["layout"]["backdrop"]; ar: string }> = [
  { id: "cloud", ar: "غيم داكن" },
  { id: "black", ar: "أسود" },
  { id: "petrol", ar: "بترولي" },
];

export const WIDGET_DAY_NAME_SHAPES: ReadonlyArray<{ id: PrayerWidgetJson["layout"]["dayName"]; ar: string }> = [
  { id: "chip", ar: "الشكل الأول" },
  { id: "plain", ar: "الشكل الثاني" },
  { id: "none", ar: "بدون" },
];

export const WIDGET_PRAYER_ROW_SHAPES: ReadonlyArray<{ id: PrayerWidgetJson["layout"]["prayerRow"]; ar: string }> = [
  { id: "single", ar: "صف واحد" },
  { id: "twoRows", ar: "صفين" },
  { id: "columns", ar: "أعمدة" },
];

export const WIDGET_TOP_LINE_OPTIONS: ReadonlyArray<{ id: PrayerWidgetJson["layout"]["topLine"]; ar: string }> = [
  { id: "weather+hijri+city", ar: "طقس + هجري + الدولة" },
  { id: "hijri+city", ar: "هجري + الدولة" },
  { id: "hijri", ar: "هجري فقط" },
];

export const WIDGET_PRESETS: ReadonlyArray<{ id: PrayerWidgetJson["preset"]; ar: string; elements: Record<string, PrayerWidgetElement>; background: PrayerWidgetJson["background"] }> = [
  { id: "roofa", ar: "التصميم المعتمد", elements: roofaElements, background: { mode: "color", color: "#0A1622", opacity: 26, radius: 22 } },
  { id: "omni", ar: "هادئ بهوية OMNI", elements: omniElements, background: { mode: "color", color: "#050B18", opacity: 88, radius: 24 } },
];

export const EMPTY_WIDGET_CONTENT: PrayerWidgetContent = {
  now: "",
  city: "مصر",
  hijri: "",
  weather: "",
  nextName: "—",
  nextTime: "",
  countdown: "--:--",
  countdownLabel: "",
  prayers: WIDGET_PRAYER_KEYS.map((key) => ({ name: PRAYER_LABELS[key].ar, time: "—", next: false })),
  updatedAt: 0,
};

export const DEFAULT_PRAYER_WIDGET: PrayerWidgetJson = {
  v: 1,
  design: 3,
  preset: "roofa",
  layout: DEFAULT_WIDGET_LAYOUT,
  theme: "dark",
  background: { mode: "color", color: "#0A1622", opacity: 26, radius: 22 },
  textShadow: true,
  elements: roofaElements,
  options: { showCity: true, showHijri: true, showWeather: true, showClock: true, showDayName: true, showDuration: true, showSeconds: true, use24Hour: false },
  content: EMPTY_WIDGET_CONTENT,
};

export function normalizePrayerWidget(raw: unknown): PrayerWidgetJson {
  const value = (raw ?? {}) as Partial<PrayerWidgetJson>;
  const preset = value.preset === "omni" ? "omni" : "roofa";
  const base = WIDGET_PRESETS.find((item) => item.id === preset) ?? WIDGET_PRESETS[0];
  // design 2 is the approved layout. A config saved by the old design keeps its colours but takes
  // the new element defaults once, so an old 96px counter can never come back as a second clock.
  const fresh = value.design !== 2 && value.design !== 3;
  const elements = { ...base.elements };
  const incoming = fresh ? {} : ((value.elements ?? {}) as Record<string, Partial<PrayerWidgetElement>>);
  Object.keys(incoming).forEach((key) => {
    const item = incoming[key];
    if (!item) return;
    const current = elements[key] ?? { color: D.white, size: 12, font: "cairo" as PrayerWidgetFont, bold: true };
    elements[key] = {
      color: typeof item.color === "string" && /^#[0-9a-fA-F]{6}$/.test(item.color) ? item.color : current.color,
      size: Number.isFinite(Number(item.size)) ? Math.min(160, Math.max(5, Math.round(Number(item.size)))) : current.size,
      font: WIDGET_FONTS.some((font) => font.id === item.font) ? (item.font as PrayerWidgetFont) : current.font,
      bold: item.bold !== false,
    };
  });
  // One-time: configs saved before design 3 keep the calligraphic day-name face they were given
  // («رقعة» / «أميري»), which reads as loose letters at widget size. The name moves to Cairo once;
  // after that the settings picker owns the choice again.
  if (value.design !== 3 && elements.name) elements.name = { ...elements.name, font: "cairo" };
  const options = { ...Object.fromEntries(WIDGET_OPTION_DEFS.map((item) => [item.id, item.fallback])) };
  if (!fresh) {
    Object.entries(value.options ?? {}).forEach(([id, on]) => {
      if (typeof on === "boolean") options[id] = on;
    });
  }
  const background = value.background ?? base.background;
  const rawLayout = (value.layout ?? {}) as Partial<PrayerWidgetJson["layout"]>;
  const layout: PrayerWidgetJson["layout"] = {
    backdrop: WIDGET_BACKDROPS.some((item) => item.id === rawLayout.backdrop) ? (rawLayout.backdrop as PrayerWidgetJson["layout"]["backdrop"]) : DEFAULT_WIDGET_LAYOUT.backdrop,
    dayName: WIDGET_DAY_NAME_SHAPES.some((item) => item.id === rawLayout.dayName) ? (rawLayout.dayName as PrayerWidgetJson["layout"]["dayName"]) : DEFAULT_WIDGET_LAYOUT.dayName,
    prayerRow: WIDGET_PRAYER_ROW_SHAPES.some((item) => item.id === rawLayout.prayerRow) ? (rawLayout.prayerRow as PrayerWidgetJson["layout"]["prayerRow"]) : DEFAULT_WIDGET_LAYOUT.prayerRow,
    topLine: WIDGET_TOP_LINE_OPTIONS.some((item) => item.id === rawLayout.topLine) ? (rawLayout.topLine as PrayerWidgetJson["layout"]["topLine"]) : DEFAULT_WIDGET_LAYOUT.topLine,
    prayerOrder: Array.isArray(rawLayout.prayerOrder)
      ? orderPrayerRows((rawLayout.prayerOrder as string[]).filter((id) => WIDGET_DISPLAY_KEYS.includes(id as never)) as never)
      : [...DEFAULT_PRAYER_ORDER],
  };
  return {
    v: 1,
    design: 3,
    layout,
    preset,
    theme: value.theme === "light" ? "light" : "dark",
    background: {
      mode: background?.mode === "none" ? "none" : "color",
      color: typeof background?.color === "string" && /^#[0-9a-fA-F]{6}$/.test(background.color) ? background.color : base.background.color,
      radius: Number.isFinite(Number(background?.radius)) ? Math.min(40, Math.max(0, Math.round(Number(background.radius)))) : base.background.radius,
      opacity: Number.isFinite(Number(background?.opacity)) ? Math.min(100, Math.max(0, Math.round(Number(background?.opacity)))) : base.background.opacity,
    },
    textShadow: value.textShadow !== false,
    elements,
    options,
    content: value.content ?? EMPTY_WIDGET_CONTENT,
  };
}

function key(scope: string) {
  return `${KEY_PREFIX}${scope.trim().toLowerCase()}`;
}

export async function loadPrayerWidgetConfig(scope: string): Promise<PrayerWidgetJson> {
  if (!scope.trim()) return DEFAULT_PRAYER_WIDGET;
  try {
    const raw = await AsyncStorage.getItem(key(scope));
    return normalizePrayerWidget(raw ? JSON.parse(raw) : null);
  } catch {
    return DEFAULT_PRAYER_WIDGET;
  }
}

export async function savePrayerWidgetConfig(scope: string, config: PrayerWidgetJson) {
  if (!scope.trim()) return;
  await AsyncStorage.setItem(key(scope), JSON.stringify(normalizePrayerWidget(config)));
}

/** Pushes the saved styling plus fresh content to the native widget. Safe to call often. */
export async function syncPrayerWidget(scope: string, content: PrayerWidgetContent, place?: { latitude: number; longitude: number }) {
  const config = await loadPrayerWidgetConfig(scope);
  const payload: PrayerWidgetJson = { ...config, content, ...(place ? { place } : {}) };
  await savePrayerWidgetConfig(scope, payload);
  return configurePrayerWidget(payload);
}

/**
 * يبني محتوى الويدجت من إعدادات المستخدم الحقيقية (المكان، طريقة الحساب، الهجري) ويدفعه للويدجت.
 * من غير الدالة دي الويدجت بيقعد فاضي لأن مفيش حاجة بتبعتله المواقيت.
 */
export async function buildWidgetContentFromSettings(scope: string, now: Date = new Date()) {
  if (!scope.trim()) return null;
  const settings = await loadPrayerSettings(scope);
  const city = findPrayerPlace(settings.placeId);
  const fallback = findPrayerPlace("cairo");
  const place = (settings.preferGps ? await resolveDevicePlace(city, { requestPermission: false }) : null)
    ?? (city ? { latitude: city.latitude, longitude: city.longitude, labelAr: city.ar, labelEn: city.en, source: "city" as const } : null)
    ?? (fallback ? { latitude: fallback.latitude, longitude: fallback.longitude, labelAr: fallback.ar, labelEn: fallback.en, source: "city" as const } : null);
  if (!place) return null;
  const build = (date: Date) => computePrayerTimes({
    date,
    latitude: place.latitude,
    longitude: place.longitude,
    timeZoneOffsetMinutes: cityOffsetMinutes(settings.placeId, date),
    methodId: settings.methodId,
    asrShadowFactor: settings.madhhab === "hanafi" ? 2 : 1,
  });
  const today = build(now);
  const tomorrow = build(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  const widgetConfig = await loadPrayerWidgetConfig(scope);
  // الحرارة على سطر المدينة: من الإحداثيات اللي الويدجت بيستخدمها أصلًا (GPS أو المدينة اليدوية).
  const weather = await widgetWeatherText(place, widgetConfig.weatherUnit ?? "c");
  const content = buildPrayerWidgetContent({
    times: today.times,
    now,
    hijri: hijriDate(now, settings.hijriAdjustmentDays ?? 0),
    gregorian: gregorianDate(now).text,
    cityLabel: place.labelAr,
    weather,
    tomorrowFajr: tomorrow.times.fajr,
    order: (widgetConfig.layout.prayerOrder ?? DEFAULT_PRAYER_ORDER) as never,
  });
  return {
    content,
    settings,
    place: { latitude: place.latitude, longitude: place.longitude },
    cityLabel: place.labelAr,
  };
}

/**
 * يبني محتوى الويدجت من إعدادات المستخدم الحقيقية (المكان، طريقة الحساب، الهجري) ويدفعه للويدجت.
 * من غير الدالة دي الويدجت بيقعد فاضي لأن مفيش حاجة بتبعتله المواقيت.
 */
/** آخر مدينة اتبعتت للويدجت، عشان الويدجت يتابع الموبايل لما يتحرك. */
const WIDGET_PLACE_KEY = "omni.widget.place.v1";

/**
 * Mohamed's rule (Dec 17, 2026): the widget follows where the phone is — Cairo, Giza, Alexandria —
 * without him picking anything. When the resolved city changes, the widget is pushed again.
 */
export async function syncPrayerWidgetIfPlaceChanged(scope: string, now: Date = new Date()) {
  if (!scope.trim()) return false;
  const built = await buildWidgetContentFromSettings(scope, now);
  if (!built) return false;
  const last = await AsyncStorage.getItem(WIDGET_PLACE_KEY).catch(() => null);
  if (last === built.cityLabel) return false;
  const pushed = await syncPrayerWidget(scope, built.content, built.place);
  if (pushed) await AsyncStorage.setItem(WIDGET_PLACE_KEY, built.cityLabel).catch(() => undefined);
  return pushed;
}

export async function syncPrayerWidgetFromSettings(scope: string, now: Date = new Date()) {
  const built = await buildWidgetContentFromSettings(scope, now);
  if (!built) return false;
  return syncPrayerWidget(scope, built.content, built.place);
}

export async function pushPrayerWidgetConfig(scope: string, config: PrayerWidgetJson) {
  await savePrayerWidgetConfig(scope, config);
  return configurePrayerWidget(config);
}

export async function prayerWidgetExists() {
  return hasPrayerWidgets();
}

export async function pinPrayerWidget() {
  return requestPinPrayerWidget();
}

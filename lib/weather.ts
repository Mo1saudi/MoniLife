import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * درجة الحرارة اللي بتظهر على سطر المدينة في الويدجت.
 *
 * Open-Meteo مجاني ومن غير مفتاح ولا حساب، والطلب مابياخدش غير إحداثيات المدينة نفسها — مفيش
 * أي معرّف ولا بيانات شخصية ولا صحة.
 *
 * قاعدة محمد (18 ديسمبر 2026): الحرارة على سطر المدينة، بتتحدث كل ساعة على الأقل، ولو مفيش نت
 * أو مفيش إجابة تظهر «—» مش رقم قديم ولا رقم مخترع.
 */
export const WEATHER_REFRESH_MS = 60 * 60 * 1000;
/** بعد ساعتين القيمة القديمة بتبقى كذب، فالشاشة تقول «—» بدل ما تعرضها. */
export const WEATHER_STALE_MS = 2 * 60 * 60 * 1000;
export const WEATHER_NO_DATA = "—";

export type WeatherUnit = "c" | "f";
export type WeatherCache = { key: string; text: string; at: number };

const STORAGE_KEY = "omni-life:widget-weather:v1";

/** نفس الإحداثيات بنفس الوحدة = نفس الرقم، ومكان جديد = قراءة جديدة. */
export function weatherKey(latitude: number, longitude: number, unit: WeatherUnit) {
  return `${latitude.toFixed(2)},${longitude.toFixed(2)},${unit}`;
}

export function formatTemperature(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return WEATHER_NO_DATA;
  return `${Math.round(value)}°`;
}

/** اللي بيتعرض فعلًا: قيمة حديثة، أو «—». مفيش قيمة قديمة بتعدّي من هنا. */
export function weatherFromCache(cache: WeatherCache | null, key: string, now: number): string {
  if (!cache || cache.key !== key) return WEATHER_NO_DATA;
  if (!cache.text || now - cache.at > WEATHER_STALE_MS) return WEATHER_NO_DATA;
  return cache.text;
}

export function buildWeatherUrl(latitude: number, longitude: number, unit: WeatherUnit) {
  const temperatureUnit = unit === "f" ? "fahrenheit" : "celsius";
  return (
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
    `&current=temperature_2m&temperature_unit=${temperatureUnit}&timezone=auto`
  );
}

type FetchLike = (
  url: string,
  init?: { signal?: AbortSignal },
) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

/** الحرارة لسطر المدينة: من الكاش لو لسه طازة، وإلا قراءة جديدة، وإلا «—». */
export async function widgetWeatherText(
  place: { latitude: number; longitude: number },
  unit: WeatherUnit = "c",
  options: { now?: number; fetcher?: FetchLike } = {},
): Promise<string> {
  const now = options.now ?? Date.now();
  const fetcher = options.fetcher ?? (fetch as unknown as FetchLike);
  const key = weatherKey(place.latitude, place.longitude, unit);
  let cache: WeatherCache | null = null;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    cache = raw ? (JSON.parse(raw) as WeatherCache) : null;
  } catch {
    cache = null;
  }
  if (cache && cache.key === key && now - cache.at < WEATHER_REFRESH_MS) {
    return weatherFromCache(cache, key, now);
  }
  const controller = typeof AbortController === "undefined" ? null : new AbortController();
  const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
  try {
    const response = await fetcher(
      buildWeatherUrl(place.latitude, place.longitude, unit),
      controller ? { signal: controller.signal } : undefined,
    );
    if (!response.ok) return weatherFromCache(cache, key, now);
    const payload = (await response.json()) as { current?: { temperature_2m?: number } };
    const text = formatTemperature(payload?.current?.temperature_2m);
    if (text === WEATHER_NO_DATA) return weatherFromCache(cache, key, now);
    const stored: WeatherCache = { key, text, at: now };
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stored)).catch(() => undefined);
    return text;
  } catch {
    return weatherFromCache(cache, key, now);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

import * as Location from "expo-location";
import { serializedLocation } from "@/lib/location-serial";

export type PrayerPlace = { id: string; ar: string; en: string; latitude: number; longitude: number };

/** Manual fallback for people who refuse the location permission. */
export const PRAYER_PLACES: ReadonlyArray<PrayerPlace> = [
  { id: "cairo", ar: "القاهرة", en: "Cairo", latitude: 30.0444, longitude: 31.2357 },
  { id: "giza", ar: "الجيزة", en: "Giza", latitude: 30.0131, longitude: 31.2089 },
  { id: "alexandria", ar: "الإسكندرية", en: "Alexandria", latitude: 31.2001, longitude: 29.9187 },
  { id: "mansoura", ar: "المنصورة", en: "Mansoura", latitude: 31.0409, longitude: 31.3785 },
  { id: "tanta", ar: "طنطا", en: "Tanta", latitude: 30.7865, longitude: 31.0004 },
  { id: "zagazig", ar: "الزقازيق", en: "Zagazig", latitude: 30.5877, longitude: 31.502 },
  { id: "damietta", ar: "دمياط", en: "Damietta", latitude: 31.4165, longitude: 31.8133 },
  { id: "port_said", ar: "بورسعيد", en: "Port Said", latitude: 31.2653, longitude: 32.3019 },
  { id: "suez", ar: "السويس", en: "Suez", latitude: 29.9668, longitude: 32.5498 },
  { id: "ismailia", ar: "الإسماعيلية", en: "Ismailia", latitude: 30.5965, longitude: 32.2715 },
  { id: "asyut", ar: "أسيوط", en: "Asyut", latitude: 27.1809, longitude: 31.1837 },
  { id: "sohag", ar: "سوهاج", en: "Sohag", latitude: 26.5591, longitude: 31.6957 },
  { id: "minya", ar: "المنيا", en: "Minya", latitude: 28.1099, longitude: 30.7503 },
  { id: "luxor", ar: "الأقصر", en: "Luxor", latitude: 25.6872, longitude: 32.6396 },
  { id: "aswan", ar: "أسوان", en: "Aswan", latitude: 24.0889, longitude: 32.8998 },
  { id: "hurghada", ar: "الغردقة", en: "Hurghada", latitude: 27.2579, longitude: 33.8116 },
  { id: "sharm", ar: "شرم الشيخ", en: "Sharm El Sheikh", latitude: 27.9158, longitude: 34.33 },
  { id: "october", ar: "6 أكتوبر", en: "6th of October", latitude: 29.9285, longitude: 30.9188 },
];

export function findPrayerPlace(id: string | null | undefined) {
  return PRAYER_PLACES.find((place) => place.id === id) ?? null;
}

/** Last city name that came back from the geocoder, so the widget never shows a blank place. */
let cachedPlaceLabel: { ar: string; en: string } | null = null;

export function lastKnownPlaceLabel() {
  return cachedPlaceLabel;
}

const ARABIC_LETTER = /[\u0600-\u06FF]/;

/**
 * The platform geocoder answers in the phone's language, so an English phone hands back
 * "Saft Al Laban" for a village whose real name is «صفط اللبن». OpenStreetMap answers in the
 * language we ask for, so it is only consulted when the first name came back without Arabic.
 */
async function arabicPlaceName(latitude: number, longitude: number): Promise<string | null> {
  const url =
    "https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=ar" +
    `&lat=${latitude}&lon=${longitude}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "OMNI-LIFE/1.0.98" },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { address?: Record<string, string | undefined> };
    const address = data.address ?? {};
    const name = (address.city ?? address.town ?? address.village ?? address.suburb ?? address.county ?? address.state ?? "").trim();
    return name && ARABIC_LETTER.test(name) ? name : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** City name for a coordinate. Falls back to the previous good name, then to a neutral label. */
async function reversePlaceLabel(latitude: number, longitude: number): Promise<{ ar: string; en: string }> {
  try {
    const results = await Location.reverseGeocodeAsync({ latitude, longitude });
    const hit = results[0];
    if (hit) {
      const name = (hit.city ?? hit.subregion ?? hit.region ?? "").trim();
      if (name) {
        const arabic = ARABIC_LETTER.test(name) ? name : await arabicPlaceName(latitude, longitude);
        cachedPlaceLabel = { ar: arabic ?? name, en: name };
        return cachedPlaceLabel;
      }
    }
  } catch {
    // Offline or the geocoder refused: the cached name is better than a placeholder.
  }
  return cachedPlaceLabel ?? { ar: "موقعك", en: "Your location" };
}

export type ResolvedPlace = { latitude: number; longitude: number; labelAr: string; labelEn: string; source: "gps" | "city" };

/** Device position with a manual-city fallback; never throws, so the screen can always render. */
export async function resolveDevicePlace(fallback: PrayerPlace | null, options: { requestPermission?: boolean } = {}): Promise<ResolvedPlace | null> {
  try {
    // A background refresh (the widget following the phone) must never open a permission dialog:
    // only the screen the user opened asks, everything else checks what was already granted.
    // وكل النداءات بتعدّي على طابور واحد عشان الموديول الأصلي ميقفلش التطبيق لو شاشتين سألوا مع بعض.
    const fix = await serializedLocation(async () => {
      const permission = options.requestPermission === false
        ? await Location.getForegroundPermissionsAsync()
        : await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") return null;
      const last = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000, requiredAccuracy: 5000 });
      return last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    });
    if (fix) {
      const label = await reversePlaceLabel(fix.coords.latitude, fix.coords.longitude);
      return { latitude: fix.coords.latitude, longitude: fix.coords.longitude, labelAr: label.ar, labelEn: label.en, source: "gps" };
    }
  } catch {
    // Permission refused or the fix failed: the manual city is the answer.
  }
  if (fallback) return { latitude: fallback.latitude, longitude: fallback.longitude, labelAr: fallback.ar, labelEn: fallback.en, source: "city" };
  return null;
}

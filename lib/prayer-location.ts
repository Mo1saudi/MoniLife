import * as Location from "expo-location";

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
  { id: "october", ar: "٦ أكتوبر", en: "6th of October", latitude: 29.9285, longitude: 30.9188 },
];

export function findPrayerPlace(id: string | null | undefined) {
  return PRAYER_PLACES.find((place) => place.id === id) ?? null;
}

export type ResolvedPlace = { latitude: number; longitude: number; labelAr: string; labelEn: string; source: "gps" | "city" };

/** Device position with a manual-city fallback; never throws, so the screen can always render. */
export async function resolveDevicePlace(fallback: PrayerPlace | null): Promise<ResolvedPlace | null> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status === "granted") {
      const last = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000, requiredAccuracy: 5000 });
      const current = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      if (current) {
        return { latitude: current.coords.latitude, longitude: current.coords.longitude, labelAr: "مكانك الحالي", labelEn: "Your location", source: "gps" };
      }
    }
  } catch {
    // Permission refused or the fix failed: the manual city is the answer.
  }
  if (fallback) return { latitude: fallback.latitude, longitude: fallback.longitude, labelAr: fallback.ar, labelEn: fallback.en, source: "city" };
  return null;
}

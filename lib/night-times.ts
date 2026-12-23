/**
 * أوقات الليل الإضافية: منتصف الليل الشرعي وبداية الثلث الأخير، محسوبة من المغرب للفجر.
 * المغرب هو بداية الليل، والفجر نهايته — ولو الفجر بعد المغرب بيوم، بنعدّي اليوم.
 */
export type NightTimes = { midnight: Date | null; lastThird: Date | null };

const DAY_MS = 24 * 60 * 60 * 1000;

export function nightTimes(maghrib: Date | null | undefined, fajr: Date | null | undefined): NightTimes {
  if (!maghrib || !fajr) return { midnight: null, lastThird: null };
  const start = maghrib.getTime();
  let end = fajr.getTime();
  if (end <= start) end += DAY_MS;
  const span = end - start;
  return {
    midnight: new Date(start + span / 2),
    lastThird: new Date(start + (span * 2) / 3),
  };
}

/** ساعة بصيغة 12 ساعة زي باقي مواقيت التطبيق، بأرقام لاتينية. */
export function clockLabel(date: Date, isArabic: boolean) {
  // بنقرّب لأقرب دقيقة: الثلث الأخير بيطلع 1:12:40 وبيتعرض 1:13.
  const rounded = new Date(Math.round(date.getTime() / 60000) * 60000);
  const hours = rounded.getHours();
  const minutes = rounded.getMinutes();
  const suffix = hours < 12 ? (isArabic ? "ص" : "AM") : (isArabic ? "م" : "PM");
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

/**
 * Arabic wording for a number of minutes.
 *
 * Arabic number agreement: 1 is «دقيقة», 2 is «دقيقتين», 3 to 10 take the plural «دقايق», and 11
 * and up go back to the singular «دقيقة». The widget's Kotlin renderer keeps the same table in
 * `PrayerWidgetRenderer.durationWords`, so the two never drift.
 */
export function arabicMinutes(minutes: number): string {
  const n = Math.max(0, Math.round(minutes));
  if (n === 1) return "دقيقة";
  if (n === 2) return "دقيقتين";
  if (n <= 10) return `${n} دقايق`;
  return `${n} دقيقة`;
}

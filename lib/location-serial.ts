/**
 * كل نداءات expo-location بتمشي في طابور واحد.
 *
 * الموديول الأصلي بيلف على قائمة الطلبات المعلّقة وهو بيسلّم نتايجها؛ لو شاشتين طلبوا موقع في نفس
 * اللحظة (وقت الصلاة + تذكير بالمكان مثلًا) بيحصل ConcurrentModificationException والتطبيق بيقفل
 * على أندرويد. الطابور ده بيمنع إن طلبين يبقوا شغالين في نفس الوقت.
 */
let tail: Promise<unknown> = Promise.resolve();

export function serializedLocation<T>(work: () => Promise<T>): Promise<T> {
  const run = tail.then(work, work);
  tail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

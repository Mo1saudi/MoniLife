/**
 * إظهار/إخفاء قسم التمارين: المستخدم يشيله ويرجّعه من مكان واحد.
 * التفضيل محلي على الجهاز (زي باقي تفضيلات الواجهة).
 */
export const EXERCISES_VISIBLE_KEY = "omni.fitness.visible.v1";

export function parseExercisesVisible(raw: string | null): boolean {
  if (raw === "false") return false;
  return true;
}

export function serializeExercisesVisible(visible: boolean): string {
  return visible ? "true" : "false";
}

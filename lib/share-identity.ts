/**
 * هوية المشاركة: السيرفر بيستخدم معرّف داخلي `u<userId>@omni.local` بدل الإيميل.
 * المعرّف ده بيتحسب هنا ومينفعش يظهر للمستخدم في الشاشة.
 */

const INTERNAL = /^u[0-9a-z-]+@omni\.local$/i;

export function isInternalShareIdentity(value: string): boolean {
  return INTERNAL.test(value.trim());
}

/** المعرّف الداخلي لصاحب الحساب — نفس الشكل اللي السيرفر بيرجّعه. */
export function shareIdentityFor(userId: string): string {
  return userId ? `u${userId}@omni.local` : "";
}

/** الاسم اللي يظهر في الشاشة: إيميل حقيقي زي ما هو، ومعرّف داخلي بيتشال. */
export function friendlyShareIdentity(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || isInternalShareIdentity(trimmed)) return null;
  return trimmed;
}

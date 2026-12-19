import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * خدمة المشاركة المستقلة: شغّالة على سيرفر omni-life-server لوحده.
 *
 * مش بتعتمد على جلسة التطبيق الأساسية ولا على JWT_SECRET بتاعها — التطبيق بيبعت
 * معرّفه الداخلي (userId) + توكن مشتق منه بـHMAC بمفتاح المشاركة. البيانات اللي
 * بتتخزن هي الدعوة والمشارك والحالة بس، ومفيش أي لمس لبيانات المستخدم الأساسية.
 */

export const SHARE_TOKEN_DOMAIN = "omni-share:v1";

/** الهوية اللي بتتخزن في جداول المشاركة لمستخدم التطبيق. */
export function shareIdentityFor(userId: string): string {
  return `u${userId}@omni.local`;
}

/** التوكن اللي التطبيق بيبعته: HMAC-SHA256 على «omni-share:v1:<userId>». */
export function shareTokenFor(userId: string, key: string): string {
  return createHmac("sha256", key).update(`${SHARE_TOKEN_DOMAIN}:${userId}`).digest("hex");
}

export type ShareCaller = { userId: string; identity: string };

/**
 * بيتحقق من الهيدرز. بيرجّع null لو مفيش توكن سليم — والمتصل مش بيتعامل معاه كأي مستخدم.
 * المقارنة بتحصل في وقت ثابت عشان التوكن مايتسربش بالتقريب.
 */
export function verifyShareCaller(input: {
  userId?: string | null;
  token?: string | null;
  key?: string | null;
}): ShareCaller | null {
  const key = (input.key ?? "").trim();
  const userId = (input.userId ?? "").trim();
  const token = (input.token ?? "").trim().toLowerCase();
  if (!key || !userId || !token) return null;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) return null;
  if (!/^[a-f0-9]{64}$/.test(token)) return null;

  const expected = shareTokenFor(userId, key);
  const expectedBuffer = Buffer.from(expected, "hex");
  const candidateBuffer = Buffer.from(token, "hex");
  if (expectedBuffer.length !== candidateBuffer.length) return null;
  if (!timingSafeEqual(expectedBuffer, candidateBuffer)) return null;

  return { userId, identity: shareIdentityFor(userId) };
}

import { randomBytes } from "node:crypto";

/**
 * منطق المشاركة النقي: أكواد الدعوة، وتطبيع وسيلة التواصل، والتحقق من الحالة.
 * كل ده بدون أي وصول لقاعدة بيانات، عشان يتختبر لوحده.
 *
 * قواعد محمد: مفيش أي مشاركة قبل ما الطرف التاني يقبل، والدعوة تقبل إيميل أو رقم موبايل،
 * واللينك/الكود هو الطريق الأساسي.
 */

export type ShareKind = "expense" | "task";
export type ShareStatus = "pending" | "accepted" | "declined" | "revoked";

export const SHARE_CODE_LENGTH = 8;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** كود قصير يتكتب بالإيد، من غير حروف بتتلخبط (0/O, 1/I). */
export function generateShareCode(random: (size: number) => Buffer = randomBytes): string {
  const bytes = random(SHARE_CODE_LENGTH);
  let code = "";
  for (let index = 0; index < SHARE_CODE_LENGTH; index += 1) {
    code += CODE_ALPHABET[bytes[index] % CODE_ALPHABET.length];
  }
  return code;
}

export function normalizeShareCode(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, SHARE_CODE_LENGTH);
}

export function isValidShareCode(input: string): boolean {
  const code = normalizeShareCode(input);
  return code.length === SHARE_CODE_LENGTH && [...code].every((char) => CODE_ALPHABET.includes(char));
}

export type InviteTarget =
  | { kind: "email"; value: string }
  | { kind: "phone"; value: string };

/** بيقبل إيميل أو رقم موبايل (بصيغة مصرية أو دولية) ويرجّع الشكل اللي يتخزن. */
export function parseInviteTarget(raw: string): InviteTarget | null {
  const value = raw.trim();
  if (!value) return null;
  if (value.includes("@")) {
    const email = value.toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? { kind: "email", value: email } : null;
  }
  const digits = value.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) {
    return digits.length >= 10 && digits.length <= 16 ? { kind: "phone", value: digits } : null;
  }
  if (digits.startsWith("0") && digits.length === 11) return { kind: "phone", value: `+20${digits.slice(1)}` };
  if (digits.startsWith("20") && digits.length === 12) return { kind: "phone", value: `+${digits}` };
  return digits.length >= 10 && digits.length <= 15 ? { kind: "phone", value: `+${digits}` } : null;
}

export function canShare(status: ShareStatus): boolean {
  return status === "accepted";
}

/** نصيب كل واحد: المبلغ على عدد المشاركين، وباقي القرش بيتحط على أول واحد عشان المجموع يطابق. */
export function splitAmount(total: number, people: number): number[] {
  const count = Math.max(1, Math.floor(people));
  const cents = Math.round(Math.max(0, total) * 100);
  const base = Math.floor(cents / count);
  const remainder = cents - base * count;
  return Array.from({ length: count }, (_, index) => (base + (index < remainder ? 1 : 0)) / 100);
}

export function shareStatusLabelAr(status: ShareStatus): string {
  switch (status) {
    case "accepted":
      return "اتقبلت";
    case "declined":
      return "اترفضت";
    case "revoked":
      return "اتلغت";
    default:
      return "مستنية الرد";
  }
}

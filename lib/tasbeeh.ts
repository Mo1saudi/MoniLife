/**
 * حسابات المسبحة: 33 حبة في الدورة، 3 دورات، وورد يومي.
 * الأرقام كلها لاتينية زي باقي التطبيق، والحساب هنا بس عشان يتست.
 */
export const BEADS_PER_ROUND = 33;
export const ROUNDS_PER_SET = 3;
export const DEFAULT_WIRD = 500;

export const TASBEEH_DHIKR = [
  { id: "subhan", ar: "سُبْحَانَ الله", en: "SubhanAllah" },
  { id: "hamd", ar: "الْحَمْدُ لِلَّه", en: "Alhamdulillah" },
  { id: "akbar", ar: "اللهُ أَكْبَر", en: "Allahu Akbar" },
] as const;

export type TasbeehDhikr = (typeof TASBEEH_DHIKR)[number]["id"];

export type TasbeehDay = {
  /** يوم محلي بصيغة YYYY-MM-DD. */
  date: string;
  count: number;
  wird: number;
  dhikr: TasbeehDhikr;
  /** أول تسبيحة في الجلسة الحالية. */
  startedAt: number | null;
};

export function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function emptyDay(date = new Date()): TasbeehDay {
  return { date: localDateKey(date), count: 0, wird: DEFAULT_WIRD, dhikr: "subhan", startedAt: null };
}

/** الحبة اللي عليها الدور داخل الدورة: 312 تسبيحة = 9 دورات كاملة و15 حبة. */
export function beadIndex(count: number) {
  return ((count % BEADS_PER_ROUND) + BEADS_PER_ROUND) % BEADS_PER_ROUND;
}

/** الدورة الحالية داخل المجموعة: 0 و1 و2. */
export function roundIndex(count: number) {
  return Math.floor(count / BEADS_PER_ROUND) % ROUNDS_PER_SET;
}

/** كام دورة كاملة اتخلصت من الأول. */
export function completedRounds(count: number) {
  return Math.floor(count / BEADS_PER_ROUND);
}

/** باقي كام على الورد اليومي. */
export function wirdLeft(count: number, wird: number) {
  return Math.max(0, wird - count);
}

/** نسبة الورد 0..1. */
export function wirdProgress(count: number, wird: number) {
  if (wird <= 0) return 0;
  return Math.min(1, count / wird);
}

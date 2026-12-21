import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * أسئلة مراجعة الأسبوع: التقرير بيحكي الأرقام، والأسئلة دي بتخلي المستخدم يقول هو إيه اللي حصل
 * وإيه اللي جاي. الإجابات بتتحفظ على الجهاز وبتظهر معاه في المراجعة الجاية.
 */
export type WeeklyReflectionAnswers = Record<string, string>;

export const WEEKLY_REFLECTION_QUESTIONS: { key: string; ar: string; en: string }[] = [
  { key: "worked", ar: "إيه اللي نجح الأسبوع ده؟", en: "What worked this week?" },
  { key: "stuck", ar: "إيه اللي اتعطل وليه؟", en: "What got stuck, and why?" },
  { key: "next", ar: "هدف واحد للأسبوع الجاي؟", en: "One goal for next week?" },
];

const STORAGE_KEY = "omni-life:weekly-reflection:v1";

export async function loadWeeklyReflection(): Promise<{ answers: WeeklyReflectionAnswers; savedAt: string | null }> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return { answers: {}, savedAt: null };
    const parsed = JSON.parse(raw) as { answers?: WeeklyReflectionAnswers; savedAt?: string };
    return { answers: parsed.answers && typeof parsed.answers === "object" ? parsed.answers : {}, savedAt: parsed.savedAt ?? null };
  } catch {
    return { answers: {}, savedAt: null };
  }
}

export async function saveWeeklyReflection(answers: WeeklyReflectionAnswers): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ answers, savedAt: new Date().toISOString() }));
}

/** جملة واحدة تظهر في المراجعة: هدف الأسبوع اللي المستخدم كتبه بنفسه. */
export function weeklyReflectionSummary(answers: WeeklyReflectionAnswers): string | null {
  const goal = (answers.next ?? "").trim();
  return goal ? goal : null;
}

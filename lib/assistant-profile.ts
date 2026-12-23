/**
 * بروفايل المستخدم لمساعد OMNI: 5 أسئلة اختيارات بتتبني مرة واحدة، والمساعد بيستخدم
 * الإجابات دي في كل اقتراح. وكمان سجل آخر الاقتراحات عشان ميتكررش.
 */
export type AssistantQuestionId = "dayShape" | "freeTime" | "blocker" | "focus" | "startStyle";

export type AssistantOption = { id: string; ar: string; en: string; noteAr?: string; noteEn?: string };

export type AssistantQuestion = { id: AssistantQuestionId; ar: string; en: string; options: AssistantOption[] };

export const ASSISTANT_QUESTIONS: AssistantQuestion[] = [
  {
    id: "dayShape",
    ar: "يومك شكله إيه في الغالب؟",
    en: "What does your day usually look like?",
    options: [
      { id: "early", ar: "مزدحم من الصبح", en: "Busy from the morning", noteAr: "شغل أو دراسة بتبدأ بدري وتخلص بدري", noteEn: "Work or study starts and ends early" },
      { id: "late", ar: "يومي متأخر", en: "My day starts late", noteAr: "أهم شغلي بيبدأ بعد العصر", noteEn: "My main work starts after the afternoon" },
      { id: "flexible", ar: "يومي مرن", en: "My day is flexible", noteAr: "أنا اللي بحدد وقتي", noteEn: "I decide my own hours" },
      { id: "varies", ar: "متغيّر كل يوم", en: "It varies every day", noteAr: "مفيش نمط ثابت", noteEn: "No fixed pattern" },
    ],
  },
  {
    id: "freeTime",
    ar: "كام دقيقة فاضية عندك في اليوم تقدر تلتزم بيها؟",
    en: "How many free minutes can you commit to daily?",
    options: [
      { id: "m15", ar: "15 دقيقة", en: "15 minutes" },
      { id: "m30", ar: "30 دقيقة", en: "30 minutes" },
      { id: "m60", ar: "ساعة", en: "One hour" },
      { id: "m120", ar: "ساعتين أو أكتر", en: "Two hours or more" },
    ],
  },
  {
    id: "blocker",
    ar: "إيه أكتر حاجة بتعطّلك؟",
    en: "What gets in your way the most?",
    options: [
      { id: "phone", ar: "الموبايل والسوشيال", en: "Phone and social media" },
      { id: "overplan", ar: "بحط خطة أكبر من وقتي", en: "I plan more than I can do" },
      { id: "energy", ar: "طاقتي بتخلص بسرعة", en: "My energy runs out" },
      { id: "start", ar: "بصعّب البداية", en: "Starting is the hard part" },
    ],
  },
  {
    id: "focus",
    ar: "هدفك الأقرب في الشهرين الجايين؟",
    en: "Your closest goal for the next two months?",
    options: [
      { id: "money", ar: "الفلوس والشغل", en: "Money and work" },
      { id: "health", ar: "الصحة والجسم", en: "Health and body" },
      { id: "learn", ar: "التعلّم والمهارة", en: "Learning a skill" },
      { id: "people", ar: "العلاقات والأهل", en: "Relationships and family" },
    ],
  },
  {
    id: "startStyle",
    ar: "بتحب تبدأ إزاي؟",
    en: "How do you like to start?",
    options: [
      { id: "tiny", ar: "بحاجة صغيرة جدًا", en: "With something tiny" },
      { id: "scheduled", ar: "بميعاد ثابت كل يوم", en: "At a fixed time daily" },
      { id: "buddy", ar: "مع حد بيحاسبني", en: "With someone keeping me accountable" },
      { id: "reward", ar: "بمكافأة بعد كل أسبوع", en: "With a weekly reward" },
    ],
  },
];

export type AssistantProfile = Partial<Record<AssistantQuestionId, string>>;

export const ASSISTANT_PROFILE_KEY = "omni-life:assistant:profile:v1";
export const ASSISTANT_HISTORY_KEY = "omni-life:assistant:history:v1";
export const ASSISTANT_HISTORY_LIMIT = 5;

/** بيرجّع بس الإجابات اللي على أسئلة معروفة وباختيارات موجودة. */
export function normalizeProfile(raw: unknown): AssistantProfile {
  const value = (raw ?? {}) as Record<string, unknown>;
  const next: AssistantProfile = {};
  for (const question of ASSISTANT_QUESTIONS) {
    const answer = value[question.id];
    if (typeof answer === "string" && question.options.some((option) => option.id === answer)) {
      next[question.id] = answer;
    }
  }
  return next;
}

export function profileComplete(profile: AssistantProfile) {
  return ASSISTANT_QUESTIONS.every((question) => Boolean(profile[question.id]));
}

export function profileAnswerLabel(profile: AssistantProfile, id: AssistantQuestionId, isArabic: boolean) {
  const question = ASSISTANT_QUESTIONS.find((item) => item.id === id);
  const option = question?.options.find((item) => item.id === profile[id]);
  if (!option) return null;
  return isArabic ? option.ar : option.en;
}

/** بصمة نصية للمقارنة: أول 6 كلمات من غير تشكيل ولا علامات. */
export function suggestionFingerprint(text: string) {
  return text
    .replace(/[\u064B-\u0652]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .split(" ")
    .slice(0, 6)
    .join(" ");
}

/** الاقتراح مكرر لو بصمته زي أي اقتراح في آخر 5. */
export function isRepeatedSuggestion(candidate: string, recent: string[]) {
  const fingerprint = suggestionFingerprint(candidate);
  if (!fingerprint) return false;
  return recent.slice(0, ASSISTANT_HISTORY_LIMIT).some((item) => suggestionFingerprint(item) === fingerprint);
}

/** بيسجّل الاقتراح في السجل ويقصّه على 5، من غير تكرار. */
export function pushSuggestionHistory(recent: string[], candidate: string) {
  const fingerprint = suggestionFingerprint(candidate);
  const kept = recent.filter((item) => suggestionFingerprint(item) !== fingerprint);
  return [candidate, ...kept].slice(0, ASSISTANT_HISTORY_LIMIT);
}

/** سطر البروفايل اللي بيتحط في الطلب، عشان المساعد يبني عليه. */
export function profilePromptLine(profile: AssistantProfile) {
  const parts = ASSISTANT_QUESTIONS.map((question) => {
    const label = profileAnswerLabel(profile, question.id, true);
    return label ? `${question.ar} ${label}` : null;
  }).filter(Boolean);
  return parts.length ? parts.join(" · ") : "";
}

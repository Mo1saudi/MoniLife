import { generateGeminiText } from "./gemini-service";

/**
 * The app's advisor: a real model behind the server, never a canned reply and never a key inside the APK.
 * The key lives in the server environment (GEMINI_API_KEY), each identity gets a daily allowance so a
 * single phone cannot run up the bill, and the model only sees the numbers the app already shows the user.
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const usage = new Map<string, { dayStart: number; count: number }>();

export function advisorDailyLimit(): number {
  const configured = Number(process.env.ADVISOR_DAILY_LIMIT ?? "");
  return Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : 20;
}

/** Counts one question against today's allowance; returns what is left. */
export function consumeAdvisorQuota(identity: string): { allowed: boolean; remaining: number; limit: number } {
  const limit = advisorDailyLimit();
  const key = (identity || "anonymous").trim().toLowerCase();
  const now = Date.now();
  const current = usage.get(key);
  if (!current || now - current.dayStart >= DAY_MS) {
    usage.set(key, { dayStart: now, count: 1 });
    return { allowed: true, remaining: limit - 1, limit };
  }
  if (current.count >= limit) return { allowed: false, remaining: 0, limit };
  current.count += 1;
  return { allowed: true, remaining: Math.max(0, limit - current.count), limit };
}

export type AdvisorContext = {
  openTasks?: number;
  doneToday?: number;
  todaySpendEgp?: number;
  monthSpendEgp?: number;
  topCategory?: string;
  habitsDone?: number;
  habitsPlanned?: number;
  nextPrayer?: string;
  waterMl?: number;
  balanceEgp?: number;
};

export type AdvisorInput = { message: string; isArabic: boolean; userName?: string; identity?: string; context?: AdvisorContext };

const SYSTEM_AR = `أنت مساعد OMNI LIFE الذكي. بتتكلم مصري طبيعي، مختصر ومفيد، من غير مبالغة ولا حشو.
قواعدك:
- استخدم أرقام المستخدم اللي في السياق لو موجودة، واذكرها كأرقامه هو. لو رقم مش موجود متخترعش رقم.
- جاوب على أي سؤال عن التطبيق أو عن يومه أو أرقامه بمنطق: قول الملاحظة، وبعدها خطوة عملية واحدة.
- متديش نصايح مالية خطيرة (استثمار، قروض، مخاطرة) ولو اتسألت قول إن ده خارج نطاقك واقترح يسأل متخصص.
- متذكرش إنك موديل أو إن فيه سيرفر. أنت المستشار جوه التطبيق.
- الرد في ١-٤ جمل، بحد أقصى ٤٥٠ حرف.`;

const SYSTEM_EN = `You are the OMNI LIFE advisor. You speak plainly and briefly, with no filler.
Rules:
- Use the user's own numbers from the context when present, and name them as theirs. Never invent a number that is missing.
- Answer any question about the app or the user's day with one observation and one concrete next step.
- Refuse risky financial advice (investing, loans, speculation) and suggest a professional instead.
- Never mention being a model or a server. You are the advisor inside the app.
- One to four sentences, at most 450 characters.`;

export async function askAdvisor(input: AdvisorInput): Promise<{ reply: string; remaining: number; limit: number }> {
  const quota = consumeAdvisorQuota(input.identity ?? "anonymous");
  if (!quota.allowed) {
    return {
      reply: input.isArabic
        ? `وصلت للحد اليومي (${quota.limit} رسالة). نكمل بكرة، أو استخدم الملخصات الجاهزة في التطبيق دلوقتي.`
        : `You reached today's limit (${quota.limit} messages). We can continue tomorrow, or use the built-in summaries now.`,
      remaining: 0,
      limit: quota.limit,
    };
  }
  const context = Object.fromEntries(Object.entries(input.context ?? {}).filter(([, value]) => value !== undefined && value !== null));
  const reply = await generateGeminiText({
    system: input.isArabic ? SYSTEM_AR : SYSTEM_EN,
    prompt: JSON.stringify({ question: input.message, userName: input.userName ?? "", context }),
    maxOutputTokens: 320,
  });
  const cleaned = reply.replace(/\s+/g, " ").trim().slice(0, 600);
  if (!cleaned) throw new Error("advisor_empty_reply");
  return { reply: cleaned, remaining: quota.remaining, limit: quota.limit };
}

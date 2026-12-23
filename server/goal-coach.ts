/**
 * مساعد الأهداف: يقترح صياغة الهدف وخطواته وعاداته بالعامية المصرية.
 *
 * المفاتيح كلها على السيرفر بس (GROQ_API_KEY / OPENROUTER_API_KEY / GEMINI_API_KEY)،
 * والترتيب: Groq → OpenRouter → Gemini. لو كله فشل بيرجع ok:false والتطبيق بيكمّل
 * بالفورم اليدوي عادي، فمفيش شاشة بتقف.
 */
import { sanitizeAiText } from "./ai-engine";

export type GoalCoachAction = "draft_goal" | "split_steps" | "suggest_habits" | "improve_habit";

export type GoalCoachInput = {
  action: GoalCoachAction;
  title?: string;
  outcome?: string;
  steps?: string[];
  habits?: string[];
  year?: number | null;
  identity?: string | null;
  /** بروفايل المستخدم من أسئلة التعريف، سطر واحد. */
  profile?: string | null;
  /** آخر الاقتراحات اللي اترشحت له، عشان ميتكررش. */
  recent?: string[];
};

export type GoalCoachSuggestion =
  | { kind: "goal"; title: string; outcome: string; steps: string[] }
  | { kind: "steps"; steps: string[] }
  | { kind: "habits"; habits: { title: string; daysPerWeek: number; why: string }[] }
  | { kind: "habit"; title: string; detail: string; daysPerWeek: number };

const TIMEOUT_MS = 12_000;
const WINDOW_MS = 60_000;
const MAX_PER_MINUTE = 12;
const rate = new Map<string, { startedAt: number; count: number }>();

const SYSTEM = [
  "انت مساعد عربي جوه تطبيق OMNI LIFE، بتتكلم مصري بسيط وودود.",
  "شغلتك تساعد المستخدم يكتب هدفه صح، ويقسّمه خطوات صغيرة، ويختار عادات تخدم الهدف.",
  "قواعد: جمل قصيرة، فعل في الأول، من غير كلام تحفيزي فاضي، ومن غير أي حاجة دينية أو طبية أو مالية متخصصة.",
  "كل خطوة لازم تكون قابلة للتنفيذ في أسبوع واحد على الأكثر.",
  "الاقتراح لازم يكون مبني على بروفايل المستخدم اللي هيوصلك، ومختلف عن أي اقتراح اترشح له قبل كده — لو رجع لك بنفس الطلب، غيّر الزاوية والتفاصيل مش الصياغة بس.",
  "الرد JSON صحيح بس، من غير أي شرح بره الـJSON، وبنفس شكل المفاتيح المطلوب.",
].join(" ");

function shapeFor(action: GoalCoachAction) {
  if (action === "draft_goal") return '{"title": string, "outcome": string, "steps": string[]}';
  if (action === "split_steps") return '{"steps": string[]}';
  if (action === "suggest_habits") return '{"habits": [{"title": string, "daysPerWeek": number, "why": string}]}';
  return '{"title": string, "detail": string, "daysPerWeek": number}';
}

function contextFor(input: GoalCoachInput) {
  const lines: string[] = [];
  if (input.profile) lines.push(`بروفايل المستخدم: ${input.profile}.`);
  const recent = (input.recent ?? []).filter(Boolean).slice(0, 5);
  if (recent.length) lines.push(`اقتراحات اتقالت له قبل كده وممنوع تتكرر: ${recent.join(" | ")}.`);
  return lines.join("\n");
}

function promptFor(input: GoalCoachInput) {
  const context = contextFor(input);
  const year = input.year ? `الهدف مربوط بسنة ${input.year}.` : "الهدف مفتوح من غير سنة.";
  const steps = (input.steps ?? []).slice(0, 8);
  const habits = (input.habits ?? []).slice(0, 6);
  if (input.action === "draft_goal") {
    return `${context}\nالهدف المبدئي من المستخدم: «${input.title ?? ""}». ${year}\nاكتب: عنوان واضح للهدف، والنتيجة النهائية بجملة واحدة قابلة للقياس، و3 لـ5 خطوات مرتبة من الأول للآخر.`;
  }
  if (input.action === "split_steps") {
    return `${context}\nالهدف: «${input.title ?? ""}». النتيجة النهائية: «${input.outcome ?? "غير مكتوبة"}». ${year}\nقسّمه لـ3 لـ6 خطوات صغيرة مرتبة، كل خطوة تبدأ بفعل وتخلص في أسبوع.`;
  }
  if (input.action === "suggest_habits") {
    return `${context}\nالهدف: «${input.title ?? ""}». النتيجة: «${input.outcome ?? "غير مكتوبة"}». الخطوات الحالية: ${steps.length ? steps.join(" | ") : "مفيش"}.\nاقترح 2 لـ4 عادات يومية أو أسبوعية بتخدم الهدف ده، ولكل عادة عدد أيام في الأسبوع (1-7) وسبب قصير.`;
  }
  return `${context}\nالعادة الحالية: «${input.title ?? ""}». الهدف اللي بتخدمه: «${input.outcome ?? "غير محدد"}».\nحسّن صياغتها لتبقى عادة واضحة وقابلة للقياس، وحدد عدد أيام في الأسبوع (1-7).`;
}

async function postJson(url: string, headers: Record<string, string>, body: unknown) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: controller.signal });
    if (!response.ok) return null;
    return (await response.json()) as any;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseJsonText(text: string | null | undefined): any {
  if (!text) return null;
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const candidates = [cleaned];
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  if (first >= 0 && last > first) candidates.push(cleaned.slice(first, last + 1));
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // جرّب الشكل التاني.
    }
  }
  return null;
}

function cleanList(value: unknown, max: number, length = 120): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? sanitizeAiText(item, length).trim() : ""))
    .filter((item) => item.length > 1)
    .slice(0, max);
}

function normalize(action: GoalCoachAction, raw: any): GoalCoachSuggestion | null {
  if (!raw || typeof raw !== "object") return null;
  if (action === "draft_goal") {
    const title = typeof raw.title === "string" ? sanitizeAiText(raw.title, 90).trim() : "";
    const outcome = typeof raw.outcome === "string" ? sanitizeAiText(raw.outcome, 200).trim() : "";
    const steps = cleanList(raw.steps, 6);
    if (!title) return null;
    return { kind: "goal", title, outcome, steps: steps.length ? steps : [] };
  }
  if (action === "split_steps") {
    const steps = cleanList(raw.steps, 7);
    return steps.length ? { kind: "steps", steps } : null;
  }
  if (action === "suggest_habits") {
    const list = Array.isArray(raw.habits) ? raw.habits : [];
    const habits = list
      .map((item: any) => ({
        title: typeof item?.title === "string" ? sanitizeAiText(item.title, 90).trim() : "",
        daysPerWeek: Math.min(7, Math.max(1, Math.round(Number(item?.daysPerWeek) || 3))),
        why: typeof item?.why === "string" ? sanitizeAiText(item.why, 120).trim() : "",
      }))
      .filter((item: { title: string }) => item.title.length > 1)
      .slice(0, 4);
    return habits.length ? { kind: "habits", habits } : null;
  }
  const title = typeof raw.title === "string" ? sanitizeAiText(raw.title, 90).trim() : "";
  if (!title) return null;
  return {
    kind: "habit",
    title,
    detail: typeof raw.detail === "string" ? sanitizeAiText(raw.detail, 160).trim() : "",
    daysPerWeek: Math.min(7, Math.max(1, Math.round(Number(raw.daysPerWeek) || 3))),
  };
}

type Provider = { name: string; key: string; model: string; ask: (prompt: string) => Promise<string | null> };

const providers: Provider[] = [
  {
    name: "groq",
    key: (process.env.GROQ_API_KEY ?? "").trim(),
    model: (process.env.GROQ_MODEL ?? "").trim() || "llama-3.3-70b-versatile",
    ask: async (prompt) => {
      const payload = await postJson("https://api.groq.com/openai/v1/chat/completions", { Authorization: `Bearer ${(process.env.GROQ_API_KEY ?? "").trim()}` }, {
        model: (process.env.GROQ_MODEL ?? "").trim() || "llama-3.3-70b-versatile",
        temperature: 0.4,
        max_tokens: 800,
        response_format: { type: "json_object" },
        messages: [{ role: "system", content: SYSTEM }, { role: "user", content: prompt }],
      });
      return payload?.choices?.[0]?.message?.content ?? null;
    },
  },
  {
    name: "openrouter",
    key: (process.env.OPENROUTER_API_KEY ?? "").trim(),
    model: (process.env.OPENROUTER_MODEL ?? "").trim() || "meta-llama/llama-3.3-70b-instruct:free",
    ask: async (prompt) => {
      const payload = await postJson(
        "https://openrouter.ai/api/v1/chat/completions",
        { Authorization: `Bearer ${(process.env.OPENROUTER_API_KEY ?? "").trim()}`, "HTTP-Referer": "https://omnilife-eg.vercel.app", "X-Title": "OMNI LIFE" },
        {
          model: (process.env.OPENROUTER_MODEL ?? "").trim() || "meta-llama/llama-3.3-70b-instruct:free",
          temperature: 0.4,
          max_tokens: 800,
          response_format: { type: "json_object" },
          messages: [{ role: "system", content: SYSTEM }, { role: "user", content: prompt }],
        },
      );
      return payload?.choices?.[0]?.message?.content ?? null;
    },
  },
  {
    name: "gemini",
    key: (process.env.GEMINI_API_KEY ?? "").trim(),
    model: (process.env.GEMINI_MODEL ?? "").trim() || "gemini-2.5-flash",
    ask: async (prompt) => {
      // نفس مسار Gemini اللي المستشار بيشتغل بيه في الإنتاج (نفس المفتاح والموديل)
      try {
        const { generateGeminiText } = await import("./gemini-service");
        const text = await generateGeminiText({ system: SYSTEM, prompt, maxOutputTokens: 800, responseMimeType: "application/json", feature: "smart_planning" });
        return text?.trim() || null;
      } catch {
        return null;
      }
    },
  },
];

export function goalCoachStatus() {
  const ready = providers.filter((provider) => provider.key);
  return { configured: ready.length > 0, providers: ready.map((provider) => provider.name) };
}

function consume(identity: string | null | undefined) {
  const key = (identity ?? "anonymous").toLowerCase();
  const now = Date.now();
  const current = rate.get(key);
  if (!current || now - current.startedAt >= WINDOW_MS) {
    rate.set(key, { startedAt: now, count: 1 });
    return true;
  }
  if (current.count >= MAX_PER_MINUTE) return false;
  current.count += 1;
  return true;
}

export type GoalCoachResult =
  | { ok: true; provider: string; suggestion: GoalCoachSuggestion }
  | { ok: false; code: "not_configured" | "rate_limited" | "unavailable" };

export async function runGoalCoach(input: GoalCoachInput): Promise<GoalCoachResult> {
  if (!goalCoachStatus().configured) return { ok: false, code: "not_configured" };
  if (!consume(input.identity)) return { ok: false, code: "rate_limited" };
  const prompt = promptFor({ ...input, title: sanitizeAiText(input.title ?? "", 200), outcome: sanitizeAiText(input.outcome ?? "", 300) });
  for (const provider of providers) {
    if (!provider.key) continue;
    const text = await provider.ask(prompt);
    const suggestion = normalize(input.action, parseJsonText(text));
    if (suggestion) return { ok: true, provider: provider.name, suggestion };
  }
  return { ok: false, code: "unavailable" };
}

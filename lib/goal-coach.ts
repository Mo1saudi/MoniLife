import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";

import {
  ASSISTANT_HISTORY_KEY,
  ASSISTANT_PROFILE_KEY,
  isRepeatedSuggestion,
  normalizeProfile,
  profilePromptLine,
  pushSuggestionHistory,
} from "@/lib/assistant-profile";

import type { GoalCoachAction, GoalCoachInput, GoalCoachResult } from "@/server/goal-coach";

export type { GoalCoachAction, GoalCoachInput, GoalCoachResult };

/**
 * مساعد الأهداف بيكلم سيرفر المساعد بس (omni-life-server)، وكل باقي التطبيق
 * (login / sync / النسخ الاحتياطي) بيفضل على نفس السيرفر الأساسي زي ما هو.
 * الـendpoint عام ومش بيحتاج تسجيل دخول ولا بيلمس قاعدة بيانات — بياخد نص
 * المستخدم ويرجّع اقتراح.
 */
const ASSISTANT_BASE_URL = (process.env.EXPO_PUBLIC_GOAL_COACH_URL ?? "").trim() || "https://omni-life-server.vercel.app";
const ASSISTANT_ENDPOINT = `${ASSISTANT_BASE_URL}/api/trpc/goalCoach`;

type BatchPayload = { result?: { data?: { json?: unknown } }; error?: { json?: { message?: string; data?: { code?: string } } } };

function unwrap(raw: unknown): unknown {
  const list = Array.isArray(raw) ? (raw as BatchPayload[]) : [];
  const first = list[0];
  if (!first || first.error) return null;
  return first.result?.data?.json ?? null;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** المساعد متاح؟ لو السيرفر مالوش مفاتيح أو النت واقف، الواجهة بتخفي زراره وتكمّل يدوي. */
export function useGoalCoachAvailability() {
  const [state, setState] = useState<{ available: boolean; loading: boolean }>({ available: false, loading: true });
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    const input = encodeURIComponent(JSON.stringify({ "0": { json: null } }));
    fetch(`${ASSISTANT_ENDPOINT}.status?batch=1&input=${input}`, { signal: controller.signal })
      .then(readJson)
      .then((raw) => {
        const status = unwrap(raw) as { configured?: boolean } | null;
        if (alive) setState({ available: Boolean(status?.configured), loading: false });
      })
      .catch(() => {
        if (alive) setState({ available: false, loading: false });
      })
      .finally(() => clearTimeout(timer));
    return () => {
      alive = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, []);
  return state;
}

/** تشغيل المساعد: أي فشل بيرجع ok:false من غير ما يرمي استثناء على الشاشة. */
async function readAssistantMemory(): Promise<{ profile: string; recent: string[] }> {
  try {
    const [profileRaw, historyRaw] = await Promise.all([
      AsyncStorage.getItem(ASSISTANT_PROFILE_KEY),
      AsyncStorage.getItem(ASSISTANT_HISTORY_KEY),
    ]);
    const profile = profileRaw ? profilePromptLine(normalizeProfile(JSON.parse(profileRaw))) : "";
    const recent = historyRaw ? (JSON.parse(historyRaw) as unknown) : [];
    return { profile, recent: Array.isArray(recent) ? recent.filter((item): item is string => typeof item === "string") : [] };
  } catch {
    return { profile: "", recent: [] };
  }
}

/** نص الاقتراح من أي نوع رد، عشان سجل التكرار. */
function suggestionText(result: GoalCoachResult): string {
  const data = result as unknown as { title?: string; outcome?: string; steps?: string[]; habits?: { title?: string }[]; detail?: string };
  if (data.title) return `${data.title} ${data.outcome ?? ""}`.trim();
  if (Array.isArray(data.habits) && data.habits.length) return data.habits.map((item) => item.title ?? "").join(" ");
  if (Array.isArray(data.steps) && data.steps.length) return data.steps.join(" ");
  return data.detail ?? "";
}

async function postCoach(input: Omit<GoalCoachInput, "identity">, signal: AbortSignal): Promise<GoalCoachResult> {
  const response = await fetch(`${ASSISTANT_ENDPOINT}.run?batch=1`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ "0": { json: input } }),
    signal,
  });
  const raw = await readJson(response);
  const result = unwrap(raw) as GoalCoachResult | null;
  if (result && typeof result === "object" && "ok" in result) return result;
  return { ok: false, code: "unavailable" };
}

export function useRunGoalCoach() {
  const [pending, setPending] = useState(false);
  const run = useCallback(async (input: Omit<GoalCoachInput, "identity">): Promise<GoalCoachResult> => {
    setPending(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const memory = await readAssistantMemory();
      const enriched = { ...input, profile: memory.profile || null, recent: memory.recent };
      let result = await postCoach(enriched, controller.signal);
      // اقتراح مكرر؟ بنطلب مرة تانية بزاوية مختلفة، وبعدها بنقبل اللي رجع.
      if (result.ok) {
        const text = suggestionText(result);
        if (text && isRepeatedSuggestion(text, memory.recent)) {
          const retry = await postCoach(
            { ...enriched, recent: [`${text} (مرفوض: مكرر)`, ...memory.recent].slice(0, 5) },
            controller.signal,
          );
          if (retry.ok) result = retry;
        }
        const accepted = suggestionText(result);
        if (accepted) {
          const nextHistory = pushSuggestionHistory(memory.recent, accepted);
          void AsyncStorage.setItem(ASSISTANT_HISTORY_KEY, JSON.stringify(nextHistory)).catch(() => null);
        }
      }
      return result;
    } catch {
      return { ok: false, code: "unavailable" };
    } finally {
      clearTimeout(timer);
      setPending(false);
    }
  }, []);
  return { pending, run };
}

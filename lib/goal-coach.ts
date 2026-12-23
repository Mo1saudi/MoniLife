import { useCallback, useEffect, useState } from "react";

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
export function useRunGoalCoach() {
  const [pending, setPending] = useState(false);
  const run = useCallback(async (input: Omit<GoalCoachInput, "identity">): Promise<GoalCoachResult> => {
    setPending(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await fetch(`${ASSISTANT_ENDPOINT}.run?batch=1`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ "0": { json: input } }),
        signal: controller.signal,
      });
      const raw = await readJson(response);
      const result = unwrap(raw) as GoalCoachResult | null;
      if (result && typeof result === "object" && "ok" in result) return result;
      return { ok: false, code: "unavailable" };
    } catch {
      return { ok: false, code: "unavailable" };
    } finally {
      clearTimeout(timer);
      setPending(false);
    }
  }, []);
  return { pending, run };
}

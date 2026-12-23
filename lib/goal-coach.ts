import type { GoalCoachAction, GoalCoachInput, GoalCoachResult } from "@/server/goal-coach";
import { trpc } from "@/lib/trpc";

export type { GoalCoachAction, GoalCoachInput, GoalCoachResult };

/** المساعد متاح؟ لو السيرفر مالوش مفاتيح أو النت واقف، الواجهة بتخفي زراره وتكمّل يدوي. */
export function useGoalCoachAvailability() {
  const query = trpc.goalCoach.status.useQuery(undefined, { staleTime: 5 * 60_000, retry: false, refetchOnWindowFocus: false });
  return { available: Boolean(query.data?.configured), loading: query.isLoading };
}

/** تشغيل المساعد: أي فشل بيرجع ok:false من غير ما يرمي استثناء على الشاشة. */
export function useRunGoalCoach() {
  const mutation = trpc.goalCoach.run.useMutation();
  return {
    pending: mutation.isPending,
    async run(input: Omit<GoalCoachInput, "identity">): Promise<GoalCoachResult> {
      try {
        return (await mutation.mutateAsync(input)) as GoalCoachResult;
      } catch {
        return { ok: false, code: "unavailable" };
      }
    },
  };
}

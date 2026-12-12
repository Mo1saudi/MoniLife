/**
 * Savings goals: how far along each goal is, when it will land at the current pace, and what it
 * needs per month to hit its date. Pure functions, no storage, no network.
 */
export type SavingsContribution = { id: string; amount: number; at: string };
export type SavingsGoal = {
  id: string;
  name: string;
  target: number;
  targetDate?: string;
  createdAt: string;
  contributions: SavingsContribution[];
};

export type GoalProgress = {
  saved: number;
  remaining: number;
  percent: number;
  done: boolean;
  monthlyPace: number;
  projectedDate: string | null;
  requiredMonthly: number | null;
};

function monthsBetween(from: Date, to: Date): number {
  const months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  return Math.max(1, months + (to.getDate() >= from.getDate() ? 0 : 1));
}

export function goalProgress(goal: SavingsGoal, now: Date = new Date()): GoalProgress {
  const saved = Math.round(goal.contributions.reduce((sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0), 0) * 100) / 100;
  const target = Number.isFinite(goal.target) ? goal.target : 0;
  const remaining = Math.max(0, Math.round((target - saved) * 100) / 100);
  const percent = target > 0 ? Math.min(100, Math.round((saved / target) * 1000) / 10) : 0;
  const started = new Date(goal.createdAt);
  const monthsActive = Number.isNaN(started.getTime()) ? 1 : monthsBetween(started, now);
  const monthlyPace = Math.round((saved / monthsActive) * 100) / 100;
  let projectedDate: string | null = null;
  if (remaining === 0) projectedDate = now.toISOString().slice(0, 10);
  else if (monthlyPace > 0) {
    const monthsNeeded = Math.ceil(remaining / monthlyPace);
    const projection = new Date(now.getFullYear(), now.getMonth() + monthsNeeded, 1);
    projectedDate = projection.toISOString().slice(0, 10);
  }
  let requiredMonthly: number | null = null;
  if (goal.targetDate && remaining > 0) {
    const deadline = new Date(goal.targetDate);
    if (!Number.isNaN(deadline.getTime()) && deadline > now) {
      requiredMonthly = Math.round((remaining / monthsBetween(now, deadline)) * 100) / 100;
    }
  }
  return { saved, remaining, percent, done: remaining === 0 && target > 0, monthlyPace, projectedDate, requiredMonthly };
}

export function addContribution(goal: SavingsGoal, amount: number, now: Date = new Date()): SavingsGoal {
  if (!Number.isFinite(amount) || amount <= 0) return goal;
  const contribution: SavingsContribution = { id: `c-${now.getTime()}`, amount: Math.round(amount * 100) / 100, at: now.toISOString() };
  return { ...goal, contributions: [contribution, ...goal.contributions] };
}

export function savedThisMonth(goals: SavingsGoal[], now: Date = new Date()): number {
  const key = `${now.getFullYear()}-${now.getMonth()}`;
  return Math.round(goals.reduce((sum, goal) => sum + goal.contributions.filter((item) => {
    const at = new Date(item.at);
    return !Number.isNaN(at.getTime()) && `${at.getFullYear()}-${at.getMonth()}` === key;
  }).reduce((inner, item) => inner + item.amount, 0), 0) * 100) / 100;
}

/** Goals with a date that has slipped past without a contribution this month. */
export function goalsNeedingNudge(goals: SavingsGoal[], now: Date = new Date()): SavingsGoal[] {
  return goals.filter((goal) => {
    const progress = goalProgress(goal, now);
    if (progress.done) return false;
    const latest = goal.contributions[0];
    if (!latest) return true;
    const at = new Date(latest.at);
    if (Number.isNaN(at.getTime())) return true;
    return at.getMonth() !== now.getMonth() || at.getFullYear() !== now.getFullYear();
  });
}

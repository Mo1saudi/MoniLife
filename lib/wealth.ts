/**
 * Net worth for OMNI LIFE: what the user has minus what they owe.
 *
 * Everything here is computed from data the user entered or recorded; when nothing is entered the
 * result is "no data" instead of a misleading zero.
 */
export type WealthAccountKind = "cash" | "bank" | "wallet" | "asset";
export type WealthAccount = { id: string; name: string; kind: WealthAccountKind; balance: number; updatedAt?: string };
export type WealthDebt = { id: string; name: string; amount: number; kind?: "installment" | "other" };

export type WealthBreakdown = {
  cash: number;
  assets: number;
  debts: number;
  net: number;
  hasData: boolean;
};

export type InstallmentLike = { amount: number; kind?: string; installmentMonths?: number; endsAt?: string; recordedAt?: string };

function safe(value: number | undefined | null): number {
  return Number.isFinite(value as number) ? (value as number) : 0;
}

export function computeWealth(accounts: WealthAccount[], debts: WealthDebt[]): WealthBreakdown {
  const cash = accounts.filter((account) => account.kind !== "asset").reduce((sum, account) => sum + safe(account.balance), 0);
  const assets = accounts.filter((account) => account.kind === "asset").reduce((sum, account) => sum + safe(account.balance), 0);
  const owed = debts.reduce((sum, debt) => sum + safe(debt.amount), 0);
  const rounded = (value: number) => Math.round(value * 100) / 100;
  return {
    cash: rounded(cash),
    assets: rounded(assets),
    debts: rounded(owed),
    net: rounded(cash + assets - owed),
    hasData: accounts.length > 0 || debts.length > 0,
  };
}

/** Months left on an installment, counting the current month as still owed. */
export function remainingMonths(endsAt: string | undefined, now: Date = new Date()): number {
  if (!endsAt) return 0;
  const end = new Date(endsAt);
  if (Number.isNaN(end.getTime())) return 0;
  const months = (end.getFullYear() - now.getFullYear()) * 12 + (end.getMonth() - now.getMonth());
  return Math.max(0, months);
}

/** Turns recurring commitments into the debt side of the number, month by month. */
export function debtsFromCommitments(entries: InstallmentLike[], now: Date = new Date()): WealthDebt[] {
  return entries
    .filter((entry) => entry.kind === "installment")
    .map((entry, index) => {
      const months = remainingMonths(entry.endsAt, now) || Math.max(0, safe(entry.installmentMonths));
      const amount = Math.round(safe(entry.amount) * months * 100) / 100;
      return { id: `commitment-${index}`, name: "قسط متبقي", amount, kind: "installment" as const };
    })
    .filter((debt) => debt.amount > 0);
}

export type WealthSnapshot = { month: string; net: number };

export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function upsertSnapshot(history: WealthSnapshot[], net: number, now: Date = new Date()): WealthSnapshot[] {
  const key = monthKey(now);
  const next = history.filter((item) => item.month !== key);
  next.push({ month: key, net });
  return next.sort((a, b) => a.month.localeCompare(b.month)).slice(-24);
}

export function previousSnapshot(history: WealthSnapshot[], now: Date = new Date()): WealthSnapshot | null {
  const key = monthKey(now);
  const older = history.filter((item) => item.month < key).sort((a, b) => b.month.localeCompare(a.month));
  return older[0] ?? null;
}

export function changeSinceLastMonth(history: WealthSnapshot[], net: number, now: Date = new Date()): number | null {
  const previous = previousSnapshot(history, now);
  if (!previous) return null;
  return Math.round((net - previous.net) * 100) / 100;
}

export type WealthMovement = { id: string; label: string; amount: number; at: string; kind: "income" | "expense" | "balance" | "installment" };

/** The recent movements that explain the number, newest first. */
export function wealthMovements(accounts: WealthAccount[], entries: { id: string; title: string; amount: number; recordedAt?: string; transactionDirection?: "expense" | "income"; kind?: string }[], limit = 8): WealthMovement[] {
  const fromEntries: WealthMovement[] = entries
    .filter((entry) => Boolean(entry.recordedAt))
    .map((entry) => ({
      id: `entry-${entry.id}`,
      label: entry.title,
      amount: entry.transactionDirection === "income" ? entry.amount : -entry.amount,
      at: entry.recordedAt as string,
      kind: entry.transactionDirection === "income" ? ("income" as const) : ("expense" as const),
    }));
  const fromAccounts: WealthMovement[] = accounts
    .filter((account) => Boolean(account.updatedAt))
    .map((account) => ({ id: `account-${account.id}`, label: account.name, amount: account.balance, at: account.updatedAt as string, kind: "balance" as const }));
  return [...fromEntries, ...fromAccounts].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

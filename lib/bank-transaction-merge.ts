import { isSameTransaction } from "./bank-transaction-normalizer";

export { isSameTransaction };

/**
 * One movement can arrive twice: as an SMS and as the bank app's notification. Both paths produce the
 * same canonical fingerprint, so a pair counts as one entry when the keys match and the times are close.
 * The fingerprint alone is not enough: two coffees at the same shop for the same price are two entries.
 */
export type Mergeable = { fingerprint: string; occurredAt: string | number };

export function dedupeTransactions<T extends Mergeable>(items: T[], windowMinutes = 20): T[] {
  const kept: T[] = [];
  for (const item of items) {
    if (kept.some((entry) => isSameTransaction(entry, item, windowMinutes))) continue;
    kept.push(item);
  }
  return kept;
}

/** True when this movement is already in the user's ledger (an earlier scan or the notification inbox). */
export function isAlreadyRecorded(
  transaction: Mergeable,
  existing: Array<{ fingerprint?: string; occurredAt?: string | number }>,
  windowMinutes = 20,
): boolean {
  return existing.some((entry) => Boolean(entry.fingerprint) && isSameTransaction(
    { fingerprint: transaction.fingerprint, occurredAt: transaction.occurredAt },
    { fingerprint: entry.fingerprint as string, occurredAt: entry.occurredAt ?? transaction.occurredAt },
    windowMinutes,
  ));
}

/**
 * Spending for a period, with refunds netting off the purchase they reverse instead of reading as income.
 * A plain income entry (salary, a transfer in) never reduces spending.
 */
export function sumSpending(entries: Array<{ amount: number; transactionDirection?: "expense" | "income"; flow?: string }>): number {
  const total = entries.reduce((sum, entry) => {
    if (entry.transactionDirection !== "income") return sum + entry.amount;
    return entry.flow === "refund" ? sum - entry.amount : sum;
  }, 0);
  return Math.round(total * 100) / 100;
}

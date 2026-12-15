import type { WealthAccount } from "./wealth";

/**
 * The cards, accounts and wallets the bank messages talk about, each with the last balance it
 * reported. The finance tab shows them so the user reads a real number instead of adding the
 * account by hand, and the wealth tab counts them in net worth.
 */
export type BankAccount = { last4: string; balance?: number; bank?: string; kind?: "card" | "account" | "wallet" | null; at: number };

type Entry = { accountLast4?: string; balance?: number; bank?: string; accountKind?: string; recordedAt?: string };

/** One row per account, holding the newest balance that account reported. */
export function collectBankAccounts(entries: Entry[], limit = 6): BankAccount[] {
  const byAccount = new Map<string, BankAccount>();
  for (const entry of entries) {
    const last4 = entry.accountLast4;
    if (!last4) continue;
    const at = Date.parse(entry.recordedAt ?? "") || 0;
    const current = byAccount.get(last4);
    if (!current) {
      byAccount.set(last4, { last4, balance: entry.balance, bank: entry.bank, kind: (entry.accountKind as BankAccount["kind"]) ?? null, at });
      continue;
    }
    if (entry.balance !== undefined && at >= current.at) {
      byAccount.set(last4, { last4, balance: entry.balance, bank: entry.bank ?? current.bank, kind: (entry.accountKind as BankAccount["kind"]) ?? current.kind, at });
    }
  }
  return [...byAccount.values()].sort((left, right) => right.at - left.at).slice(0, limit);
}

/** The same accounts as wealth entries, so net worth counts what the bank actually reported. */
export function bankAccountsAsWealth(accounts: BankAccount[]): WealthAccount[] {
  return accounts
    .filter((account) => account.balance !== undefined && Number.isFinite(account.balance))
    .map((account) => ({
      id: `bank-${account.last4}`,
      name: `•• ${account.last4}`,
      kind: account.kind === "wallet" ? ("wallet" as const) : ("bank" as const),
      balance: account.balance as number,
      updatedAt: new Date(account.at).toISOString(),
    }));
}

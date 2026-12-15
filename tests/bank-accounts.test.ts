import { describe, expect, it } from "vitest";

import { bankAccountsAsWealth, collectBankAccounts } from "../lib/bank-accounts";

describe("accounts read from bank messages", () => {
  it("keeps the newest balance each account reported", () => {
    const accounts = collectBankAccounts([
      { accountLast4: "4421", balance: 12430.55, bank: "cib", accountKind: "card", recordedAt: "2026-12-15T10:00:00Z" },
      { accountLast4: "4421", balance: 11190.55, bank: "cib", accountKind: "card", recordedAt: "2026-12-15T12:00:00Z" },
      { accountLast4: "5678", balance: 230.25, bank: "vodafone-cash", accountKind: "wallet", recordedAt: "2026-12-14T09:00:00Z" },
    ]);
    expect(accounts).toHaveLength(2);
    expect(accounts[0]).toMatchObject({ last4: "4421", balance: 11190.55 });
    expect(accounts[1]).toMatchObject({ last4: "5678", balance: 230.25, kind: "wallet" });
  });

  it("ignores entries without a card or account and never invents a balance", () => {
    const accounts = collectBankAccounts([
      { balance: 900 },
      { accountLast4: "3390", recordedAt: "2026-12-15T10:00:00Z" },
    ]);
    expect(accounts).toHaveLength(1);
    expect(accounts[0].balance).toBeUndefined();
    expect(bankAccountsAsWealth(accounts)).toEqual([]);
  });

  it("turns the accounts into wealth entries so net worth counts them", () => {
    const wealth = bankAccountsAsWealth([
      { last4: "4421", balance: 11190.55, kind: "card", at: Date.parse("2026-12-15T12:00:00Z") },
      { last4: "5678", balance: 230.25, kind: "wallet", at: Date.parse("2026-12-14T09:00:00Z") },
    ]);
    expect(wealth).toEqual([
      { id: "bank-4421", name: "•• 4421", kind: "bank", balance: 11190.55, updatedAt: "2026-12-15T12:00:00.000Z" },
      { id: "bank-5678", name: "•• 5678", kind: "wallet", balance: 230.25, updatedAt: "2026-12-14T09:00:00.000Z" },
    ]);
  });
});

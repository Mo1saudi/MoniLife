/**
 * Cash withdrawn from an ATM is money that moved, not money that was spent.
 *
 * Bank messages describe it as a debit ("سحب نقدي" / "ATM withdrawal"), so without
 * this filter it inflates every spending total. Cash withdrawals are kept as their
 * own line and left out of expense totals and category breakdowns.
 */
const CASH_TITLE = /(?:سحب\s*نقدي|سحب\s*كاش|سحب\s*من\s*ماكينة|سحب\s*من\s*الماكينة|ماكينة\s*صرف|صراف\s*آلي|atm\s*withdrawal|cash\s*withdrawal|atm\s*cash|withdrawal\s*at\s*atm)/i;

export const CASH_WITHDRAWAL_CATEGORY_AR = "سحب نقدي";
export const CASH_WITHDRAWAL_CATEGORY_EN = "Cash withdrawal";

type CashLikeEntry = { category?: string | null; title?: string | null; kind?: string | null; transactionDirection?: string | null };

export function isCashWithdrawal(entry: CashLikeEntry): boolean {
  if (entry.transactionDirection === "income") return false;
  const category = (entry.category ?? "").trim();
  if (category === "cash" || /سحب\s*نقدي|cash withdrawal/i.test(category)) return true;
  const title = (entry.title ?? "").trim();
  if (!title) return false;
  return CASH_TITLE.test(title);
}

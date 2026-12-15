import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * What the user teaches the reader: a cleaner name for a merchant, a better category, and the entries
 * they deleted on purpose. All of it stays on the device and is applied to the next scan, so a name
 * corrected once does not come back wrong.
 */
const CORRECTIONS_KEY = "omni-life:bank-merchant-corrections:v1";
const IGNORED_KEY = "omni-life:bank-ignored-fingerprints:v1";
const MAX_CORRECTIONS = 200;
const MAX_IGNORED = 300;

export type MerchantCorrection = { merchantKey: string; title: string; category?: string; at: string };

/** The same reduction the canonical key uses, so a correction follows the merchant and not the exact wording. */
export function merchantKey(raw: string): string {
  return (raw ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 24);
}

export async function loadCorrections(): Promise<MerchantCorrection[]> {
  try {
    const parsed = JSON.parse((await AsyncStorage.getItem(CORRECTIONS_KEY)) ?? "[]");
    return Array.isArray(parsed) ? (parsed as MerchantCorrection[]).filter((item) => item && typeof item.merchantKey === "string") : [];
  } catch {
    return [];
  }
}

/** Remembers a name/category the user chose for a merchant; the newest choice for a merchant wins. */
export async function saveCorrection(input: { rawMerchant: string; title?: string; category?: string }): Promise<MerchantCorrection[]> {
  const key = merchantKey(input.rawMerchant);
  if (!key) return loadCorrections();
  const existing = await loadCorrections();
  const previous = existing.find((item) => item.merchantKey === key);
  const next: MerchantCorrection = {
    merchantKey: key,
    title: (input.title ?? previous?.title ?? input.rawMerchant).slice(0, 60),
    category: input.category ?? previous?.category,
    at: new Date().toISOString(),
  };
  const merged = [next, ...existing.filter((item) => item.merchantKey !== key)].slice(0, MAX_CORRECTIONS);
  try {
    await AsyncStorage.setItem(CORRECTIONS_KEY, JSON.stringify(merged));
  } catch {
    /* A failed write only costs one learned name; the next edit retries. */
  }
  return merged;
}

export function applyCorrection<T extends { merchant: string; category: string }>(entry: T, corrections: MerchantCorrection[]): T {
  const found = corrections.find((item) => item.merchantKey === merchantKey(entry.merchant));
  if (!found) return entry;
  return { ...entry, merchant: found.title || entry.merchant, category: found.category || entry.category };
}

export async function loadIgnored(): Promise<string[]> {
  try {
    const parsed = JSON.parse((await AsyncStorage.getItem(IGNORED_KEY)) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
  } catch {
    return [];
  }
}

/** A deleted automatic entry is a decision, not a gap: the next scan must not bring it back. */
export async function addIgnored(fingerprint: string): Promise<string[]> {
  if (!fingerprint) return loadIgnored();
  const existing = await loadIgnored();
  if (existing.includes(fingerprint)) return existing;
  const next = [fingerprint, ...existing].slice(0, MAX_IGNORED);
  try {
    await AsyncStorage.setItem(IGNORED_KEY, JSON.stringify(next));
  } catch {
    /* Ignoring is best effort; the entry can still be deleted again. */
  }
  return next;
}

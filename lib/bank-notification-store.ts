import AsyncStorage from "@react-native-async-storage/async-storage";

import type { PendingBankNotification } from "./bank-notifications";

/**
 * Captured bank notifications waiting for a decision. Everything stays on the device: the list is
 * capped, and an item leaves the list as soon as the user accepts or ignores it.
 */
const STORE_KEY = "omni-life:bank-notification-inbox:v1";
const MAX_ITEMS = 60;

export type InboxItem = PendingBankNotification & {
  status: "pending" | "added" | "ignored";
  capturedAt: string;
  note?: string;
};

export async function loadInbox(): Promise<InboxItem[]> {
  try {
    const raw = await AsyncStorage.getItem(STORE_KEY);
    const parsed = raw ? (JSON.parse(raw) as InboxItem[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveInbox(items: InboxItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORE_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
  } catch {
    /* A failed write only costs a preview row; the next capture retries. */
  }
}

/** Adds newly captured drafts, skipping anything already recorded by fingerprint. */
export function mergeDrafts(existing: InboxItem[], drafts: PendingBankNotification[]): InboxItem[] {
  const seen = new Set(existing.map((item) => item.fingerprint));
  const capturedAt = new Date().toISOString();
  const added = drafts
    .filter((draft) => !seen.has(draft.fingerprint))
    .map((draft) => ({ ...draft, status: "pending" as const, capturedAt }));
  return [...added, ...existing].slice(0, MAX_ITEMS);
}

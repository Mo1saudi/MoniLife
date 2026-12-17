import { Platform } from "react-native";

import OmniFocusDndModule from "@/modules/expo-focus-dnd/src/OmniFocusDndModule";
import { parseBankNotification, type BankNotificationDraft, type BankNotificationInput } from "./bank-notification-parser";

export { KNOWN_BANK_PACKAGES as KNOWN_EGYPT_BANK_PACKAGES } from "./bank-sms-templates";
import { isBankApp } from "./bank-sms-templates";

export type InstalledApp = { package: string; label: string };

export type PendingBankNotification = BankNotificationDraft & { id: string };

function bridge() {
  if (Platform.OS !== "android") return null;
  return OmniFocusDndModule ?? null;
}

export async function hasBankNotificationAccess(): Promise<boolean> {
  try {
    return (await bridge()?.hasBankNotificationAccessAsync()) === true;
  } catch {
    return false;
  }
}

export async function openBankNotificationSettings(): Promise<boolean> {
  try {
    return (await bridge()?.openBankNotificationSettingsAsync()) === true;
  } catch {
    return false;
  }
}

export async function setBankNotificationCaptureEnabled(enabled: boolean): Promise<boolean> {
  try {
    return (await bridge()?.setBankNotificationCaptureEnabledAsync(enabled)) === true;
  } catch {
    return false;
  }
}

export async function readAllowlist(): Promise<string[]> {
  try {
    const raw = await bridge()?.getBankNotificationAllowlistAsync();
    const parsed = JSON.parse(raw ?? "[]");
    if (!Array.isArray(parsed)) return [];
    // A list saved by an older build could hold any app; only banks, wallets and payment services
    // survive, so a non-bank app can never keep feeding notifications into the money screen.
    return parsed
      .filter((value): value is string => typeof value === "string")
      .filter((value) => isBankApp({ package: value }));
  } catch {
    return [];
  }
}

export async function writeAllowlist(packages: string[]): Promise<boolean> {
  try {
    return (await bridge()?.setBankNotificationAllowlistAsync(JSON.stringify(packages))) === true;
  } catch {
    return false;
  }
}

/** Installed launchable apps, so the user picks from what is really on the phone. */
export async function listInstalledApps(): Promise<InstalledApp[]> {
  try {
    const raw = await bridge()?.listInstalledAppsAsync();
    const parsed = JSON.parse(raw ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is InstalledApp => Boolean(item) && typeof item.package === "string")
      .map((item) => ({ package: item.package, label: String(item.label ?? item.package) }))
      .sort((a, b) => a.label.localeCompare(b.label, "ar"));
  } catch {
    return [];
  }
}

/** Suggestions the settings screen pre-selects: known Egyptian banks plus anything obviously bank-like. */
export function preselectPackages(apps: InstalledApp[]): string[] {
  return apps
    .filter((app) => isBankApp({ package: app.package, label: app.label }))
    .map((app) => app.package);
}

/** Drains what the listener captured and turns it into drafts; unclear ones stay flagged for confirmation. */
export async function consumeBankNotifications(): Promise<PendingBankNotification[]> {
  try {
    const raw = await bridge()?.drainBankNotificationsAsync();
    const parsed = JSON.parse(raw ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => parseBankNotification(item as BankNotificationInput))
      .filter((draft): draft is BankNotificationDraft => Boolean(draft))
      .map((draft) => ({ ...draft, id: `notif-${draft.fingerprint}` }));
  } catch {
    return [];
  }
}

/** True when an entry for the same amount and moment already exists (for example the matching SMS). */
export function isDuplicateOfExisting(draft: PendingBankNotification, existing: { amount: number; recordedAt?: string; transactionDirection?: "expense" | "income" }[]): boolean {
  if (draft.amount === null) return false;
  const at = new Date(draft.occurredAt).getTime();
  return existing.some((entry) => {
    if (Math.abs(entry.amount - (draft.amount ?? 0)) > 0.009) return false;
    if (draft.direction && entry.transactionDirection && entry.transactionDirection !== draft.direction) return false;
    if (!entry.recordedAt) return false;
    return Math.abs(new Date(entry.recordedAt).getTime() - at) <= 3 * 60 * 1000;
  });
}

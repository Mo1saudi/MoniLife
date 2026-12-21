import superjson from "superjson";
import { getApiBaseUrl } from "@/constants/oauth";
import { getSessionToken } from "@/lib/_core/auth";
import { loadManualProfile } from "@/lib/manual-session";
import { parseOmniLifeDataSnapshot, type OmniLifeDataSnapshot } from "@/lib/life-data-storage";

export type CloudSyncIssue = "session" | "timeout" | "network" | "service" | "response";
export class CloudSyncError extends Error {
  constructor(readonly issue: CloudSyncIssue) { super(`Cloud sync: ${issue}`); }
}

async function call<T>(scope: string, method: string, input?: unknown, signal?: AbortSignal): Promise<T> {
  const profile = await loadManualProfile();
  const manualToken = profile?.manualSessionToken ?? profile?.manualAdminToken;
  if (profile && profile.email.trim().toLowerCase() !== scope) throw new CloudSyncError("session");
  if (profile && !manualToken) throw new CloudSyncError("session");
  const token = manualToken ? null : await getSessionToken();
    if (process.env.EXPO_PUBLIC_AUTH_TRACE === "1") console.log("[AuthCaller]", "lib_user-data-sync");
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) abort();
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; abort(); }, 8_000);
  try {
    const response = await fetch(`${getApiBaseUrl()}/api/trpc/userData.${method}`, {
      method: input === undefined ? "GET" : "POST",
      headers: { ...(manualToken ? { "X-Omni-Manual-Token": manualToken } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(input === undefined ? {} : { "Content-Type": "application/json" }) },
      body: input === undefined ? undefined : superjson.stringify(input),
      credentials: "include",
      signal: controller.signal,
    }).catch((error: unknown) => {
      if (signal?.aborted) throw error;
      throw new CloudSyncError(timedOut ? "timeout" : "network");
    });
    if (response.status === 401 || response.status === 403) throw new CloudSyncError("session");
    if (!response.ok) throw new CloudSyncError("service");
    const body = (await response.json().catch(() => { throw new CloudSyncError(timedOut ? "timeout" : "response"); })) as { result?: { data?: Parameters<typeof superjson.deserialize<T>>[0] } };
    const data = body.result?.data;
    if (!data || typeof data !== "object" || !("json" in data)) throw new CloudSyncError("response");
    return superjson.deserialize<T>(data);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

export async function fetchServerSnapshot(scope: string, signal?: AbortSignal) {
  const row = await call<{ email: string; payload: string; revision: number } | null>(scope, "get", undefined, signal);
  if (row === null) return null;
  if (row.email.trim().toLowerCase() !== scope || !Number.isInteger(row.revision) || row.revision < 1) throw new Error("Cloud snapshot ownership could not be verified");
  const snapshot = parseOmniLifeDataSnapshot(row.payload);
  if (!snapshot) throw new Error("Cloud snapshot is unreadable");
  return { revision: row.revision, snapshot };
}

type WriteResult = { status: "stored"; revision: number; payload: string; recent?: true } | { status: "conflict" | "invalid" | "missing" };
export type CloudBackup = { id: number; revision: number; createdAt: Date; byteSize?: number };
export const uploadCloudSnapshot = (scope: string, snapshot: OmniLifeDataSnapshot, expectedRevision: number, checkpoint = false) => {
  // أثر واضح للاختبار: كل رفع بيتسجل مرة واحدة، ومعاه رقم النسخة اللي بيتوقعها.
  if (process.env.EXPO_PUBLIC_AUTH_TRACE === "1") console.log("[SyncTrace]", "upload", `expectedRevision=${expectedRevision}`, `checkpoint=${checkpoint ? 1 : 0}`);
  return call<WriteResult>(scope, "put", { payload: JSON.stringify(snapshot), expectedRevision, account: scope, checkpoint });
};
export async function listCloudBackups(scope: string, signal?: AbortSignal) {
  const rows = await call<unknown>(scope, "backups", undefined, signal);
  if (!Array.isArray(rows) || rows.some((row) => !row || !Number.isSafeInteger(row.id) || row.id < 1 || !Number.isSafeInteger(row.revision) || row.revision < 1 || !(row.createdAt instanceof Date) || !Number.isFinite(row.createdAt.getTime()))) throw new CloudSyncError("response");
  return rows as CloudBackup[];
}
export const restoreCloudBackup = (scope: string, id: number, expectedRevision: number) => call<WriteResult>(scope, "restore", { id, expectedRevision, account: scope });

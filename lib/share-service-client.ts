import { shareTokenFor } from "@/lib/share-token";

/**
 * عميل خدمة المشاركة المستقلة.
 *
 * الشاشة بتكلم سيرفر المشاركة لوحده (omni-life-server)، بهوية المستخدم في التطبيق
 * وتوكن مشتق منها — من غير أي اعتماد على جلسة الـAPI الأساسية ولا على قاعدة بياناتها.
 */

export const SHARE_SERVICE_URL =
  (process.env.EXPO_PUBLIC_SHARE_SERVICE_URL ?? "").trim() || "https://omni-life-server.vercel.app";

const SHARE_SERVICE_KEY = (process.env.EXPO_PUBLIC_SHARE_TOKEN_KEY ?? "").trim();

export type ShareInvite = {
  id: string;
  code: string;
  kind: "expense" | "task";
  ownerEmail: string;
  targetKind: "email" | "phone";
  targetValue: string;
  status: "pending" | "accepted" | "declined" | "revoked";
  payload: unknown;
  participants: Array<{ email: string; shareAmount: number | null; settled: boolean }>;
};

export type ShareList = {
  id: string;
  code: string;
  name: string;
  ownerEmail: string;
  members: string[];
  items: Array<{ id: string; text: string; amount: number | null; done: boolean; authorEmail: string; createdAt: string }>;
  createdAt: string;
};

export function shareServiceReady(): boolean {
  return SHARE_SERVICE_KEY.length > 0;
}

function headersFor(userId: string): Record<string, string> {
  return {
    "content-type": "application/json",
    "x-omni-user-id": userId,
    "x-omni-share-token": shareTokenFor(userId, SHARE_SERVICE_KEY),
  };
}

async function readResult<T>(response: Response): Promise<T> {
  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  const batch = Array.isArray(parsed) ? parsed[0] : parsed;
  const result = (batch as { result?: { data?: { json?: T } } } | null)?.result?.data?.json;
  if (!response.ok || result === undefined) {
    const message = (batch as { error?: { json?: { message?: string } } } | null)?.error?.json?.message;
    throw new Error(message || `share service error ${response.status}`);
  }
  return result;
}

async function mutate<T>(procedure: string, userId: string, input: unknown): Promise<T> {
  const response = await fetch(`${SHARE_SERVICE_URL}/api/trpc/sharingService.${procedure}?batch=1`, {
    method: "POST",
    headers: headersFor(userId),
    body: JSON.stringify({ "0": { json: input } }),
  });
  return readResult<T>(response);
}

async function query<T>(procedure: string, userId: string): Promise<T> {
  const input = encodeURIComponent(JSON.stringify({ "0": { json: {} } }));
  const response = await fetch(`${SHARE_SERVICE_URL}/api/trpc/sharingService.${procedure}?batch=1&input=${input}`, {
    headers: headersFor(userId),
  });
  return readResult<T>(response);
}

export const shareService = {
  create: (userId: string, input: { kind: "expense" | "task"; target: string; payload: Record<string, unknown> }) =>
    mutate<ShareInvite>("create", userId, input),
  list: (userId: string) => query<ShareInvite[]>("list", userId),
  respond: (userId: string, input: { code: string; accept: boolean }) =>
    mutate<ShareInvite>("respond", userId, input),
  settle: (userId: string, input: { shareId: string; email: string; settled: boolean }) =>
    mutate<{ ok: boolean }>("settle", userId, input),
  revoke: (userId: string, input: { shareId: string }) => mutate<{ ok: boolean }>("revoke", userId, input),
  createList: (userId: string, input: { name: string }) => mutate<ShareList>("createList", userId, input),
  listLists: (userId: string) => query<ShareList[]>("listLists", userId),
  joinList: (userId: string, input: { code: string }) => mutate<ShareList>("joinList", userId, input),
  addListItem: (userId: string, input: { listId: string; text: string; amount?: number | null }) => mutate<ShareList>("addListItem", userId, input),
  toggleListItem: (userId: string, input: { listId: string; itemId: string }) => mutate<ShareList>("toggleListItem", userId, input),
};

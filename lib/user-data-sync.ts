import AsyncStorage from "@react-native-async-storage/async-storage";

import { getApiBaseUrl } from "@/constants/oauth";
import { loadManualProfile } from "@/lib/manual-session";
import type { OmniLifeDataSnapshot } from "@/lib/life-data-storage";

/**
 * Cross-device sync for the whole local snapshot.
 *
 * Rules (newest wins):
 * - The server has no snapshot for this account: upload the local one.
 * - The server snapshot is newer than the last snapshot this device synced: adopt it.
 * - Otherwise push the local snapshot; the server still refuses anything older than
 *   what it already holds and answers `server_newer`, which we then adopt.
 */

type ServerSnapshot = {
  payload: string;
  revision: number;
  clientUpdatedAt: string | null;
  updatedAt: string;
};

const lastSyncedKey = (scope: string) => `omni.life.sync.updated-at.${scope}`;
const deviceIdKey = "omni.life.sync.device-id";

function apiBase() {
  return getApiBaseUrl();
}

async function authHeaders(): Promise<Record<string, string>> {
  const profile = await loadManualProfile();
  const token = profile?.manualSessionToken ?? profile?.manualAdminToken;
  return token ? { "X-Omni-Manual-Token": token } : {};
}

async function deviceId() {
  const existing = await AsyncStorage.getItem(deviceIdKey);
  if (existing) return existing;
  const created = `device-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await AsyncStorage.setItem(deviceIdKey, created);
  return created;
}

export async function fetchServerSnapshot(): Promise<ServerSnapshot | null> {
  const headers = await authHeaders();
  if (!Object.keys(headers).length) return null;
  const response = await fetch(`${apiBase()}/api/trpc/userData.get`, { headers });
  if (!response.ok) return null;
  const body = (await response.json()) as { result?: { data?: { json?: ServerSnapshot | null } } };
  return body.result?.data?.json ?? null;
}

export async function pushSnapshotToServer(snapshot: OmniLifeDataSnapshot) {
  const headers = await authHeaders();
  if (!Object.keys(headers).length) return null;
  const response = await fetch(`${apiBase()}/api/trpc/userData.put`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({
      json: {
        payload: JSON.stringify(snapshot),
        clientUpdatedAt: new Date().toISOString(),
        deviceId: await deviceId(),
      },
    }),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as {
    result?: { data?: { json?: { status: "stored" | "server_newer"; snapshot: ServerSnapshot } } };
  };
  return body.result?.data?.json ?? null;
}

export async function syncWithServer(scope: string, local: OmniLifeDataSnapshot | null) {
  const server = await fetchServerSnapshot();
  const lastSyncedAt = await AsyncStorage.getItem(lastSyncedKey(scope));

  if (!server) {
    if (local) {
      const pushed = await pushSnapshotToServer(local);
      if (pushed?.snapshot?.updatedAt) await AsyncStorage.setItem(lastSyncedKey(scope), pushed.snapshot.updatedAt);
    }
    return { adoptedFromServer: false as const };
  }

  const serverUpdatedAt = server.updatedAt;
  const localIsBehind = !lastSyncedAt || new Date(serverUpdatedAt).getTime() > new Date(lastSyncedAt).getTime();
  if (localIsBehind) {
    try {
      const parsed = JSON.parse(server.payload) as OmniLifeDataSnapshot;
      await AsyncStorage.setItem(lastSyncedKey(scope), serverUpdatedAt);
      return { adoptedFromServer: true as const, snapshot: parsed };
    } catch {
      return { adoptedFromServer: false as const };
    }
  }

  if (local) {
    const pushed = await pushSnapshotToServer(local);
    if (pushed?.snapshot?.updatedAt) await AsyncStorage.setItem(lastSyncedKey(scope), pushed.snapshot.updatedAt);
  }
  return { adoptedFromServer: false as const };
}

import AsyncStorage from "@react-native-async-storage/async-storage";

import { OMNI_APP_DATA_PREFIX } from "./omni-app-data-keys";

export type OmniLifeDataSnapshot = {
  tasks: unknown[];
  habits: unknown[];
  ideas: unknown[];
  subscriptions: unknown[];
  contacts?: unknown[];
  goals?: unknown[];
  wealthAccounts?: unknown[];
  wealthSnapshots?: unknown[];
  savingsGoals?: unknown[];
  habitCompletionCounts: Record<string, number>;
  dailyEnergy: string;
  dailyMood: string;
  /** إجابات أسئلة تعريف المساعد — بتتزامن مع الحساب عشان تفضل على أي جهاز. */
  assistantProfile?: Record<string, string>;
};

export function omniLifeDataStorageKey(scope: string) {
  return `${OMNI_APP_DATA_PREFIX}user-data:${encodeURIComponent(scope.trim().toLowerCase() || "local")}`;
}

const SYSTEM_DEFAULT_DETAILS = new Set(["مهمة مجدولة جديدة", "New scheduled task", "عادة جديدة", "New habit"]);

/** بيشيل التفاصيل الافتراضية اللي اتسجلت زمان بدل ما تفضل ظاهرة كأنها كلام المستخدم. */
function stripSystemDefaultDetail<T>(items: unknown[]): unknown[] {
  return items.map((item) => {
    if (!item || typeof item !== "object") return item;
    const detail = (item as { detail?: unknown }).detail;
    if (typeof detail === "string" && SYSTEM_DEFAULT_DETAILS.has(detail.trim())) return { ...(item as Record<string, unknown>), detail: "" };
    return item;
  });
}

export function parseOmniLifeDataSnapshot(raw: string | null): OmniLifeDataSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<OmniLifeDataSnapshot> | null;
    if (!parsed || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.habits)) return null;
    if (parsed.ideas !== undefined && !Array.isArray(parsed.ideas)) return null;
    if (parsed.subscriptions !== undefined && !Array.isArray(parsed.subscriptions)) return null;
    return {
      ...parsed,
      // نص سيستم قديم اتسجل كتفاصيل افتراضية للمهام والعادات — بنشيله وقت التحميل.
      tasks: stripSystemDefaultDetail(parsed.tasks),
      habits: stripSystemDefaultDetail(parsed.habits),
      ideas: parsed.ideas ?? [],
      subscriptions: parsed.subscriptions ?? [],
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      wealthAccounts: Array.isArray(parsed.wealthAccounts) ? parsed.wealthAccounts : [],
      wealthSnapshots: Array.isArray(parsed.wealthSnapshots) ? parsed.wealthSnapshots : [],
      savingsGoals: Array.isArray(parsed.savingsGoals) ? parsed.savingsGoals : [],
      habitCompletionCounts: parsed.habitCompletionCounts && typeof parsed.habitCompletionCounts === "object" ? parsed.habitCompletionCounts : {},
      dailyEnergy: typeof parsed.dailyEnergy === "string" ? parsed.dailyEnergy : "high",
      dailyMood: typeof parsed.dailyMood === "string" ? parsed.dailyMood : "good",
      assistantProfile:
        parsed.assistantProfile && typeof parsed.assistantProfile === "object" && !Array.isArray(parsed.assistantProfile)
          ? Object.fromEntries(Object.entries(parsed.assistantProfile).filter(([, value]) => typeof value === "string")) as Record<string, string>
          : undefined,
    };
  } catch {
    return null;
  }
}

export async function loadOmniLifeData(scope: string) {
  const raw = await AsyncStorage.getItem(omniLifeDataStorageKey(scope));
  if (raw === null) return null;
  const snapshot = parseOmniLifeDataSnapshot(raw);
  if (!snapshot) throw new Error("Local snapshot is unreadable");
  return snapshot;
}

export async function saveOmniLifeData(scope: string, snapshot: OmniLifeDataSnapshot) {
  await AsyncStorage.setItem(omniLifeDataStorageKey(scope), JSON.stringify(snapshot));
}

export const readCloudRevision = async (scope: string): Promise<number | null> => {
  const raw = await AsyncStorage.getItem(`${omniLifeDataStorageKey(scope)}:cloud-revision`);
  if (!raw || !/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
};
export const saveCloudRevision = (scope: string, revision: number) => AsyncStorage.setItem(`${omniLifeDataStorageKey(scope)}:cloud-revision`, String(revision));
export const preserveLocalBeforeRestore = (scope: string, snapshot: OmniLifeDataSnapshot) => AsyncStorage.setItem(`${omniLifeDataStorageKey(scope)}:before-restore:${Date.now()}`, JSON.stringify(snapshot));

/** Save the state and its outbox together so a restart cannot lose pending revisions. */
export type PendingLifeSnapshot = { id: string; snapshot: OmniLifeDataSnapshot };
const pendingWrites = new Map<string, Promise<unknown>>();
function serializedDisk<T>(scope: string, work: () => Promise<T>): Promise<T> {
  const key = omniLifeDataStorageKey(scope);
  const next = (pendingWrites.get(key) ?? Promise.resolve()).catch(() => undefined).then(work);
  pendingWrites.set(key, next);
  const release = () => { if (pendingWrites.get(key) === next) pendingWrites.delete(key); };
  void next.then(release, release);
  return next;
}
const outboxKey = (scope: string) => `${omniLifeDataStorageKey(scope)}:pending`;
async function loadOutbox(scope: string): Promise<PendingLifeSnapshot[]> {
  const raw = await AsyncStorage.getItem(outboxKey(scope));
  return raw === null ? [] : JSON.parse(raw) as PendingLifeSnapshot[];
}
export function enqueueLifeSnapshot(scope: string, snapshot: OmniLifeDataSnapshot, changed: boolean) {
  return serializedDisk(scope, async () => {
    const queue = await loadOutbox(scope);
    if (changed) {
      queue.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, snapshot });
      // Write the recovery copy first; never truncate unsynced edits to enforce the server limit.
      await AsyncStorage.setItem(outboxKey(scope), JSON.stringify(queue));
      await saveOmniLifeData(scope, snapshot);
    }
    return queue;
  });
}
export const readPendingLifeSnapshots = (scope: string) => serializedDisk(scope, () => loadOutbox(scope));
export function acknowledgeLifeSnapshot(scope: string, id: string, revision: number) {
  return serializedDisk(scope, async () => {
    await saveCloudRevision(scope, revision);
    const queue = await loadOutbox(scope);
    await AsyncStorage.setItem(outboxKey(scope), JSON.stringify(queue.filter((item) => item.id !== id)));
  });
}
export const clearPendingLifeSnapshots = (scope: string) => serializedDisk(scope, () => AsyncStorage.setItem(outboxKey(scope), "[]"));

/** Never replace a snapshot if anything was edited while a restore was in flight. */
export function replaceCleanLocalSnapshot(scope: string, previous: OmniLifeDataSnapshot, replacement: OmniLifeDataSnapshot) {
  return serializedDisk(scope, async () => {
    if ((await loadOutbox(scope)).length || JSON.stringify(await loadOmniLifeData(scope)) !== JSON.stringify(previous)) return false;
    await saveOmniLifeData(scope, replacement);
    return true;
  });
}

const undoKey = (scope: string) => `${omniLifeDataStorageKey(scope)}:undo-restore`;
export async function rememberRestoreUndo(scope: string, previous: OmniLifeDataSnapshot, restored: OmniLifeDataSnapshot) {
  await AsyncStorage.setItem(undoKey(scope), JSON.stringify({ previous, restored }));
}
export async function readRestoreUndo(scope: string) {
  const raw = await AsyncStorage.getItem(undoKey(scope));
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    const previous = parseOmniLifeDataSnapshot(JSON.stringify(data.previous));
    const restored = parseOmniLifeDataSnapshot(JSON.stringify(data.restored));
    return previous && restored ? { previous, restored } : null;
  } catch { return null; }
}

/**
 * الحمولة اللي بتترفع للسحابة: حقول المستخدم بس.
 * بيانات الصحة (الأدوية والمواعيد والخطوات والنوم والمياه) بتفضل على الجهاز،
 * ومش بتخرج في أي نسخة سحابية إلا لو المستخدم طلبها بنفسه.
 */
export const DEVICE_ONLY_FIELDS = ["medications", "appointments", "healthMetrics", "steps", "sleepMinutes", "waterLiters", "pulse", "weight"] as const;

export type CloudSnapshotInput = Partial<OmniLifeDataSnapshot> & Record<string, unknown>;

export function buildCloudSnapshotPayload(base: CloudSnapshotInput, next: Partial<OmniLifeDataSnapshot>): OmniLifeDataSnapshot {
  const merged: CloudSnapshotInput = { ...base, ...next };
  const payload: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(merged)) {
    if ((DEVICE_ONLY_FIELDS as readonly string[]).includes(key)) continue;
    payload[key] = value;
  }
  return payload as unknown as OmniLifeDataSnapshot;
}

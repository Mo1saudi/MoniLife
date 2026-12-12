import type { OmniLifeDataSnapshot } from "./life-data-storage";

const fields = ["tasks", "habits", "ideas", "subscriptions", "contacts", "wealthAccounts", "savingsGoals"] as const;
type Field = typeof fields[number];
type Row = Record<string, unknown> & { id: string };
const record = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === "string";
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const date = (v: unknown): v is string => text(v) && Number.isFinite(Date.parse(v));
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(text);
const optDate = (v: unknown) => v === undefined || date(v);

function valid(field: Field, r: Row) {
  if (!r.id.trim() || r.id.length > 256) return false;
  if (field === "tasks") return text(r.title) && text(r.detail) && typeof r.done === "boolean" && finite(r.reschedules) && ["high", "medium", "low"].includes(String(r.energy)) && optDate(r.scheduledAt) && optDate(r.createdAt) && (r.steps === undefined || (Array.isArray(r.steps) && r.steps.every((step) => record(step) && text(step.id) && text(step.title) && typeof step.done === "boolean")));
  if (field === "habits") return text(r.title) && text(r.detail) && text(r.category) && ["daily", "weekly", "monthly", "yearly"].includes(String(r.frequency)) && strings(r.reminderTimes) && r.reminderTimes.every(date) && finite(r.streak) && typeof r.emergency === "boolean";
  if (field === "ideas") return text(r.title) && text(r.detail) && typeof r.old === "boolean" && typeof r.archived === "boolean";
  if (field === "subscriptions") return text(r.title) && finite(r.amount) && text(r.category) && typeof r.wasteful === "boolean" && optDate(r.recordedAt);
  if (field === "contacts") return [r.name, r.phone, r.relation, r.note].every(text);
  if (field === "wealthAccounts") return text(r.name) && ["cash", "bank", "wallet", "asset"].includes(String(r.kind)) && finite(r.balance);
  return text(r.name) && finite(r.target) && r.target > 0 && date(r.createdAt) && Array.isArray(r.contributions) && r.contributions.every((c) => record(c) && text(c.id) && finite(c.amount) && date(c.at));
}

/** Import only supported record fields. Never carry device notification IDs or hooks across installs. */
const keys: Record<Field, string[]> = {
  tasks: ["id", "title", "detail", "energy", "priority", "done", "reschedules", "createdAt", "scheduledAt", "steps", "estimatedPomodoros", "completedPomodoros", "project"],
  habits: ["id", "title", "detail", "category", "frequency", "reminderTimes", "streak", "emergency", "lastCompletedAt", "createdAt"],
  ideas: ["id", "title", "detail", "old", "archived", "createdAt"],
  subscriptions: ["id", "title", "amount", "category", "wasteful", "kind", "recordedAt", "transactionDirection", "source", "installmentMonths", "endsAt", "smsFingerprint"],
  contacts: ["id", "name", "phone", "relation", "note"],
  wealthAccounts: ["id", "name", "kind", "balance", "updatedAt"],
  savingsGoals: ["id", "name", "target", "targetDate", "createdAt", "contributions"],
};
export type ImportRows = Record<Field, Row[]>;
export function readImportRows(raw: string): ImportRows {
  if (raw.length > 4_000_000) throw new Error("large");
  const doc: unknown = JSON.parse(raw);
  if (!record(doc) || doc.schemaVersion !== 1 || !record(doc.data)) throw new Error("format");
  const data = doc.data;
  return Object.fromEntries(fields.map((key) => {
    const rows = data[key] ?? [];
    if (!Array.isArray(rows) || rows.some((r) => !record(r) || !text(r.id) || !valid(key, r as Row))) throw new Error("format");
    return [key, rows.map((r: Row) => Object.fromEntries(keys[key].filter((name) => Object.hasOwn(r, name)).map((name) => [name, r[name]])))];
  })) as ImportRows;
}

/** Duplicate IDs always keep the device version, including content edited since export. */
export function mergeImportRows(current: OmniLifeDataSnapshot, incoming: ImportRows) {
  const merged = { ...current }; const counts = {} as Record<Field, number>;
  for (const key of fields) {
    const existing = current[key] ?? [];
    const seen = new Set(existing.map((r) => record(r) ? r.id : null));
    const additions = incoming[key].filter((r) => { if (seen.has(r.id)) return false; seen.add(r.id); return true; });
    merged[key] = [...existing, ...additions]; counts[key] = additions.length;
  }
  return { merged, counts, total: Object.values(counts).reduce((sum, n) => sum + n, 0) };
}

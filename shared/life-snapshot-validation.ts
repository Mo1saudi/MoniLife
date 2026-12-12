export function validateLifeSnapshot(raw: string) {
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
    const record = value as Record<string, unknown>;
    return ["tasks", "habits", "ideas", "subscriptions"].every((key) => Array.isArray(record[key]));
  } catch {
    return false;
  }
}

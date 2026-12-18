import changelogSource from "@/content/changelog.json";

/**
 * «إيه الجديد» مصدره واحد: content/changelog.json.
 *
 * نفس الملف بيتبني جوه التطبيق وبيترفع مع كل إصدار على ريبو التحديثات باسم changelog.json،
 * فالإصدار الجديد بيظهر من غير ما حد يكتب حاجة بإيده: السكربت بيضيف السطر في الملف، والملف
 * بيروح للمكانين. التطبيق بيقرا المنسوخ اللي جواه الأول، وبعدين بيحاول يجيب الأحدث من الريبو
 * عشان أي إصدار قديم يشوف آخر الأخبار من غير تحديث.
 */
export type ChangelogEntry = {
  version: string;
  versionCode: number;
  date: string;
  items: string[];
};

export type Changelog = { updatedAt: string; entries: ChangelogEntry[] };

/** نفس مصدر الـmanifest بتاع التحديث، فالملفين بيوصلوا من نفس المكان. */
export const CHANGELOG_URL = "https://raw.githubusercontent.com/Mo1saudi/omni-life-updates/main/changelog.json";
export const CHANGELOG_FALLBACK_URL = "https://github.com/Mo1saudi/omni-life-updates/releases/latest/download/changelog.json";

export const BUNDLED_CHANGELOG: Changelog = changelogSource as Changelog;

function normalizeEntry(value: unknown): ChangelogEntry | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const version = typeof raw.version === "string" ? raw.version.trim() : "";
  const versionCode = Number(raw.versionCode);
  const items = Array.isArray(raw.items) ? raw.items.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim()) : [];
  if (!version || !Number.isFinite(versionCode) || versionCode <= 0 || items.length === 0) return null;
  return { version, versionCode, date: typeof raw.date === "string" ? raw.date : "", items };
}

export function normalizeChangelog(value: unknown): Changelog | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const list = Array.isArray(raw.entries) ? raw.entries : [];
  const entries = list.map(normalizeEntry).filter((entry): entry is ChangelogEntry => entry !== null);
  if (!entries.length) return null;
  return { updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "", entries: sortEntries(entries) };
}

function sortEntries(entries: ChangelogEntry[]) {
  return [...entries].sort((a, b) => b.versionCode - a.versionCode);
}

/** بيدمج المنسوخ مع اللي جاي من الشبكة من غير تكرار: الأحدث بياخد مكانه. */
export function mergeChangelog(bundled: Changelog, remote: Changelog | null): Changelog {
  if (!remote) return { updatedAt: bundled.updatedAt, entries: sortEntries(bundled.entries) };
  const byCode = new Map<number, ChangelogEntry>();
  for (const entry of [...bundled.entries, ...remote.entries]) byCode.set(entry.versionCode, entry);
  return { updatedAt: remote.updatedAt || bundled.updatedAt, entries: sortEntries([...byCode.values()]) };
}

async function fetchChangelog(url: string): Promise<Changelog | null> {
  try {
    const response = await fetch(url, { headers: { "Cache-Control": "no-cache" } });
    if (!response.ok) return null;
    return normalizeChangelog(await response.json());
  } catch {
    return null;
  }
}

/** الأحدث أولًا: بنجرب الشبكة، ولو فشلت بنرجع للملف اللي جوه التطبيق. */
export async function loadChangelog(): Promise<Changelog> {
  const remote = (await fetchChangelog(`${CHANGELOG_URL}?t=${Date.now()}`)) ?? (await fetchChangelog(CHANGELOG_FALLBACK_URL));
  return mergeChangelog(BUNDLED_CHANGELOG, remote);
}

export function formatChangelogDate(entry: ChangelogEntry) {
  if (!entry.date) return "";
  const [year, month, day] = entry.date.split("-").map((part) => Number.parseInt(part, 10));
  if (!year || !month || !day) return "";
  const months = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  return `${day} ${months[month - 1]} ${year}`;
}

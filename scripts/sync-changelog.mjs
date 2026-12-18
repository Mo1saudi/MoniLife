#!/usr/bin/env node
/**
 * «إيه الجديد» مصدره واحد: content/changelog.json.
 *
 * السكربت بيمنع الإصدار إنه ينزل بلا سطر في السجل: بيتأكد إن أول إصدار في الملف هو نفس
 * الإصدار اللي في app.config، وبيتأكد إن كل إصدار له بنود وإن الترتيب تنازلي. ومع كل إصدار
 * بينسخ الملف لمكانين: جوه التطبيق (assets وقت البناء) وعلى ريبو التحديثات باسم changelog.json.
 *
 * الاستخدام:
 *   node scripts/sync-changelog.mjs --check          # يتحقق ويفشل لو فيه إصدار ناقص
 *   node scripts/sync-changelog.mjs --print          # يطبع السجل للاستخدام في نص الإصدار
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const changelogPath = resolve(root, "content/changelog.json");
const configPath = resolve(root, "app.config.ts");

function readVersion() {
  const source = readFileSync(configPath, "utf8");
  const version = source.match(/^\s*version:\s*"([^"]+)"/m)?.[1];
  const versionCode = Number(source.match(/^\s*versionCode:\s*(\d+)/m)?.[1]);
  return { version, versionCode };
}

function readChangelog() {
  const parsed = JSON.parse(readFileSync(changelogPath, "utf8"));
  const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
  return { updatedAt: parsed.updatedAt ?? "", entries };
}

const args = new Set(process.argv.slice(2));
const { version, versionCode } = readVersion();
const { entries } = readChangelog();
const problems = [];

if (!version || !Number.isFinite(versionCode)) problems.push("app.config.ts has no readable version/versionCode");
if (!entries.length) problems.push("content/changelog.json has no entries");

const seen = new Set();
entries.forEach((entry, index) => {
  const label = `entry ${index + 1} (${entry.version ?? "?"})`;
  if (typeof entry.version !== "string" || !entry.version.trim()) problems.push(`${label}: missing version`);
  if (!Number.isFinite(Number(entry.versionCode))) problems.push(`${label}: missing versionCode`);
  if (!Array.isArray(entry.items) || entry.items.filter((item) => typeof item === "string" && item.trim()).length === 0) problems.push(`${label}: no items`);
  if (seen.has(entry.versionCode)) problems.push(`${label}: duplicate versionCode ${entry.versionCode}`);
  seen.add(entry.versionCode);
  const previous = entries[index - 1];
  if (previous && Number(previous.versionCode) <= Number(entry.versionCode)) problems.push(`${label}: entries are not newest first`);
});

const top = entries[0];
if (top && version && top.version !== version) problems.push(`the top entry is ${top.version} but app.config.ts is ${version} — add the release to content/changelog.json`);
if (top && Number(top.versionCode) !== versionCode) problems.push(`the top entry is versionCode ${top.versionCode} but app.config.ts is ${versionCode}`);

if (problems.length) {
  console.error("changelog check failed:");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

if (args.has("--print")) {
  console.log(`# ${top.version} (${top.date ?? ""})`);
  for (const item of top.items) console.log(`- ${item}`);
} else {
  console.log(`changelog ok: ${entries.length} releases, newest ${top.version} (${top.versionCode})`);
}

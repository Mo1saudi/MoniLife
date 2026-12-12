#!/usr/bin/env node
/**
 * Fails when a notification sound referenced by the app is missing or has changed
 * without the manifest being regenerated. Runs in the build so a release can never
 * ship with old or missing sounds.
 */
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const audioDir = path.join(root, "assets", "audio");
const manifestPath = path.join(audioDir, "sounds-manifest.json");
const servicePath = path.join(root, "lib", "notification-sound-service.ts");

const problems = [];
if (!fs.existsSync(manifestPath)) problems.push("missing assets/audio/sounds-manifest.json");
if (!fs.existsSync(servicePath)) problems.push("missing lib/notification-sound-service.ts");

let manifest = { soundSetVersion: "", files: {} };
if (fs.existsSync(manifestPath)) {
  manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
}

const referenced = fs.existsSync(servicePath)
  ? Array.from(fs.readFileSync(servicePath, "utf8").matchAll(/sound_[a-z0-9_]+\.wav/g)).map((m) => m[0])
  : [];
const uniqueReferenced = [...new Set(referenced)];

for (const file of uniqueReferenced) {
  const full = path.join(audioDir, file);
  if (!fs.existsSync(full)) {
    problems.push(`referenced sound file is missing: ${file}`);
    continue;
  }
  const expected = manifest.files?.[file];
  const actual = crypto.createHash("md5").update(fs.readFileSync(full)).digest("hex");
  if (!expected) problems.push(`sound file is not in sounds-manifest.json: ${file}`);
  else if (expected !== actual) problems.push(`sound file changed without updating the manifest: ${file}`);
}

for (const file of Object.keys(manifest.files ?? {})) {
  if (!uniqueReferenced.includes(file)) problems.push(`manifest lists a sound the app does not reference: ${file}`);
}

const versionMatch = fs.existsSync(servicePath)
  ? fs.readFileSync(servicePath, "utf8").match(/NOTIFICATION_SOUND_SET_VERSION\s*=\s*"([^"]+)"/)
  : null;
const version = versionMatch?.[1] ?? "";
if (!version) problems.push("NOTIFICATION_SOUND_SET_VERSION is missing from lib/notification-sound-service.ts");
else if (manifest.soundSetVersion !== version) problems.push(`manifest soundSetVersion (${manifest.soundSetVersion}) does not match the app (${version})`);

if (problems.length) {
  console.error("[notification-sounds] FAILED");
  for (const problem of problems) console.error(" - " + problem);
  process.exit(1);
}
console.log(`[notification-sounds] OK · set ${version} · ${uniqueReferenced.length} files verified`);

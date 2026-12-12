#!/usr/bin/env node
/** Regenerates assets/audio/sounds-manifest.json from the bundled WAV files. */
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const audioDir = path.join(root, "assets", "audio");
const serviceSource = fs.readFileSync(path.join(root, "lib", "notification-sound-service.ts"), "utf8");
const version = (serviceSource.match(/NOTIFICATION_SOUND_SET_VERSION\s*=\s*"([^"]+)"/) || [])[1];
if (!version) throw new Error("NOTIFICATION_SOUND_SET_VERSION is not set in lib/notification-sound-service.ts");

const files = fs.readdirSync(audioDir).filter((file) => file.endsWith(".wav")).sort();
const manifest = { soundSetVersion: version, files: {} };
for (const file of files) {
  manifest.files[file] = crypto.createHash("md5").update(fs.readFileSync(path.join(audioDir, file))).digest("hex");
}
fs.writeFileSync(path.join(audioDir, "sounds-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`[notification-sounds] wrote manifest for ${files.length} files · set ${version}`);

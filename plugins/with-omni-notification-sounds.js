const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { withDangerousMod, withXcodeProject } = require("@expo/config-plugins");

const SOUND_MANIFEST = "sounds-manifest.json";

function readManifest(assetDirectory) {
  const manifestPath = path.join(assetDirectory, SOUND_MANIFEST);
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`[notification-sounds] Missing ${SOUND_MANIFEST}; run "npm run sounds:manifest" to regenerate it.`);
  }
  return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
}

/**
 * Verifies every bundled notification sound against the manifest before the native
 * project is generated. A release can never ship with a missing or stale sound.
 */
function verifySounds(projectRoot) {
  const assetDirectory = path.join(projectRoot, "assets", "audio");
  const manifest = readManifest(assetDirectory);
  const files = Object.keys(manifest.files || {});
  if (!files.length) throw new Error("[notification-sounds] The sound manifest lists no files.");

  const serviceSource = fs.readFileSync(path.join(projectRoot, "lib", "notification-sound-service.ts"), "utf8");
  const version = (serviceSource.match(/NOTIFICATION_SOUND_SET_VERSION\s*=\s*"([^"]+)"/) || [])[1];
  if (!version) throw new Error("[notification-sounds] NOTIFICATION_SOUND_SET_VERSION is not set in lib/notification-sound-service.ts.");
  if (manifest.soundSetVersion !== version) {
    throw new Error(`[notification-sounds] Manifest version ${manifest.soundSetVersion} does not match app version ${version}.`);
  }

  const problems = [];
  files.forEach((file) => {
    const full = path.join(assetDirectory, file);
    if (!fs.existsSync(full)) {
      problems.push(`missing file ${file}`);
      return;
    }
    const actual = crypto.createHash("md5").update(fs.readFileSync(full)).digest("hex");
    if (actual !== manifest.files[file]) problems.push(`changed without updating the manifest: ${file}`);
    if (!serviceSource.includes(file)) problems.push(`not referenced by the app: ${file}`);
  });

  if (problems.length) {
    throw new Error("[notification-sounds] " + problems.join("; "));
  }
  return files;
}

function copy(source, destination) {
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

function withOmniNotificationSounds(config) {
  config = withDangerousMod(config, ["android", async (next) => {
    const assetDirectory = path.join(next.modRequest.projectRoot, "assets", "audio");
    const rawDirectory = path.join(next.modRequest.platformProjectRoot, "app", "src", "main", "res", "raw");
    const files = verifySounds(next.modRequest.projectRoot);
    files.forEach((file) => copy(path.join(assetDirectory, file), path.join(rawDirectory, file)));
    return next;
  }]);
  config = withDangerousMod(config, ["ios", async (next) => {
    const assetDirectory = path.join(next.modRequest.projectRoot, "assets", "audio");
    const resourceDirectory = path.join(next.modRequest.platformProjectRoot, "OMNILifeSounds");
    const files = verifySounds(next.modRequest.projectRoot);
    files.forEach((file) => copy(path.join(assetDirectory, file), path.join(resourceDirectory, file)));
    return next;
  }]);
  config = withXcodeProject(config, (next) => {
    const project = next.modResults;
    const target = project.getFirstTarget();
    const group = project.pbxGroupByName("Resources") || project.pbxGroupByName("Supporting Files");
    if (!target || !group) return next;
    const manifest = readManifest(path.join(next.modRequest.projectRoot, "assets", "audio"));
    Object.keys(manifest.files || {}).forEach((file) => {
      const filePath = `OMNILifeSounds/${file}`;
      if (!project.hasFile(filePath)) project.addResourceFile(filePath, { target: target.uuid }, group.uuid);
    });
    return next;
  });
  return config;
}

module.exports = withOmniNotificationSounds;

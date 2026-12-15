#!/usr/bin/env node
/**
 * Wires the release keystore into the generated Gradle project.
 *
 * `android/` is not committed: Expo regenerates it during prebuild, so the signing configuration
 * has to be applied to the freshly generated file on every CI run. Without the OMNI_* environment
 * variables the release build keeps the debug key, which keeps a keystore-less run useful.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const path = "android/app/build.gradle";
if (!existsSync(path)) {
  console.error(`${path} is missing. Run \`npx expo prebuild --platform android --no-install\` first.`);
  process.exit(1);
}

let gradle = readFileSync(path, "utf8");
if (gradle.includes("OMNI_KEYSTORE_PATH")) {
  console.log("Signing configuration already present.");
  process.exit(0);
}

const signingConfigsAnchor = "    signingConfigs {";
const signingConfigsStart = gradle.lastIndexOf(signingConfigsAnchor);
if (signingConfigsStart === -1) {
  console.error("Could not find the signingConfigs block in android/app/build.gradle.");
  process.exit(1);
}

const envReads = `    // CI passes the real release keystore through the environment; local builds keep the debug key.
    def releaseStorePath = System.getenv("OMNI_KEYSTORE_PATH")
    def releaseStorePassword = System.getenv("OMNI_KEYSTORE_PASSWORD")
    def releaseKeyAlias = System.getenv("OMNI_KEY_ALIAS")
    def releaseKeyPassword = System.getenv("OMNI_KEY_PASSWORD")
`;
gradle = gradle.slice(0, signingConfigsStart) + envReads + gradle.slice(signingConfigsStart);

const releaseConfig = `    signingConfigs {
        if (releaseStorePath && releaseStorePassword && releaseKeyAlias && releaseKeyPassword) {
            release {
                storeFile file(releaseStorePath)
                storePassword releaseStorePassword
                keyAlias releaseKeyAlias
                keyPassword releaseKeyPassword
            }
        }
`;
const insertAt = signingConfigsStart + envReads.length + signingConfigsAnchor.length;
gradle = gradle.slice(0, insertAt) + "\n" + releaseConfig.slice(signingConfigsAnchor.length) + gradle.slice(insertAt);

// The template writes `signingConfig signingConfigs.debug` inside the release block, so that line
// has to be replaced: a line added before it would simply be overridden by it.
const releaseStart = gradle.lastIndexOf("        release {");
if (releaseStart === -1) {
  console.error("Could not find the release buildType to switch its signing config.");
  process.exit(1);
}
const templateSigning = "signingConfig signingConfigs.debug";
const signingOffset = gradle.indexOf(templateSigning, releaseStart);
const replacement = "signingConfig releaseStorePath ? signingConfigs.release : signingConfigs.debug";
gradle = signingOffset === -1
  ? gradle.slice(0, releaseStart + "        release {".length) + "\n            " + replacement + gradle.slice(releaseStart + "        release {".length)
  : gradle.slice(0, signingOffset) + replacement + gradle.slice(signingOffset + templateSigning.length);

writeFileSync(path, gradle);
console.log("Release signing wired from the OMNI_* environment variables.");
console.log(gradle.slice(gradle.lastIndexOf("    signingConfigs {"), gradle.lastIndexOf("    signingConfigs {") + 420));

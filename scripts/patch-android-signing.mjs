#!/usr/bin/env node
/**
 * Wires the release keystore into the generated Gradle project.
 *
 * `android/` is not committed: Expo regenerates it during prebuild, so the signing
 * configuration has to be applied to the freshly generated file on every CI run.
 * Without the OMNI_* environment variables the release build falls back to the
 * debug key, which keeps a keystore-less run useful instead of broken.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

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

const anchor = "    signingConfigs {\n";
if (!gradle.includes(anchor)) {
  console.error("Could not find the signingConfigs block in android/app/build.gradle.");
  process.exit(1);
}

const envReads = `    // CI passes the real release keystore through the environment; local builds keep the debug key.
    def releaseStorePath = System.getenv("OMNI_KEYSTORE_PATH")
    def releaseStorePassword = System.getenv("OMNI_KEYSTORE_PASSWORD")
    def releaseKeyAlias = System.getenv("OMNI_KEY_ALIAS")
    def releaseKeyPassword = System.getenv("OMNI_KEY_PASSWORD")
`;
gradle = gradle.replace(anchor, envReads + anchor);

const debugConfig = `        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
`;
if (!gradle.includes(debugConfig)) {
  console.error("Could not find the debug signing config to anchor the release config.");
  process.exit(1);
}
gradle = gradle.replace(debugConfig, debugConfig + `        if (releaseStorePath && releaseStorePassword && releaseKeyAlias && releaseKeyPassword) {
            release {
                storeFile file(releaseStorePath)
                storePassword releaseStorePassword
                keyAlias releaseKeyAlias
                keyPassword releaseKeyPassword
            }
        }
`);

// The Expo template writes `signingConfig signingConfigs.debug` inside the release block.
// Prepending our line is not enough: the template's own line comes later and wins.
const releaseStart = gradle.indexOf("        release {");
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

const blockStart = gradle.indexOf("        release {");
console.log(gradle.slice(blockStart, gradle.indexOf("}", blockStart) + 1));

writeFileSync(path, gradle);
console.log("Release signing wired from the OMNI_* environment variables.");

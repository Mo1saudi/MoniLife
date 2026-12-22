import Constants from "expo-constants";
import * as FileSystem from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";
import { Linking, Platform } from "react-native";

import { BUILD_VERSION_CODE, BUILD_VERSION_NAME } from "../shared/build-info";

/**
 * In-app updater. The release manifest lives in the public updates repository and is the only
 * source of truth for the newest APK, so the app never depends on an app store listing.
 */
export const UPDATE_MANIFEST_URL = "https://raw.githubusercontent.com/Mo1saudi/omni-life-updates/main/version.json";
/**
 * نفس الـmanifest من CDN تاني (jsDelivr) لو GitHub مش متاح.
 * مقصود إنه مش بيعتمد على "أحدث إصدار" في ريبو التحديثات، لأن إصدار الأصوات (adhan-audio-*)
 * بيبقى هو الأحدث ومش فيه version.json، فالمسار ده كان بيرجع 404.
 */
export const UPDATE_MANIFEST_CDN_URL = "https://cdn.jsdelivr.net/gh/Mo1saudi/omni-life-updates@main/version.json";
/** آخر حل: نفس الـmanifest كـrelease asset على أحدث إصدار تطبيق. */
export const UPDATE_MANIFEST_FALLBACK_URL = "https://github.com/Mo1saudi/omni-life-updates/releases/latest/download/version.json";
export const UPDATE_MANIFEST_URLS = [UPDATE_MANIFEST_URL, UPDATE_MANIFEST_CDN_URL, UPDATE_MANIFEST_FALLBACK_URL] as const;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

export type UpdateManifest = { versionCode: number; versionName: string; apkUrl: string; sha256?: string; md5?: string; size?: number; notes?: string; notesAr?: string };
export type UpdateState = {
  status: "idle" | "checking" | "available" | "current" | "downloading" | "installing" | "failed";
  manifest: UpdateManifest | null;
  progress: number;
  message: string;
};

function versionNameToCode(name: string) {
  const parts = name.split(".").map((value) => Number.parseInt(value, 10) || 0);
  const [major = 0, minor = 0, patch = 0] = parts;
  return major * 10000 + minor * 100 + patch;
}

/**
 * The version written inside the APK's assets/app.config. It is the only version value the running
 * JavaScript can read from the device, and a repacked APK can carry an older copy than its bundle.
 */
function embeddedVersionCode() {
  const fromConfig = Number.parseInt(String(Constants.expoConfig?.android?.versionCode ?? ""), 10);
  if (Number.isFinite(fromConfig) && fromConfig > 0) return fromConfig;
  return versionNameToCode(Constants.expoConfig?.version ?? "");
}

/** Highest version this build can prove it is: the bundle value wins over a stale embedded config. */
export function currentVersionCode() {
  const baked = Number.parseInt(String(BUILD_VERSION_CODE ?? ""), 10);
  const fromBundle = Number.isFinite(baked) && baked > 0 ? baked : 0;
  return Math.max(embeddedVersionCode(), fromBundle);
}

export function currentVersionName() {
  const fromBundle = Number.parseInt(String(BUILD_VERSION_CODE ?? ""), 10);
  if (Number.isFinite(fromBundle) && fromBundle > embeddedVersionCode()) return BUILD_VERSION_NAME;
  return Constants.expoConfig?.version ?? BUILD_VERSION_NAME ?? "0.0.0";
}

function parseManifest(payload: unknown): UpdateManifest | null {
  if (!payload || typeof payload !== "object") return null;
  const raw = payload as Record<string, unknown>;
  const versionCode = Number(raw.versionCode);
  const apkUrl = typeof raw.apkUrl === "string" ? raw.apkUrl.trim() : "";
  if (!Number.isFinite(versionCode) || versionCode <= 0 || !/^https:\/\//i.test(apkUrl)) return null;
  return {
    versionCode,
    versionName: typeof raw.versionName === "string" ? raw.versionName : String(versionCode),
    apkUrl,
    sha256: typeof raw.sha256 === "string" ? raw.sha256 : undefined,
    md5: typeof raw.md5 === "string" ? raw.md5 : undefined,
    size: Number.isFinite(Number(raw.size)) && Number(raw.size) > 0 ? Number(raw.size) : undefined,
    notes: typeof raw.notes === "string" ? raw.notes : undefined,
    notesAr: typeof raw.notesAr === "string" ? raw.notesAr : undefined,
  };
}

/** Reads the published manifest. Returns null when the network or payload is unusable. */
export async function fetchUpdateManifest(): Promise<UpdateManifest | null> {
  for (const url of UPDATE_MANIFEST_URLS) {
    try {
      const response = await fetch(`${url}?t=${Date.now()}`);
      if (!response.ok) continue;
      const manifest = parseManifest(await response.json());
      if (manifest) return manifest;
    } catch {
      // Try the next source; a single unreachable host must not disable updates.
    }
  }
  return null;
}

export function isNewer(manifest: UpdateManifest | null) {
  return Boolean(manifest && manifest.versionCode > currentVersionCode());
}

let lastCheckAt = 0;
let cachedManifest: UpdateManifest | null = null;

/** One check per six hours per app session, so opening the app never hammers GitHub. */
export async function checkForUpdate(force = false): Promise<UpdateManifest | null> {
  const now = Date.now();
  if (!force && now - lastCheckAt < CHECK_INTERVAL_MS) return cachedManifest;
  lastCheckAt = now;
  cachedManifest = await fetchUpdateManifest();
  return cachedManifest;
}

export function cachedUpdate() {
  return cachedManifest;
}

/**
 * Downloads the published APK and hands it to Android's package installer.
 * Falls back to the browser download when the installer intent is unavailable.
 */
export async function downloadAndInstall(manifest: UpdateManifest, onProgress?: (value: number) => void): Promise<"installed" | "browser" | "failed"> {
  if (Platform.OS !== "android") {
    try {
      await Linking.openURL(manifest.apkUrl);
      return "browser";
    } catch {
      return "failed";
    }
  }
  const target = `${FileSystem.cacheDirectory ?? ""}omni-life-${manifest.versionCode}.apk`;
  try {
    try {
      await FileSystem.deleteAsync(target, { idempotent: true });
    } catch {
      /* ignore a missing previous download */
    }
    const download = FileSystem.createDownloadResumable(manifest.apkUrl, target, {}, (snapshot) => {
      const total = snapshot.totalBytesExpectedToWrite;
      if (total > 0) onProgress?.(Math.min(1, snapshot.totalBytesWritten / total));
    });
    const result = await download.downloadAsync();
    if (!result?.uri) throw new Error("Download failed");
    const info = await FileSystem.getInfoAsync(result.uri, { md5: manifest.md5 ? true : false });
    if (!info.exists || !info.size) throw new Error("Empty download");
    if (manifest.size && info.size !== manifest.size) throw new Error("Downloaded file size does not match the published manifest");
    if (manifest.md5 && "md5" in info && info.md5 && info.md5.toLowerCase() !== manifest.md5.toLowerCase()) throw new Error("Downloaded file checksum does not match the published manifest");
    const contentUri = await FileSystem.getContentUriAsync(result.uri);
    await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
      data: contentUri,
      flags: 1,
      type: "application/vnd.android.package-archive",
    });
    return "installed";
  } catch (error) {
    console.warn("[Updater] In-app install failed", error);
    try {
      await Linking.openURL(manifest.apkUrl);
      return "browser";
    } catch {
      return "failed";
    }
  }
}

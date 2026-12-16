import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * الأذان اللي بيشتغل والتطبيق مقفول بيتقرا من assets الأندرويد بنفس معرّف المكتبة
 * (makkah / madinah / adhan-1..3). أي صوت في المكتبة لازم يكون له ملفين هناك — كامل
 * ومختصر — بنفس بايتات النسخة اللي بيشغّلها التطبيق من JS، وإلا الأذان يبقى ساكت.
 */
const JS_DIR = join(process.cwd(), "assets", "audio", "adhan");
const NATIVE_DIR = join(process.cwd(), "modules", "prayer-widget", "android", "src", "main", "assets", "adhan");

const CATALOG: Array<{ id: string; full: string; short: string }> = [
  { id: "makkah", full: "makkah.m4a", short: "makkah-short.m4a" },
  { id: "madinah", full: "adhan-by3-madinah.m4a", short: "adhan-by3-madinah-short.m4a" },
  { id: "adhan-1", full: "adhan-cc0-1.m4a", short: "adhan-cc0-1-short.m4a" },
  { id: "adhan-2", full: "adhan-cc0-2.m4a", short: "adhan-cc0-2-short.m4a" },
  { id: "adhan-3", full: "adhan-cc0-3.m4a", short: "adhan-cc0-3-short.m4a" },
  { id: "haram-fajr", full: "haram-fajr.m4a", short: "haram-fajr-short.m4a" },
  { id: "haram-maghrib", full: "haram-maghrib.m4a", short: "haram-maghrib-short.m4a" },
  { id: "madinah-fajr", full: "madinah-fajr.m4a", short: "madinah-fajr-short.m4a" },
  { id: "hassan2", full: "hassan2.m4a", short: "hassan2-short.m4a" },
  { id: "sabah", full: "sabah.m4a", short: "sabah-short.m4a" },
  { id: "azan", full: "azan.m4a", short: "azan-short.m4a" },
  { id: "adhanwiki", full: "adhanwiki.m4a", short: "adhanwiki-short.m4a" },
  { id: "islamic-call", full: "islamic-call.m4a", short: "islamic-call-short.m4a" },
];

describe("adhan assets shipped inside the APK", () => {
  for (const entry of CATALOG) {
    it(`${entry.id}: the native file is byte-identical to the app's own copy`, () => {
      for (const variant of ["full", "short"] as const) {
        const jsFile = join(JS_DIR, variant === "full" ? entry.full : entry.short);
        const nativeFile = join(NATIVE_DIR, `${entry.id}${variant === "short" ? "-short" : ""}.m4a`);
        const js = readFileSync(jsFile);
        const native = readFileSync(nativeFile);
        expect(statSync(nativeFile).size, nativeFile).toBe(statSync(jsFile).size);
        expect(native.equals(js), `${entry.id} ${variant}`).toBe(true);
      }
    });
  }
});

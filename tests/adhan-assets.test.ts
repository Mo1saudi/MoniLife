import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * الأذان اللي بيشتغل والتطبيق مقفول بيتقرا من assets الأندرويد بنفس معرّف المكتبة.
 * أي صوت في المكتبة لازم يكون له ملفين هناك — كامل ومختصر — بنفس بايتات النسخة اللي
 * بيشغّلها التطبيق من JS، وإلا الأذان يبقى ساكت.
 */
const JS_DIR = join(process.cwd(), "assets", "audio", "adhan");
const NATIVE_DIR = join(process.cwd(), "modules", "prayer-widget", "android", "src", "main", "assets", "adhan");

const CATALOG: Array<{ id: string; full: string; short: string }> = [
  { id: "haram-fajr", full: "haram-fajr.m4a", short: "haram-fajr-short.m4a" },
  { id: "haram", full: "haram.m4a", short: "haram-short.m4a" },
  { id: "madinah", full: "madinah.m4a", short: "madinah-short.m4a" },
  { id: "alafasy", full: "alafasy.m4a", short: "alafasy-short.m4a" },
  { id: "hejaz-fajr", full: "hejaz-fajr.m4a", short: "hejaz-fajr-short.m4a" },
  { id: "tablawi", full: "tablawi.m4a", short: "tablawi-short.m4a" },
  { id: "aljazair", full: "aljazair.m4a", short: "aljazair-short.m4a" },
  { id: "haddad", full: "haddad.m4a", short: "haddad-short.m4a" },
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

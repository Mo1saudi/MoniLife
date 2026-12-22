import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * الأذان اللي بيشتغل والتطبيق مقفول بيتقرا من assets الأندرويد بنفس معرّف المكتبة.
 * أي صوت في المكتبة لازم يكون له ملفين هناك — كامل ومختصر — بنفس بايتات النسخة اللي
 * بيشغّلها التطبيق من JS، وإلا الأذان يبقى ساكت.
 */
const JS_DIR = join(process.cwd(), "assets", "audio", "adhan");
const NATIVE_DIR = join(process.cwd(), "modules", "prayer-widget", "android", "src", "main", "assets", "adhan");

/** الصوت الوحيد اللي لسه مضمّن جوه التطبيق — الباقي بيتنزّل عند الطلب. */
const BUNDLED: Array<{ id: string; full: string; short: string }> = [{ id: "haram", full: "haram.m4a", short: "haram-short.m4a" }];

describe("bundled adhan default", () => {
  for (const entry of BUNDLED) {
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

  it("ships nothing else, so the APK does not carry the whole library", () => {
    const bundled = readdirSync(JS_DIR).sort();
    expect(bundled).toEqual(["haram-short.m4a", "haram.m4a"]);
    const native = readdirSync(NATIVE_DIR).sort();
    expect(native).toEqual(["haram-short.m4a", "haram.m4a"]);
  });
});

describe("adhan catalog copy", () => {
  // المكتبة بتعمل require لملفات الصوت، فبيتفشل استيرادها في vitest؛ بنقرا النص ونتأكد منه.
  const source = readFileSync(join(process.cwd(), "lib", "adhan-library.ts"), "utf8");
  const names = [...source.matchAll(/^    name: "([^"]+)",$/gm)].map((match) => match[1]);
  const licenses = [...source.matchAll(/^    license: "([^"]+)",$/gm)].map((match) => match[1]);

  it("gives every sound its own name, so the two Haram recordings never look the same", () => {
    expect(names.length).toBe(8);
    expect(new Set(names).size).toBe(names.length);
    expect(names.filter((name) => name.includes("الحرم المكي"))).toEqual([
      "أذان الحرم المكي — الفجر",
      "أذان الحرم المكي — غير الفجر",
    ]);
  });

  it("points every sound at its own recording, not at one shared collection page", () => {
    const urls = [...source.matchAll(/^    sourceUrl: "([^"]+)",$/gm)].map((match) => match[1]);
    const labels = [...source.matchAll(/^    sourceLabel: "([^"]+)",$/gm)].map((match) => match[1]);
    expect(urls.length).toBe(8);
    expect(new Set(urls).size).toBe(8);
    expect(new Set(labels).size).toBe(8);
    // كل رابط لازم يفتح ملف جوه مجموعة، مش صفحة مجموعة بس
    for (const url of urls) expect(url).toMatch(/^https:\/\/archive\.org\/details\/[^/]+\/.+/);
  });

  it("keeps the credit line short enough for one row", () => {
    expect(licenses.length).toBe(8);
    for (const license of licenses) {
      expect(license.length).toBeLessThanOrEqual(40);
      expect(license).toContain("بموافقة المطور");
      expect(license).not.toContain("بموافقة محمد");
    }
  });
});

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { CORE_HEX_VALUES } from "../lib/design-tokens";

/**
 * بالِت واحد: ألوان الهوية بتتقرا من lib/design-tokens.ts بس.
 * الاختبار ده بيفشل لو أي لون أساسي رجع يتكتب بالإيد في شاشة أو ملف تاني،
 * عشان مايحصلش إن لون يفضل قديم بعد ما الهوية تتغير.
 */
const ROOTS = ["components", "lib", "app"];
const ALLOWED = new Set(["lib/design-tokens.ts", "lib/_core/theme.ts", "theme.config.ts"]);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...walk(full));
      continue;
    }
    if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

describe("design tokens", () => {
  it("keeps the core palette out of every screen file", () => {
    const offenders: string[] = [];
    for (const root of ROOTS) {
      for (const file of walk(root)) {
        if (ALLOWED.has(file)) continue;
        const source = readFileSync(file, "utf8").toUpperCase();
        for (const hex of CORE_HEX_VALUES) {
          if (source.includes(hex.toUpperCase())) offenders.push(`${file}: ${hex}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("has no duplicate colours behind different token names", () => {
    const values = CORE_HEX_VALUES.map((value) => value.toUpperCase());
    expect(new Set(values).size).toBe(values.length);
  });
});

#!/usr/bin/env node
/**
 * بيقرّب كل مقاس خط literal لأقرب درجة في السلم (10/12/14/16/20/28/44).
 * الاستخدام: node scripts/normalize-type-scale.mjs [--write]
 * من غير --write بيقول هيتغيّر إيه بس.
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SCALE = [10, 12, 14, 16, 20, 28, 44];
const ROOTS = ["components", "app"];
const write = process.argv.includes("--write");

// في حالة التساوي بنطلع للدرجة الأكبر: النص العربي الصغير بيتقري أصعب،
// فالأحسن نكبره درجة بدل ما نصغّره.
const nearest = (value) =>
  SCALE.reduce((best, step) => (Math.abs(step - value) <= Math.abs(best - value) ? step : best), SCALE[0]);

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

let changedFiles = 0;
let changedValues = 0;
const moves = new Map();

for (const root of ROOTS) {
  let files = [];
  try {
    files = walk(root);
  } catch {
    continue;
  }
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    let touched = 0;
    const next = source.replace(/(fontSize:\s*)([0-9]+(?:\.[0-9]+)?)/g, (whole, prefix, raw) => {
      const value = Number(raw);
      const target = nearest(value);
      if (target === value) return whole;
      touched += 1;
      changedValues += 1;
      const key = `${value} -> ${target}`;
      moves.set(key, (moves.get(key) ?? 0) + 1);
      return `${prefix}${target}`;
    });
    if (touched > 0) {
      changedFiles += 1;
      if (write) writeFileSync(file, next);
    }
  }
}

console.log(`files touched: ${changedFiles}, values moved: ${changedValues}`);
console.log(
  [...moves.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([move, n]) => `${move} ×${n}`)
    .join("\n"),
);
if (!write) console.log("\n(dry run — pass --write to apply)");

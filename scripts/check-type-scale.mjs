#!/usr/bin/env node
/**
 * تقرير مقياس الخطوط: بيدور على fontSize بره السلم
 * (10 / 12 / 14 / 16 / 20 / 28 / 44) في شاشات التطبيق.
 *
 * الاستخدام: node scripts/check-type-scale.mjs [--verbose]
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SCALE = [10, 12, 14, 16, 20, 28, 44];
const ROOTS = ["components", "app"];
const verbose = process.argv.includes("--verbose");

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

const offenders = new Map();
let total = 0;
for (const root of ROOTS) {
  let files = [];
  try {
    files = walk(root);
  } catch {
    continue;
  }
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/fontSize:\s*([0-9]+(?:\.[0-9]+)?)/g)) {
      total += 1;
      const size = Number(match[1]);
      if (SCALE.includes(size)) continue;
      const key = `${file}:${size}`;
      offenders.set(key, (offenders.get(key) ?? 0) + 1);
    }
  }
}

const bySize = new Map();
for (const [key, count] of offenders) {
  const size = Number(key.split(":").pop());
  bySize.set(size, (bySize.get(size) ?? 0) + count);
}

const offScale = [...bySize.values()].reduce((sum, n) => sum + n, 0);
console.log(`fontSize total: ${total}`);
console.log(`off-scale: ${offScale} (${((offScale / Math.max(1, total)) * 100).toFixed(1)}%)`);
console.log("by size:", [...bySize.entries()].sort((a, b) => b[1] - a[1]).map(([size, n]) => `${size}x${n}`).join("  "));
if (verbose) {
  for (const [key, count] of [...offenders.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40)) {
    console.log(`  ${count}  ${key}`);
  }
}

#!/usr/bin/env node
/**
 * كروت الشاشات: حوف واحد (16) ومسافة واحدة بين العناصر (12).
 * بيمسك الستايلات اللي شكلها كارت بس: خلفية + حوف دائري + padding بين 12 و20.
 * الشيبس والبادجات الصغيرة (padding أقل من 12) بتفضل في حالها.
 *
 * الاستخدام: node scripts/normalize-cards.mjs [--write] [--verbose]
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["components", "app"];
const write = process.argv.includes("--write");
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

const pads = [];
const gaps = [];

for (const root of ROOTS) {
  let files = [];
  try {
    files = walk(root);
  } catch {
    continue;
  }
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    const next = source.replace(/\{[^{}]*\}/g, (block) => {
      if (!/backgroundColor:/.test(block) || !/borderRadius:/.test(block)) return block;
      let out = block;
      const pad = out.match(/padding: ([0-9]+)/);
      if (pad) {
        const value = Number(pad[1]);
        if (value >= 12 && value <= 20 && value !== 16) {
          pads.push(`${file}  padding ${value} -> 16`);
          out = out.replace(/padding: [0-9]+/, "padding: 16");
        }
      }
      const gap = out.match(/gap: ([0-9]+)/);
      if (gap) {
        const value = Number(gap[1]);
        if (value >= 10 && value <= 14 && value !== 12) {
          gaps.push(`${file}  gap ${value} -> 12`);
          out = out.replace(/gap: [0-9]+/, "gap: 12");
        }
      }
      return out;
    });
    if (write && next !== source) writeFileSync(file, next);
  }
}

console.log(`card padding -> 16: ${pads.length}`);
console.log(`card gap -> 12: ${gaps.length}`);
if (verbose) {
  for (const line of pads.slice(0, 15)) console.log("  " + line);
  for (const line of gaps.slice(0, 15)) console.log("  " + line);
}
if (!write) console.log("(dry run - pass --write to apply)");

import { describe, expect, it } from "vitest";

import { MUSHAF_PALETTE } from "../lib/mushaf-palette";

/** WCAG relative luminance, so a colour pair can be checked instead of eyeballed. */
function luminance(hex: string) {
  const value = hex.replace("#", "");
  const channels = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const pairs: Array<[string, string, string]> = [
  ["ink", "paper", "نص الصفحة على الورق"],
  ["panelInk", "panel", "نص الشيتات على البانل"],
  ["gold", "panel", "العنوان الدهبي على البانل"],
  ["accent", "panel", "اللون المميز على البانل"],
  ["muted", "panel", "النص الهادي على البانل"],
];

describe("mushaf palettes", () => {
  for (const theme of ["light", "dark"] as const) {
    it(`keeps every ${theme} pair readable (>= 4.5:1)`, () => {
      const palette = MUSHAF_PALETTE[theme] as Record<string, string>;
      for (const [fg, bg, label] of pairs) {
        const ratio = contrast(palette[fg], palette[bg]);
        expect(`${label}: ${ratio.toFixed(2)}`).toBe(`${label}: ${ratio >= 4.5 ? ratio.toFixed(2) : "LOW"}`);
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  it("never paints sheet text with the paper ink colour", () => {
    // الـpanel غامق في الوضعين، فلازم نصه ياخد panelInk مش ink
    expect(MUSHAF_PALETTE.light.panelInk).not.toBe(MUSHAF_PALETTE.light.ink);
    expect(contrast(MUSHAF_PALETTE.light.panelInk, MUSHAF_PALETTE.light.panel)).toBeGreaterThan(4.5);
  });
});

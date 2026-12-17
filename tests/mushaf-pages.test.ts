import { describe, expect, it } from "vitest";

import { MUSHAF_PAGE_COUNT, mushafPageUrl } from "@/lib/mushaf-pages-meta";

describe("mushaf page images", () => {
  it("has the 604 pages of the Madinah mushaf", () => {
    expect(MUSHAF_PAGE_COUNT).toBe(604);
  });

  it("zero-pads the page number to three digits", () => {
    expect(mushafPageUrl(1)).toMatch(/001\.webp$/);
    expect(mushafPageUrl(99)).toMatch(/099\.webp$/);
    expect(mushafPageUrl(604)).toMatch(/604\.webp$/);
  });

  it("clamps out-of-range pages instead of building a broken url", () => {
    expect(mushafPageUrl(0)).toMatch(/001\.webp$/);
    expect(mushafPageUrl(9999)).toMatch(/604\.webp$/);
  });
});

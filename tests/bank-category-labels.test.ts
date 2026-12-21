import { describe, expect, it } from "vitest";

import { getBankSmsCategoryLabel } from "@/lib/bank-sms-parser";

describe("getBankSmsCategoryLabel", () => {
  it("names every known category in both languages", () => {
    expect(getBankSmsCategoryLabel("food", true)).toBe("طعام ومشروبات");
    expect(getBankSmsCategoryLabel("transfer", false)).toBe("Transfers");
  });

  it("never returns undefined for a missing category", () => {
    expect(getBankSmsCategoryLabel(undefined, true)).toBe("غير مصنّف");
    expect(getBankSmsCategoryLabel(null, false)).toBe("Uncategorised");
  });

  it("falls back for a category saved by an older version", () => {
    expect(getBankSmsCategoryLabel("groceries" as never, true)).toBe("غير مصنّف");
    expect(getBankSmsCategoryLabel("" as never, false)).toBe("Uncategorised");
  });
});

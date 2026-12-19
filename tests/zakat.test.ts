import { describe, expect, it } from "vitest";

import { calculateZakat, EMPTY_ZAKAT_INPUT, ZAKAT_RATE } from "../lib/zakat";

describe("zakat calculator", () => {
  it("charges nothing below the nisab", () => {
    const result = calculateZakat({ ...EMPTY_ZAKAT_INPUT, cash: 5000, goldPricePerGram: 4000 });
    expect(result.reachedNisab).toBe(false);
    expect(result.due).toBe(0);
  });

  it("uses the lower nisab (silver) when both prices are known", () => {
    // ذهب ٤٠٠٠ × ٨٥ = ٣٤٠٠٠ ، فضة ٤٠ × ٥٩٥ = ٢٣٨٠٠ → النصاب ٢٣٨٠٠
    const result = calculateZakat({ ...EMPTY_ZAKAT_INPUT, cash: 25000, goldPricePerGram: 4000, silverPricePerGram: 40 });
    expect(result.nisabBasis).toBe("silver");
    expect(result.nisabValue).toBe(23800);
    expect(result.reachedNisab).toBe(true);
    expect(result.due).toBeCloseTo(25000 * ZAKAT_RATE, 2);
  });

  it("subtracts debts before the 2.5%", () => {
    const result = calculateZakat({ ...EMPTY_ZAKAT_INPUT, cash: 500000, debts: 100000, goldPricePerGram: 4000 });
    expect(result.netWealth).toBe(400000);
    expect(result.due).toBeCloseTo(10000, 2);
  });

  it("counts gold and investments as wealth", () => {
    const result = calculateZakat({ ...EMPTY_ZAKAT_INPUT, goldGrams: 10, goldPricePerGram: 4000, investments: 10000 });
    expect(result.grossWealth).toBe(50000);
  });

  it("asks for a price when no nisab can be computed", () => {
    const result = calculateZakat({ ...EMPTY_ZAKAT_INPUT, cash: 1000000 });
    expect(result.nisabValue).toBe(0);
    expect(result.nisabBasis).toBe("unknown");
    expect(result.reachedNisab).toBe(false);
  });
});

import { describe, expect, it } from "vitest";

import { canShare, generateShareCode, isValidShareCode, normalizeShareCode, parseInviteTarget, splitAmount } from "../lib/sharing";

describe("share codes", () => {
  it("makes a short code without confusing characters", () => {
    const code = generateShareCode((size) => Buffer.alloc(size, 0));
    expect(code).toHaveLength(8);
    expect(code).not.toMatch(/[01OI]/);
    expect(isValidShareCode(code)).toBe(true);
  });

  it("accepts a code typed in lower case with spaces", () => {
    expect(normalizeShareCode(" ab cd ef gh ")).toBe("ABCDEFGH");
  });

  it("rejects a short or impossible code", () => {
    expect(isValidShareCode("ABC")).toBe(false);
    expect(isValidShareCode("ABCDEFG0")).toBe(false);
  });
});

describe("invite target", () => {
  it("takes an email", () => {
    expect(parseInviteTarget(" Mona@Example.COM ")).toEqual({ kind: "email", value: "mona@example.com" });
  });

  it("turns an Egyptian mobile into an international number", () => {
    expect(parseInviteTarget("01012345678")).toEqual({ kind: "phone", value: "+201012345678" });
    expect(parseInviteTarget("+20 101 234 5678")).toEqual({ kind: "phone", value: "+201012345678" });
  });

  it("refuses something that is neither", () => {
    expect(parseInviteTarget("hello")).toBeNull();
    expect(parseInviteTarget("")).toBeNull();
  });
});

describe("sharing rules", () => {
  it("only shares after the invite is accepted", () => {
    expect(canShare("accepted")).toBe(true);
    expect(canShare("pending")).toBe(false);
    expect(canShare("declined")).toBe(false);
    expect(canShare("revoked")).toBe(false);
  });

  it("splits an amount so the parts add up exactly", () => {
    const parts = splitAmount(100, 3);
    expect(parts).toEqual([33.34, 33.33, 33.33]);
    expect(parts.reduce((sum, value) => sum + value, 0)).toBeCloseTo(100, 2);
  });
});

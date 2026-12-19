import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import { hmacSha256Hex, shareTokenFor } from "../lib/share-token";

describe("hmac sha256", () => {
  it("matches RFC 4231 test case 1", () => {
    const key = "0b".repeat(20);
    const expected = createHmac("sha256", Buffer.from(key, "hex")).update("Hi There").digest("hex");
    expect(hmacSha256Hex(Buffer.from(key, "hex").toString("latin1"), "Hi There")).toBe(expected);
  });

  it("matches node crypto for the share token of an app user id", () => {
    const expected = createHmac("sha256", "test-share-key").update("omni-share:v1:600024").digest("hex");
    expect(shareTokenFor("600024", "test-share-key")).toBe(expected);
  });

  it("matches node crypto for a long key and a unicode message", () => {
    const key = "k".repeat(100);
    const expected = createHmac("sha256", key).update("omni-share:v1:٦٠٠٠٢٤").digest("hex");
    expect(shareTokenFor("٦٠٠٠٢٤", key)).toBe(expected);
  });
});

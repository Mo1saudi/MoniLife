import { describe, expect, it } from "vitest";

import { shareIdentityFor, shareTokenFor, verifyShareCaller } from "../server/share-service";

const KEY = "test-share-key";

describe("share service identity", () => {
  it("derives a stable identity for an app user id", () => {
    expect(shareIdentityFor("600024")).toBe("u600024@omni.local");
  });

  it("accepts a token the app derived for the same user id", () => {
    const token = shareTokenFor("600024", KEY);
    const caller = verifyShareCaller({ userId: "600024", token, key: KEY });
    expect(caller).toEqual({ userId: "600024", identity: "u600024@omni.local" });
  });

  it("rejects a token derived for a different user id", () => {
    const token = shareTokenFor("600025", KEY);
    expect(verifyShareCaller({ userId: "600024", token, key: KEY })).toBeNull();
  });

  it("rejects a token made with a different key", () => {
    const token = shareTokenFor("600024", "another-key");
    expect(verifyShareCaller({ userId: "600024", token, key: KEY })).toBeNull();
  });

  it("rejects a missing or malformed token and a missing key", () => {
    expect(verifyShareCaller({ userId: "600024", token: null, key: KEY })).toBeNull();
    expect(verifyShareCaller({ userId: "600024", token: "abc", key: KEY })).toBeNull();
    expect(verifyShareCaller({ userId: "600024", token: shareTokenFor("600024", KEY), key: "" })).toBeNull();
    expect(verifyShareCaller({ userId: "", token: shareTokenFor("600024", KEY), key: KEY })).toBeNull();
  });

  it("rejects a user id with characters that are not an app id", () => {
    expect(verifyShareCaller({ userId: "u 600024", token: shareTokenFor("u 600024", KEY), key: KEY })).toBeNull();
  });
});

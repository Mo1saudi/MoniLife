import { it, expect } from "vitest";
import { friendlyShareIdentity, isInternalShareIdentity, shareIdentityFor } from "@/lib/share-identity";

it("the internal share identity is recognised and never shown", () => {
  expect(shareIdentityFor("2a3d4211-0cfd-4954-aaf6-6d081d83b30a")).toBe("u2a3d4211-0cfd-4954-aaf6-6d081d83b30a@omni.local");
  expect(isInternalShareIdentity("u2a3d4211-0cfd-4954-aaf6-6d081d83b30a@omni.local")).toBe(true);
  expect(friendlyShareIdentity("u2a3d4211-0cfd-4954-aaf6-6d081d83b30a@omni.local")).toBeNull();
});

it("a real email stays visible", () => {
  expect(friendlyShareIdentity("friend@example.com")).toBe("friend@example.com");
  expect(isInternalShareIdentity("friend@example.com")).toBe(false);
});

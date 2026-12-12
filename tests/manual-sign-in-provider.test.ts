import { beforeEach, describe, expect, it, vi } from "vitest";
import { OMNI_ADMIN_EMAIL } from "../shared/admin-access";

const provider = vi.hoisted(() => ({ login: vi.fn(), profile: vi.fn(), write: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({
  auth: { signInWithPassword: provider.login, admin: new Proxy({}, { get: () => provider.write }) },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: provider.profile }) }) }),
}) }));
vi.mock("../server/db", () => ({ getUserAccessControl: async () => ({ blocked: false }), getManualProfileByEmail: async () => undefined }));
vi.hoisted(() => {
  vi.stubEnv("SUPABASE_URL", "https://fixture.example.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "unused-fixture-provider-key");
  vi.stubEnv("JWT_SECRET", "unused-fixture-signer");
  vi.stubEnv("OMNI_ADMIN_PASSWORD", undefined);
});
import { appRouter } from "../server/routers";
import { getSupabaseManualUserEmail } from "../server/supabase";

const caller = appRouter.createCaller({ user: null, manualUserId: null, manualUserEmail: null } as never);
const account = (email: string) => ({ data: { user: { email, id: "test-uid" } }, error: null });
const profile = (email: string) => ({ data: { id: "test-profile", auth_user_id: "test-uid", email, name: "Fixture" }, error: null });

describe("manual sign-in uses existing provider credentials", () => {
  beforeEach(() => vi.resetAllMocks());
  it("lets the owner use their existing password without the old environment setting, and never changes the account", async () => {
    provider.login.mockResolvedValue(account(OMNI_ADMIN_EMAIL));
    provider.profile.mockResolvedValue(profile(OMNI_ADMIN_EMAIL));
    const signed = await caller.manualAuth.login({ email: ` ${OMNI_ADMIN_EMAIL.toUpperCase()} `, pin: "١٢٣ ٤٥٦" });
    expect(provider.login).toHaveBeenCalledTimes(1);
    expect(provider.login).toHaveBeenCalledWith({ email: OMNI_ADMIN_EMAIL, password: "123456" });
    expect(provider.write).not.toHaveBeenCalled();
    expect(await getSupabaseManualUserEmail(signed.manualSessionToken)).toBe(OMNI_ADMIN_EMAIL);
    expect(await getSupabaseManualUserEmail(signed.manualAdminToken)).toBe(OMNI_ADMIN_EMAIL);
  });
  it("keeps normal accounts working without giving them admin access", async () => {
    const email = "fixture@example.test";
    provider.login.mockResolvedValue(account(email));
    provider.profile.mockResolvedValue(profile(email));
    const signed = await caller.manualAuth.login({ email, pin: "123456" });
    expect(await getSupabaseManualUserEmail(signed.manualSessionToken)).toBe(email);
    expect(signed.manualAdminToken).toBeUndefined();
  });
  it("separates actually rejected credentials, unverified email, and provider outages", async () => {
    for (const [providerCode, code] of [["invalid_credentials", "UNAUTHORIZED"], ["email_not_confirmed", "FORBIDDEN"], ["unexpected_failure", "SERVICE_UNAVAILABLE"]]) {
      provider.login.mockResolvedValueOnce({ data: { user: null }, error: { code: providerCode } });
      await expect(caller.manualAuth.login({ email: OMNI_ADMIN_EMAIL, pin: "123456" })).rejects.toMatchObject({ code });
    }
    expect(provider.profile).not.toHaveBeenCalled();
    expect(provider.write).not.toHaveBeenCalled();
  });
  it("does not issue a token from missing or mismatched profile data", async () => {
    provider.login.mockResolvedValue(account(OMNI_ADMIN_EMAIL));
    provider.profile.mockResolvedValue(profile("different@example.test"));
    await expect(caller.manualAuth.login({ email: OMNI_ADMIN_EMAIL, pin: "123456" })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });
});

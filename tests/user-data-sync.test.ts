import { afterEach, beforeEach, expect, it, vi } from "vitest";
import superjson from "superjson";

const storage = vi.hoisted(() => ({ load: vi.fn(), session: vi.fn() }));
vi.mock("@/lib/manual-session", () => ({ loadManualProfile: storage.load }));
vi.mock("@/lib/_core/auth", () => ({ getSessionToken: storage.session }));
vi.mock("@/constants/oauth", () => ({ getApiBaseUrl: () => "https://omni.example.test" }));
vi.mock("@/lib/life-data-storage", () => ({ parseOmniLifeDataSnapshot: vi.fn() }));
import { listCloudBackups } from "../lib/user-data-sync";

const scope = "fixture@example.test";
const fetchMock = vi.fn();
const ok = (value: unknown) => new Response(JSON.stringify({ result: { data: superjson.serialize(value) } }));
beforeEach(() => {
  storage.load.mockResolvedValue({ email: scope, manualSessionToken: "fixture-token" });
  storage.session.mockResolvedValue(null);
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("sends the signed token and distinguishes an empty list from an invalid response", async () => {
  fetchMock.mockResolvedValueOnce(ok([])).mockResolvedValueOnce(ok(null));
  await expect(listCloudBackups(scope)).resolves.toEqual([]);
  expect(fetchMock).toHaveBeenCalledWith("https://omni.example.test/api/trpc/userData.backups", expect.objectContaining({ headers: { "X-Omni-Manual-Token": "fixture-token" } }));
  await expect(listCloudBackups(scope)).rejects.toMatchObject({ issue: "response" });
});
it("accepts only verified backup IDs, revisions, and dates", async () => {
  const row = { id: 1, revision: 3, createdAt: new Date("2026-12-12T12:00:00Z") };
  fetchMock.mockResolvedValueOnce(ok([row])).mockResolvedValueOnce(ok([{ ...row, createdAt: "not a date" }]));
  await expect(listCloudBackups(scope)).resolves.toEqual([row]);
  await expect(listCloudBackups(scope)).rejects.toMatchObject({ issue: "response" });
});
it("does not fall back to a different account when a manual session is missing", async () => {
  storage.load.mockResolvedValue({ email: scope });
  await expect(listCloudBackups(scope)).rejects.toMatchObject({ issue: "session" });
  expect(fetchMock).not.toHaveBeenCalled();
  expect(storage.session).not.toHaveBeenCalled();
});
it("distinguishes rejected sessions, network failures and HTTP server errors", async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 })).mockRejectedValueOnce(new TypeError("network")).mockResolvedValueOnce(new Response(null, { status: 503 }));
  for (const issue of ["session", "network", "service"]) await expect(listCloudBackups(scope)).rejects.toMatchObject({ issue });
});
it("reports the timeout when the server never responds", async () => {
  vi.useFakeTimers();
  fetchMock.mockImplementation((_url, request: RequestInit) => new Promise((_resolve, reject) => request.signal!.addEventListener("abort", () => reject(new Error("aborted")))));
  const result = expect(listCloudBackups(scope)).rejects.toMatchObject({ issue: "timeout" });
  await vi.advanceTimersByTimeAsync(8_000);
  await result;
});

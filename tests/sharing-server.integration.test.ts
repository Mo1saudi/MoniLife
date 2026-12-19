import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * اختبارات المشاركة على قاعدة بيانات حقيقية (اختبارية بس).
 * بتشتغل لما TEST_DATABASE_URL يكون متظبط، وبتتقفز غير كده.
 * ممنوع تشغيلها على قاعدة الإنتاج — بتعمل جداول لو مش موجودة وبتكتب صفوف.
 */

const url = process.env.TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;

type Store = typeof import("../server/share-store");
type DbModule = typeof import("../server/db");
type Schema = typeof import("../drizzle/schema");

let store: Store;
let schema: Schema;
let sql: DbModule["getDb"];
let rawClient: { execute: (statement: string) => Promise<unknown>; end: () => Promise<void> } | null = null;

const stamp = Date.now();
const owner = `sharetest_owner_${stamp}@omnilife.test`;
const guest = `sharetest_guest_${stamp}@omnilife.test`;
const stranger = `sharetest_stranger_${stamp}@omnilife.test`;

async function makeTable() {
  const statements = [
    `create table if not exists share_invites (
      id varchar(64) not null,
      code varchar(16) not null,
      ownerEmail varchar(320) not null,
      kind enum('expense','task') not null,
      payloadJson longtext not null,
      targetKind enum('email','phone') not null,
      targetValue varchar(320) not null,
      status enum('pending','accepted','declined','revoked') not null default 'pending',
      acceptedByEmail varchar(320) null,
      createdAt timestamp not null default current_timestamp,
      respondedAt timestamp null,
      primary key (id),
      unique key share_invites_code_unique (code),
      key share_invites_owner_idx (ownerEmail, createdAt),
      key share_invites_target_idx (targetValue, status)
    )`,
    `create table if not exists share_participants (
      id int auto_increment not null,
      shareId varchar(64) not null,
      email varchar(320) not null,
      shareAmount varchar(24) null,
      settled boolean not null default false,
      joinedAt timestamp not null default current_timestamp,
      primary key (id),
      key share_participants_share_idx (shareId),
      key share_participants_email_idx (email)
    )`,
  ];
  for (const statement of statements) await rawClient!.execute(statement);
}

beforeAll(async () => {
  if (!url) return;
  process.env.DATABASE_URL = url;
  const mysql = await import("mysql2/promise");
  const connection = await mysql.createConnection(url);
  rawClient = {
    execute: async (statement: string) => connection.execute(statement),
    end: async () => { await connection.end(); },
  };
  await makeTable();
  store = await import("../server/share-store");
  schema = await import("../drizzle/schema");
  sql = (await import("../server/db")).getDb;
  expect(await sql()).toBeTruthy();
});

afterAll(async () => {
  if (rawClient) await rawClient.end();
});

suite("sharing on a real database", () => {
  it("creates a pending invite owned by the signed-in account only", async () => {
    const invite = await store.createShareInvite({
      ownerEmail: owner,
      kind: "expense",
      target: guest,
      payload: { title: "dinner", amount: 300, people: 2 },
    });
    expect(invite).toBeTruthy();
    expect(invite!.ownerEmail).toBe(owner);
    expect(invite!.status).toBe("pending");
    expect(invite!.participants).toHaveLength(0);
    expect(invite!.code).toMatch(/^[A-Z0-9]{8}$/);
  });

  it("lets the invited account accept and records its share", async () => {
    const invite = await store.createShareInvite({
      ownerEmail: owner,
      kind: "expense",
      target: guest,
      payload: { title: "lunch", amount: 200, people: 2 },
    });
    const accepted = await store.respondToShareInvite({ code: invite!.code, email: guest, accept: true });
    expect(accepted?.status).toBe("accepted");
    expect(accepted?.acceptedByEmail).toBe(guest);
    expect(accepted?.participants).toEqual([{ email: guest, shareAmount: 100, settled: false }]);
  });

  it("refuses an accept from an account the invite was not sent to", async () => {
    const invite = await store.createShareInvite({
      ownerEmail: owner,
      kind: "expense",
      target: guest,
      payload: { title: "taxi", amount: 60, people: 2 },
    });
    const strangerTry = await store.respondToShareInvite({ code: invite!.code, email: stranger, accept: true });
    expect(strangerTry).toBeNull();
    const rows = await (await sql())!.select().from(schema.shareInvites);
    const still = rows.find((row) => row.code === invite!.code);
    expect(still?.status).toBe("pending");
  });

  it("refuses the owner accepting their own invite", async () => {
    const invite = await store.createShareInvite({
      ownerEmail: owner,
      kind: "task",
      target: guest,
      payload: { title: "pick up the parcel" },
    });
    expect(await store.respondToShareInvite({ code: invite!.code, email: owner, accept: true })).toBeNull();
  });

  it("lets the invited account decline", async () => {
    const invite = await store.createShareInvite({
      ownerEmail: owner,
      kind: "expense",
      target: guest,
      payload: { title: "coffee", amount: 40, people: 2 },
    });
    const declined = await store.respondToShareInvite({ code: invite!.code, email: guest, accept: false });
    expect(declined?.status).toBe("declined");
    expect(declined?.participants).toHaveLength(0);
  });

  it("refuses a settle from someone who is not part of the share", async () => {
    const invite = await store.createShareInvite({
      ownerEmail: owner,
      kind: "expense",
      target: guest,
      payload: { title: "gift", amount: 100, people: 2 },
    });
    await store.respondToShareInvite({ code: invite!.code, email: guest, accept: true });
    const outsider = await store.setShareSettled({ shareId: invite!.id, email: guest, settled: true, requesterEmail: stranger });
    expect(outsider).toBe(false);
    const asGuest = await store.setShareSettled({ shareId: invite!.id, email: guest, settled: true, requesterEmail: guest });
    expect(asGuest).toBe(true);
  });

  it("lists only the invites I sent or received", async () => {
    const mineAsOwner = await store.listShareInvitesFor({ email: owner });
    expect(mineAsOwner.every((invite) => invite.ownerEmail === owner || invite.targetValue === owner)).toBe(true);
    const mineAsGuest = await store.listShareInvitesFor({ email: guest });
    expect(mineAsGuest.length).toBeGreaterThan(0);
    expect(mineAsGuest.every((invite) => invite.ownerEmail === guest || invite.targetValue === guest)).toBe(true);
    const strangerList = await store.listShareInvitesFor({ email: stranger });
    expect(strangerList).toHaveLength(0);
  });
});

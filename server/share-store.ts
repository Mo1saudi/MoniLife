import { and, desc, eq, inArray, or, sql } from "drizzle-orm";

import { getDb } from "@/server/db";
import { shareInvites, shareListItems, shareListMembers, shareLists, shareParticipants, type ShareInvite } from "@/drizzle/schema";
import { generateShareCode, parseInviteTarget, type ShareKind } from "@/lib/sharing";

/**
 * وصول قاعدة البيانات للمشاركة (مصروف مشترك / مهمة مشتركة).
 * القاعدة الحاكمة: مفيش أي مشاركة قبل ما الدعوة تتحول accepted.
 */

export type ShareInviteView = {
  id: string;
  code: string;
  kind: ShareKind;
  ownerEmail: string;
  targetKind: "email" | "phone";
  targetValue: string;
  status: ShareInvite["status"];
  payload: unknown;
  createdAt: string;
  respondedAt: string | null;
  acceptedByEmail: string | null;
  participants: Array<{ email: string; shareAmount: number | null; settled: boolean }>;
};

function toView(invite: ShareInvite, participants: Array<{ email: string; shareAmount: string | null; settled: boolean }>): ShareInviteView {
  let payload: unknown = null;
  try {
    payload = JSON.parse(invite.payloadJson);
  } catch {
    payload = null;
  }
  return {
    id: invite.id,
    code: invite.code,
    kind: invite.kind,
    ownerEmail: invite.ownerEmail,
    targetKind: invite.targetKind,
    targetValue: invite.targetValue,
    status: invite.status,
    payload,
    createdAt: invite.createdAt instanceof Date ? invite.createdAt.toISOString() : String(invite.createdAt),
    respondedAt: invite.respondedAt ? (invite.respondedAt instanceof Date ? invite.respondedAt.toISOString() : String(invite.respondedAt)) : null,
    acceptedByEmail: invite.acceptedByEmail ?? null,
    participants: participants.map((row) => ({
      email: row.email,
      shareAmount: row.shareAmount === null ? null : Number(row.shareAmount),
      settled: row.settled,
    })),
  };
}

async function participantsFor(shareId: string) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(shareParticipants).where(eq(shareParticipants.shareId, shareId));
}

export async function createShareInvite(input: { ownerEmail: string; kind: ShareKind; payload: unknown; target: string }): Promise<ShareInviteView | null> {
  const db = await getDb();
  if (!db) return null;
  const parsed = parseInviteTarget(input.target);
  if (!parsed) return null;

  const id = `share-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const code = generateShareCode();
  await db.insert(shareInvites).values({
    id,
    code,
    ownerEmail: input.ownerEmail.toLowerCase(),
    kind: input.kind,
    payloadJson: JSON.stringify(input.payload ?? {}),
    targetKind: parsed.kind,
    targetValue: parsed.value,
    status: "pending",
  });
  const rows = await db.select().from(shareInvites).where(eq(shareInvites.id, id));
  return rows[0] ? toView(rows[0], []) : null;
}

/** كل الدعوات اللي أنا بعتها، واللي متوجهة لإيميلي أو رقمي، بترتيب الأحدث. */
export async function listShareInvitesFor(input: { email: string; phone?: string | null }): Promise<ShareInviteView[]> {
  const db = await getDb();
  if (!db) return [];
  const email = input.email.toLowerCase();
  const phone = input.phone?.trim();
  const rows = await db
    .select()
    .from(shareInvites)
    .where(
      phone
        ? or(eq(shareInvites.ownerEmail, email), eq(shareInvites.targetValue, email), eq(shareInvites.targetValue, phone))
        : or(eq(shareInvites.ownerEmail, email), eq(shareInvites.targetValue, email)),
    )
    .orderBy(desc(shareInvites.createdAt))
    .limit(50);

  // المشارك اللي قبل الدعوة لازم يشوفها هي كمان، مش صاحبها وبس.
  const joined = await db
    .select()
    .from(shareParticipants)
    .where(eq(shareParticipants.email, email))
    .limit(50);
  const seen = new Set(rows.map((row) => row.id));
  const extra = [];
  for (const participant of joined) {
    if (seen.has(participant.shareId)) continue;
    const found = await db.select().from(shareInvites).where(eq(shareInvites.id, participant.shareId));
    if (found[0]) {
      extra.push(found[0]);
      seen.add(found[0].id);
    }
  }

  const views: ShareInviteView[] = [];
  for (const row of [...rows, ...extra].sort((a, b) => Number(b.createdAt) - Number(a.createdAt))) {
    views.push(toView(row, await participantsFor(row.id)));
  }
  return views;
}

export async function respondToShareInvite(input: { code: string; email: string; phone?: string | null; accept: boolean }): Promise<ShareInviteView | null> {
  const db = await getDb();
  if (!db) return null;
  const code = input.code.trim().toUpperCase();
  const rows = await db.select().from(shareInvites).where(eq(shareInvites.code, code));
  const invite = rows[0];
  if (!invite) return null;

  const email = input.email.toLowerCase();
  // القبول والرفض للطرف اللي اتبعتت له الدعوة بس — صاحب الدعوة ميقدرش يقبلها لنفسه.
  const isTarget = invite.targetValue === email || (Boolean(input.phone) && invite.targetValue === input.phone);
  if (!isTarget) return null;
  if (invite.ownerEmail === email) return null;
  if (invite.status !== "pending") return toView(invite, await participantsFor(invite.id));

  const status = input.accept ? "accepted" : "declined";
  await db
    .update(shareInvites)
    .set({ status, acceptedByEmail: input.accept ? email : null, respondedAt: new Date() })
    .where(eq(shareInvites.id, invite.id));

  if (input.accept) {
    const existing = await db
      .select()
      .from(shareParticipants)
      .where(and(eq(shareParticipants.shareId, invite.id), eq(shareParticipants.email, email)));
    if (existing.length === 0) {
      const payload = (() => {
        try {
          return JSON.parse(invite.payloadJson) as { amount?: number; people?: number };
        } catch {
          return {};
        }
      })();
      const people = Math.max(2, Math.floor(payload.people ?? 2));
      const total = Number(payload.amount ?? 0);
      const shareAmount = invite.kind === "expense" && total > 0 ? (Math.round((total / people) * 100) / 100).toFixed(2) : null;
      await db.insert(shareParticipants).values({ shareId: invite.id, email, shareAmount });
    }
  }

  const updated = await db.select().from(shareInvites).where(eq(shareInvites.id, invite.id));
  return updated[0] ? toView(updated[0], await participantsFor(invite.id)) : null;
}

export async function setShareSettled(input: { shareId: string; email: string; settled: boolean; requesterEmail: string }): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const rows = await db.select().from(shareInvites).where(eq(shareInvites.id, input.shareId));
  const invite = rows[0];
  if (!invite) return false;
  const requester = input.requesterEmail.toLowerCase();
  const email = input.email.toLowerCase();
  if (invite.ownerEmail !== requester && email !== requester) return false;
  if (invite.status !== "accepted") return false;
  await db
    .update(shareParticipants)
    .set({ settled: input.settled })
    .where(and(eq(shareParticipants.shareId, input.shareId), eq(shareParticipants.email, email)));
  return true;
}

/** إلغاء الدعوة — صاحب الدعوة بس. */
export async function revokeShareInvite(input: { shareId: string; requesterEmail: string }): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const rows = await db.select().from(shareInvites).where(eq(shareInvites.id, input.shareId));
  const invite = rows[0];
  if (!invite) return false;
  if (invite.ownerEmail !== input.requesterEmail.toLowerCase()) return false;
  if (invite.status !== "pending") return false;
  await db.update(shareInvites).set({ status: "revoked", respondedAt: new Date() }).where(eq(shareInvites.id, invite.id));
  return true;
}

/**
 * قبول/رفض بكود الدعوة لخدمة المشاركة المستقلة.
 * الهوية هنا معرّف مستخدم التطبيق (مش إيميل)، فالمطابقة بتحصل بالكود نفسه:
 * اللي معاه الكود هو اللي يقبل — وصاحب الدعوة ميقدرش يقبل دعوته.
 */
export async function respondToShareCode(input: { code: string; identity: string; accept: boolean }): Promise<ShareInviteView | null> {
  const db = await getDb();
  if (!db) return null;
  const code = input.code.trim().toUpperCase();
  const rows = await db.select().from(shareInvites).where(eq(shareInvites.code, code));
  const invite = rows[0];
  if (!invite) return null;
  const identity = input.identity.toLowerCase();
  if (invite.ownerEmail === identity) return null;
  if (invite.status !== "pending") return toView(invite, await participantsFor(invite.id));

  const status = input.accept ? "accepted" : "declined";
  await db
    .update(shareInvites)
    .set({ status, acceptedByEmail: input.accept ? identity : null, respondedAt: new Date() })
    .where(eq(shareInvites.id, invite.id));

  if (input.accept) {
    const existing = await db
      .select()
      .from(shareParticipants)
      .where(and(eq(shareParticipants.shareId, invite.id), eq(shareParticipants.email, identity)));
    if (existing.length === 0) {
      const payload = (() => {
        try {
          return JSON.parse(invite.payloadJson) as { amount?: number; people?: number };
        } catch {
          return {};
        }
      })();
      const people = Math.max(2, Math.floor(payload.people ?? 2));
      const total = Number(payload.amount ?? 0);
      const shareAmount = invite.kind === "expense" && total > 0 ? (Math.round((total / people) * 100) / 100).toFixed(2) : null;
      await db.insert(shareParticipants).values({ shareId: invite.id, email: identity, shareAmount });
    }
  }

  const updated = await db.select().from(shareInvites).where(eq(shareInvites.id, invite.id));
  return updated[0] ? toView(updated[0], await participantsFor(invite.id)) : null;
}

/**
 * القوايم المشتركة: قائمة باسم، كود انضمام، وبنود بيضيفها أي عضو.
 * مفيش أي وصول لقائمة قبل الانضمام بالكود.
 */

export type ShareListView = {
  id: string;
  code: string;
  name: string;
  ownerEmail: string;
  members: string[];
  items: Array<{ id: string; text: string; amount: number | null; done: boolean; authorEmail: string; createdAt: string }>;
  createdAt: string;
};

async function listViewFor(listId: string): Promise<ShareListView | null> {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(shareLists).where(eq(shareLists.id, listId));
  const list = rows[0];
  if (!list) return null;
  const members = await db.select().from(shareListMembers).where(eq(shareListMembers.listId, listId));
  const items = await db.select().from(shareListItems).where(eq(shareListItems.listId, listId)).orderBy(desc(shareListItems.createdAt));
  return {
    id: list.id,
    code: list.code,
    name: list.name,
    ownerEmail: list.ownerEmail,
    members: Array.from(new Set([list.ownerEmail, ...members.map((member) => member.email)])),
    items: items.map((item) => ({
      id: item.id,
      text: item.text,
      amount: item.amount === null ? null : Number(item.amount),
      done: item.done,
      authorEmail: item.authorEmail,
      createdAt: item.createdAt instanceof Date ? item.createdAt.toISOString() : String(item.createdAt),
    })),
    createdAt: list.createdAt instanceof Date ? list.createdAt.toISOString() : String(list.createdAt),
  };
}

export async function createShareList(input: { ownerEmail: string; name: string }): Promise<ShareListView | null> {
  const db = await getDb();
  if (!db) return null;
  const name = input.name.trim().slice(0, 120);
  if (!name) return null;
  const id = `list-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await db.insert(shareLists).values({ id, code: generateShareCode(), ownerEmail: input.ownerEmail.toLowerCase(), name });
  return listViewFor(id);
}

export async function listShareLists(email: string): Promise<ShareListView[]> {
  const db = await getDb();
  if (!db) return [];
  const normalized = email.toLowerCase();
  const memberships = await db.select().from(shareListMembers).where(eq(shareListMembers.email, normalized));
  const listIds = memberships.map((row) => row.listId);
  const owned = await db.select().from(shareLists).where(eq(shareLists.ownerEmail, normalized));
  const joined = listIds.length
    ? await db.select().from(shareLists).where(inArray(shareLists.id, listIds))
    : [];
  const seen = new Set<string>();
  const result: ShareListView[] = [];
  for (const row of [...owned, ...joined]) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    const view = await listViewFor(row.id);
    if (view) result.push(view);
  }
  return result.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export async function joinShareList(input: { email: string; code: string }): Promise<ShareListView | null> {
  const db = await getDb();
  if (!db) return null;
  const normalized = input.email.toLowerCase();
  const rows = await db.select().from(shareLists).where(eq(shareLists.code, input.code.trim().toUpperCase()));
  const list = rows[0];
  if (!list) return null;
  if (list.ownerEmail !== normalized) {
    const existing = await db.select().from(shareListMembers).where(and(eq(shareListMembers.listId, list.id), eq(shareListMembers.email, normalized)));
    if (!existing.length) await db.insert(shareListMembers).values({ listId: list.id, email: normalized });
  }
  return listViewFor(list.id);
}

async function assertMember(listId: string, email: string): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const normalized = email.toLowerCase();
  const rows = await db.select().from(shareLists).where(eq(shareLists.id, listId));
  const list = rows[0];
  if (!list) return false;
  if (list.ownerEmail === normalized) return true;
  const members = await db.select().from(shareListMembers).where(and(eq(shareListMembers.listId, listId), eq(shareListMembers.email, normalized)));
  return members.length > 0;
}

export async function addShareListItem(input: { listId: string; email: string; text: string; amount?: number | null }): Promise<ShareListView | null> {
  const db = await getDb();
  if (!db) return null;
  if (!(await assertMember(input.listId, input.email))) return null;
  const text = input.text.trim().slice(0, 240);
  if (!text) return null;
  await db.insert(shareListItems).values({
    id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    listId: input.listId,
    authorEmail: input.email.toLowerCase(),
    text,
    amount: input.amount === null || input.amount === undefined ? null : String(input.amount),
  });
  return listViewFor(input.listId);
}

export async function toggleShareListItem(input: { listId: string; email: string; itemId: string }): Promise<ShareListView | null> {
  const db = await getDb();
  if (!db) return null;
  if (!(await assertMember(input.listId, input.email))) return null;
  const rows = await db.select().from(shareListItems).where(eq(shareListItems.id, input.itemId));
  const item = rows[0];
  if (!item || item.listId !== input.listId) return null;
  await db.update(shareListItems).set({ done: !item.done }).where(eq(shareListItems.id, item.id));
  return listViewFor(input.listId);
}

/**
 * إنشاء جداول القوايم المشتركة — إضافة بس، وبتتنفذ مرة واحدة.
 * بترجع نتيجة الاختبار الذاتي: بتكتب صف تجريبي في الجداول الجديدة وتقراه وتمسحه،
 * عشان نتأكد إن الجداول شغالة فعلًا قبل ما نقول خلصنا.
 */
export async function ensureSharedListTables(): Promise<{ ok: boolean; error?: string; tables: string[]; selfTest?: boolean }> {
  const db = await getDb();
  if (!db) return { ok: false, error: "database unavailable", tables: [] };
  const statements = [
    `CREATE TABLE IF NOT EXISTS share_lists (
      id varchar(64) NOT NULL PRIMARY KEY,
      code varchar(16) NOT NULL UNIQUE,
      ownerEmail varchar(320) NOT NULL,
      name varchar(120) NOT NULL,
      createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY share_lists_owner_idx (ownerEmail, createdAt)
    )`,
    `CREATE TABLE IF NOT EXISTS share_list_members (
      id int NOT NULL AUTO_INCREMENT PRIMARY KEY,
      listId varchar(64) NOT NULL,
      email varchar(320) NOT NULL,
      joinedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY share_list_members_list_idx (listId),
      KEY share_list_members_email_idx (email)
    )`,
    `CREATE TABLE IF NOT EXISTS share_list_items (
      id varchar(64) NOT NULL PRIMARY KEY,
      listId varchar(64) NOT NULL,
      authorEmail varchar(320) NOT NULL,
      text varchar(240) NOT NULL,
      amount varchar(24) NULL,
      done tinyint(1) NOT NULL DEFAULT 0,
      createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY share_list_items_list_idx (listId, createdAt)
    )`,
  ];
  const tables = ["share_lists", "share_list_members", "share_list_items"];
  try {
    for (const statement of statements) {
      await db.execute(sql.raw(statement));
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message.slice(0, 200) : "create failed", tables: [] };
  }

  // اختبار ذاتي على الجداول الجديدة بس.
  const probeId = `probe-${Date.now()}`;
  try {
    await db.execute(sql`INSERT INTO share_lists (id, code, ownerEmail, name) VALUES (${probeId}, ${`P${Date.now()}`.slice(0, 16)}, ${"probe@omni.local"}, ${"probe"})`);
    const rows = await db.execute(sql`SELECT id FROM share_lists WHERE id = ${probeId}`);
    await db.execute(sql`DELETE FROM share_lists WHERE id = ${probeId}`);
    const found = Array.isArray(rows) ? rows.length > 0 : Boolean((rows as { rows?: unknown[] }).rows?.length);
    return { ok: true, tables, selfTest: found };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message.slice(0, 200) : "self test failed", tables };
  }
}

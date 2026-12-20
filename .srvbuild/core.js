// server/_core/app.ts
import "dotenv/config";
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";

// shared/const.ts
var COOKIE_NAME = "app_session_id";
var ONE_YEAR_MS = 1e3 * 60 * 60 * 24 * 365;
var AXIOS_TIMEOUT_MS = 3e4;
var UNAUTHED_ERR_MSG = "Please login (10001)";
var NOT_ADMIN_ERR_MSG = "You do not have required permission (10002)";

// server/db.ts
import { and, count, desc, eq, gte, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";

// drizzle/schema.ts
import { boolean, date, index, int, longtext, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";
var users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull()
});
var tasks = mysqlTable("tasks", {
  id: varchar("id", { length: 128 }).primaryKey(),
  email: varchar("email", { length: 320 }).notNull(),
  title: varchar("title", { length: 160 }).notNull(),
  detail: text("detail"),
  energy: mysqlEnum("energy", ["high", "medium", "low"]).default("medium").notNull(),
  priority: mysqlEnum("priority", ["high", "medium"]).default("medium").notNull(),
  done: boolean("done").default(false).notNull(),
  reschedules: int("reschedules").default(0).notNull(),
  scheduledAt: timestamp("scheduledAt"),
  ifThenPlan: text("ifThenPlan"),
  energyImpact: mysqlEnum("energyImpact", ["recharge", "balanced", "drain"]),
  isMicroGoal: boolean("isMicroGoal").default(false).notNull(),
  estimatedPomodoros: int("estimatedPomodoros").default(1).notNull(),
  completedPomodoros: int("completedPomodoros").default(0).notNull(),
  project: varchar("project", { length: 120 }),
  tags: text("tags"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
}, (table) => [index("tasks_email_schedule_idx").on(table.email, table.scheduledAt)]);
var habits = mysqlTable("habits", {
  id: varchar("id", { length: 128 }).primaryKey(),
  email: varchar("email", { length: 320 }).notNull(),
  title: varchar("title", { length: 160 }).notNull(),
  detail: text("detail"),
  frequency: mysqlEnum("frequency", ["daily", "weekly", "monthly", "yearly"]).default("daily").notNull(),
  reminderTimes: text("reminderTimes").notNull(),
  streak: int("streak").default(0).notNull(),
  ifThenPlan: text("ifThenPlan"),
  isMicroGoal: boolean("isMicroGoal").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
}, (table) => [index("habits_email_updated_idx").on(table.email, table.updatedAt)]);
var focusSessions = mysqlTable("focus_sessions", {
  id: int("id").autoincrement().primaryKey(),
  taskId: varchar("taskId", { length: 128 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  sessionIndex: int("sessionIndex").notNull(),
  durationMinutes: int("durationMinutes").notNull().default(25),
  project: varchar("project", { length: 120 }),
  tags: text("tags"),
  completedAt: timestamp("completedAt").defaultNow().notNull()
}, (table) => [index("focus_sessions_task_idx").on(table.taskId, table.completedAt), index("focus_sessions_email_idx").on(table.email, table.completedAt)]);
var accountRestrictions = mysqlTable("account_restrictions", {
  email: varchar("email", { length: 320 }).primaryKey(),
  blocked: boolean("blocked").default(false).notNull(),
  reason: varchar("reason", { length: 255 }),
  updatedBy: varchar("updatedBy", { length: 320 }),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var adminAuditLogs = mysqlTable("admin_audit_logs", {
  id: int("id").autoincrement().primaryKey(),
  actorUserId: int("actorUserId").notNull(),
  action: varchar("action", { length: 120 }).notNull(),
  targetType: varchar("targetType", { length: 64 }).notNull(),
  targetId: varchar("targetId", { length: 128 }),
  details: text("details"),
  createdAt: timestamp("createdAt").defaultNow().notNull()
});
var manualProfiles = mysqlTable("manual_profiles", {
  id: int("id").autoincrement().primaryKey(),
  fullName: varchar("fullName", { length: 160 }).notNull(),
  birthDate: date("birthDate").notNull(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  phone: varchar("phone", { length: 32 }).notNull(),
  secondaryContact: varchar("secondaryContact", { length: 255 }),
  isCompedFree: boolean("isCompedFree").default(false).notNull(),
  pinSalt: varchar("pinSalt", { length: 64 }).notNull(),
  pinHash: varchar("pinHash", { length: 128 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var notificationDevices = mysqlTable("notification_devices", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  manualEmail: varchar("manualEmail", { length: 320 }),
  expoPushToken: varchar("expoPushToken", { length: 255 }).notNull(),
  platform: varchar("platform", { length: 16 }).notNull(),
  optedIn: boolean("optedIn").default(true).notNull(),
  /** Comma-separated sections this device muted; the server skips those campaigns for it. */
  mutedSections: varchar("mutedSections", { length: 120 }).default("").notNull(),
  active: boolean("active").default(true).notNull(),
  lastSeenAt: timestamp("lastSeenAt").defaultNow().notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
}, (table) => [
  uniqueIndex("notification_devices_token_unique").on(table.expoPushToken),
  index("notification_devices_active_idx").on(table.active, table.optedIn)
]);
var notificationCampaigns = mysqlTable("notification_campaigns", {
  id: int("id").autoincrement().primaryKey(),
  createdByUserId: int("createdByUserId").notNull(),
  title: varchar("title", { length: 120 }).notNull(),
  body: varchar("body", { length: 500 }).notNull(),
  destinationUrl: varchar("destinationUrl", { length: 1024 }),
  category: mysqlEnum("category", ["announcement", "promotion", "usage_tip", "rating_reminder", "habit_tip", "task_tip"]).notNull(),
  /** The in-app screen a tap opens; empty means the tap follows the section or the external link. */
  targetScreen: varchar("targetScreen", { length: 32 }).default("").notNull(),
  /** The section the notification belongs to; it decides the tap destination and what the user can mute. */
  section: mysqlEnum("section", ["tasks", "habits", "relationships", "other"]).default("other").notNull(),
  audience: mysqlEnum("audience", ["all_opted_in", "manual_users", "oauth_users"]).default("all_opted_in").notNull(),
  status: mysqlEnum("status", ["draft", "scheduled", "sending", "sent", "failed", "cancelled"]).default("draft").notNull(),
  scheduledAt: timestamp("scheduledAt"),
  scheduleCronTaskUid: varchar("scheduleCronTaskUid", { length: 65 }),
  sentAt: timestamp("sentAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
}, (table) => [
  uniqueIndex("notification_campaigns_task_uid_unique").on(table.scheduleCronTaskUid),
  index("notification_campaigns_status_idx").on(table.status, table.scheduledAt)
]);
var notificationCampaignDeliveries = mysqlTable("notification_campaign_deliveries", {
  id: int("id").autoincrement().primaryKey(),
  campaignId: int("campaignId").notNull(),
  deviceId: int("deviceId").notNull(),
  expoTicketId: varchar("expoTicketId", { length: 80 }),
  linkClickToken: varchar("linkClickToken", { length: 36 }),
  linkClickedAt: timestamp("linkClickedAt"),
  status: mysqlEnum("status", ["queued", "accepted", "failed", "invalid_token"]).default("queued").notNull(),
  error: text("error"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
}, (table) => [
  uniqueIndex("notification_campaign_delivery_unique").on(table.campaignId, table.deviceId),
  uniqueIndex("notification_campaign_click_token_unique").on(table.linkClickToken),
  index("notification_campaign_deliveries_campaign_idx").on(table.campaignId, table.status)
]);
var inAppAdvertisements = mysqlTable("in_app_advertisements", {
  id: int("id").autoincrement().primaryKey(),
  createdByUserId: int("createdByUserId").notNull(),
  title: varchar("title", { length: 120 }).notNull(),
  body: varchar("body", { length: 500 }).notNull(),
  ctaLabel: varchar("ctaLabel", { length: 80 }).notNull(),
  placement: mysqlEnum("placement", ["home", "tasks", "habits", "finance"]).notNull(),
  destinationUrl: varchar("destinationUrl", { length: 1024 }),
  active: boolean("active").default(true).notNull(),
  startsAt: timestamp("startsAt"),
  endsAt: timestamp("endsAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
}, (table) => [
  index("in_app_advertisements_active_idx").on(table.active, table.placement, table.startsAt)
]);
var feedbackSubmissions = mysqlTable("feedback_submissions", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  manualEmail: varchar("manualEmail", { length: 320 }),
  userName: varchar("userName", { length: 160 }).notNull(),
  type: mysqlEnum("type", ["suggestion", "question"]).notNull(),
  message: text("message").notNull(),
  status: mysqlEnum("status", ["new", "read", "resolved"]).default("new").notNull(),
  reviewedAt: timestamp("reviewedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull()
}, (table) => [
  index("feedback_submissions_status_idx").on(table.status, table.createdAt)
]);
var bugReports = mysqlTable("bug_reports", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  email: varchar("email", { length: 320 }),
  kind: mysqlEnum("kind", ["bug", "suggestion"]).default("bug").notNull(),
  message: text("message").notNull(),
  screen: varchar("screen", { length: 120 }),
  appVersion: varchar("appVersion", { length: 40 }),
  appBuild: varchar("appBuild", { length: 40 }),
  platform: varchar("platform", { length: 24 }),
  deviceModel: varchar("deviceModel", { length: 120 }),
  status: mysqlEnum("status", ["new", "in_review", "fixed", "closed"]).default("new").notNull(),
  adminNote: varchar("adminNote", { length: 500 }),
  reviewedAt: timestamp("reviewedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull()
}, (table) => [
  index("bug_reports_status_idx").on(table.status, table.createdAt),
  index("bug_reports_email_idx").on(table.email, table.createdAt)
]);
var supportLinks = mysqlTable("support_links", {
  id: int("id").autoincrement().primaryKey(),
  label: varchar("label", { length: 120 }).notNull(),
  url: varchar("url", { length: 1024 }).notNull(),
  type: mysqlEnum("type", ["support", "faq"]).notNull(),
  active: boolean("active").default(true).notNull(),
  createdByUserId: int("createdByUserId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var featureUsageEvents = mysqlTable("feature_usage_events", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  manualEmail: varchar("manualEmail", { length: 320 }),
  feature: varchar("feature", { length: 64 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
}, (table) => [
  index("feature_usage_events_feature_idx").on(table.feature, table.createdAt)
]);
var subscriptionRequests = mysqlTable("subscription_requests", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  manualEmail: varchar("manualEmail", { length: 320 }).notNull(),
  userName: varchar("userName", { length: 160 }).notNull(),
  plan: mysqlEnum("plan", ["pro", "pro_monthly", "pro_annual", "lifetime"]).notNull(),
  amountEgp: int("amountEgp").notNull(),
  paymentMethod: mysqlEnum("paymentMethod", ["instapay", "vodafone_cash"]).notNull(),
  senderPhone: varchar("senderPhone", { length: 32 }).notNull(),
  receiptKey: varchar("receiptKey", { length: 512 }).notNull(),
  receiptUrl: varchar("receiptUrl", { length: 1024 }).notNull(),
  status: mysqlEnum("status", ["pending", "approved", "rejected"]).default("pending").notNull(),
  reviewedByUserId: int("reviewedByUserId"),
  reviewNote: varchar("reviewNote", { length: 500 }),
  reviewedAt: timestamp("reviewedAt"),
  activatedAt: timestamp("activatedAt"),
  entitlementExpiresAt: timestamp("entitlementExpiresAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
}, (table) => [
  index("subscription_requests_status_idx").on(table.status, table.createdAt),
  index("subscription_requests_user_idx").on(table.manualEmail, table.status)
]);
var weeklyAnalyticsSnapshots = mysqlTable("weekly_analytics_snapshots", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull(),
  persona: mysqlEnum("persona", ["gentle", "strict"]).default("gentle").notNull(),
  payload: text("payload").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
}, (table) => [uniqueIndex("weekly_analytics_snapshot_email_unique").on(table.email)]);
var weeklyReports = mysqlTable("weekly_reports", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull(),
  weekStart: timestamp("weekStart").notNull(),
  weekEnd: timestamp("weekEnd").notNull(),
  persona: mysqlEnum("persona", ["gentle", "strict"]).notNull(),
  score: int("score").notNull(),
  summary: text("summary").notNull(),
  metrics: text("metrics").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
}, (table) => [index("weekly_reports_email_created_idx").on(table.email, table.createdAt)]);
var userGamification = mysqlTable("user_gamification", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull(),
  xpPoints: int("xpPoints").default(0).notNull(),
  level: int("level").default(1).notNull(),
  completedTasks: int("completedTasks").default(0).notNull(),
  habitDays: int("habitDays").default(0).notNull(),
  financeDays: int("financeDays").default(0).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
}, (table) => [uniqueIndex("user_gamification_email_unique").on(table.email)]);
var userBadges = mysqlTable("user_badges", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull(),
  badge: varchar("badge", { length: 120 }).notNull(),
  earnedAt: timestamp("earnedAt").defaultNow().notNull()
}, (table) => [uniqueIndex("user_badges_email_badge_unique").on(table.email, table.badge)]);
var userData = mysqlTable("user_data", {
  email: varchar("email", { length: 320 }).primaryKey(),
  payload: longtext("payload").notNull(),
  revision: int("revision").default(1).notNull(),
  clientUpdatedAt: timestamp("clientUpdatedAt"),
  deviceId: varchar("deviceId", { length: 128 }),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
});
var userDataBackups = mysqlTable("user_data_backups", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull(),
  payload: longtext("payload").notNull(),
  revision: int("revision").notNull(),
  clientUpdatedAt: timestamp("clientUpdatedAt"),
  reason: varchar("reason", { length: 64 }).default("replace").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
}, (table) => [index("user_data_backups_email_idx").on(table.email)]);
var promoCodes = mysqlTable("promo_codes", {
  id: int("id").autoincrement().primaryKey(),
  code: varchar("code", { length: 24 }).notNull(),
  discountType: mysqlEnum("discountType", ["percent", "fixed"]).notNull(),
  discountValue: int("discountValue").notNull(),
  maxUses: int("maxUses"),
  expiresAt: timestamp("expiresAt"),
  active: boolean("active").default(true).notNull(),
  createdByUserId: int("createdByUserId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
}, (table) => [
  uniqueIndex("promo_codes_code_unique").on(table.code),
  index("promo_codes_active_idx").on(table.active, table.expiresAt)
]);
var promoRedemptions = mysqlTable("promo_redemptions", {
  id: int("id").autoincrement().primaryKey(),
  promoCodeId: int("promoCodeId").notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  subscriptionRequestId: int("subscriptionRequestId"),
  discountEgp: int("discountEgp").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
}, (table) => [
  index("promo_redemptions_code_idx").on(table.promoCodeId, table.createdAt),
  index("promo_redemptions_email_idx").on(table.email)
]);
var subscriptionGrants = mysqlTable("subscription_grants", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull(),
  tier: mysqlEnum("tier", ["pro", "elite"]).notNull(),
  durationDays: int("durationDays"),
  expiresAt: timestamp("expiresAt"),
  reason: varchar("reason", { length: 300 }),
  grantedByUserId: int("grantedByUserId"),
  revokedAt: timestamp("revokedAt"),
  revokedByUserId: int("revokedByUserId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
}, (table) => [
  index("subscription_grants_email_idx").on(table.email, table.revokedAt, table.expiresAt)
]);
var shareInvites = mysqlTable("share_invites", {
  id: varchar("id", { length: 64 }).primaryKey(),
  /** الكود اللي الطرف التاني بيكتبه أو بيفتح بيه اللينك. */
  code: varchar("code", { length: 16 }).notNull().unique(),
  ownerEmail: varchar("ownerEmail", { length: 320 }).notNull(),
  kind: mysqlEnum("kind", ["expense", "task"]).notNull(),
  /** بيانات المصروف أو المهمة وقت الإرسال — نسخة مجمّدة عشان لو الأصل اتغير. */
  payloadJson: longtext("payloadJson").notNull(),
  targetKind: mysqlEnum("targetKind", ["email", "phone"]).notNull(),
  targetValue: varchar("targetValue", { length: 320 }).notNull(),
  status: mysqlEnum("status", ["pending", "accepted", "declined", "revoked"]).default("pending").notNull(),
  acceptedByEmail: varchar("acceptedByEmail", { length: 320 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  respondedAt: timestamp("respondedAt")
}, (table) => [
  index("share_invites_owner_idx").on(table.ownerEmail, table.createdAt),
  index("share_invites_target_idx").on(table.targetValue, table.status)
]);
var shareParticipants = mysqlTable("share_participants", {
  id: int("id").autoincrement().primaryKey(),
  shareId: varchar("shareId", { length: 64 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  /** نصيب المشارك من المصروف، أو null للمهمة. */
  shareAmount: varchar("shareAmount", { length: 24 }),
  settled: boolean("settled").default(false).notNull(),
  joinedAt: timestamp("joinedAt").defaultNow().notNull()
}, (table) => [
  index("share_participants_share_idx").on(table.shareId),
  index("share_participants_email_idx").on(table.email)
]);
var shareLists = mysqlTable("share_lists", {
  id: varchar("id", { length: 64 }).primaryKey(),
  code: varchar("code", { length: 16 }).notNull().unique(),
  ownerEmail: varchar("ownerEmail", { length: 320 }).notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
}, (table) => [
  index("share_lists_owner_idx").on(table.ownerEmail, table.createdAt)
]);
var shareListMembers = mysqlTable("share_list_members", {
  id: int("id").autoincrement().primaryKey(),
  listId: varchar("listId", { length: 64 }).notNull(),
  email: varchar("email", { length: 320 }).notNull(),
  joinedAt: timestamp("joinedAt").defaultNow().notNull()
}, (table) => [
  index("share_list_members_list_idx").on(table.listId),
  index("share_list_members_email_idx").on(table.email)
]);
var shareListItems = mysqlTable("share_list_items", {
  id: varchar("id", { length: 64 }).primaryKey(),
  listId: varchar("listId", { length: 64 }).notNull(),
  authorEmail: varchar("authorEmail", { length: 320 }).notNull(),
  text: varchar("text", { length: 240 }).notNull(),
  /** المبلغ بالجنيه لو البند مصروف، أو null لو مهمة. */
  amount: varchar("amount", { length: 24 }),
  done: boolean("done").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
}, (table) => [
  index("share_list_items_list_idx").on(table.listId, table.createdAt)
]);

// shared/life-snapshot-validation.ts
function validateLifeSnapshot(raw) {
  try {
    const value = JSON.parse(raw);
    if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
    const record = value;
    return ["tasks", "habits", "ideas", "subscriptions"].every((key) => Array.isArray(record[key]));
  } catch {
    return false;
  }
}

// server/_core/env.ts
var ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  supabaseUrl: process.env.SUPABASE_URL ?? "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN ?? ""
};

// server/db.ts
var _db = null;
async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}
async function upsertUser(user) {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }
  try {
    const values = {
      openId: user.openId
    };
    const updateSet = {};
    const textFields = ["name", "email", "loginMethod"];
    const assignNullable = (field) => {
      const value = user[field];
      if (value === void 0) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };
    textFields.forEach(assignNullable);
    if (user.lastSignedIn !== void 0) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== void 0) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }
    if (!values.lastSignedIn) {
      values.lastSignedIn = /* @__PURE__ */ new Date();
    }
    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = /* @__PURE__ */ new Date();
    }
    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}
async function getUserByOpenId(openId) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return void 0;
  }
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : void 0;
}
async function createAdminAuditLog(input) {
  const db = await getDb();
  if (!db) throw new Error("Database not available for audit logging");
  const result = await db.insert(adminAuditLogs).values(input);
  return result[0].insertId;
}
async function listAdminAuditLogs(limit = 30) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(adminAuditLogs).orderBy(desc(adminAuditLogs.createdAt)).limit(limit);
}
async function getManualProfileByEmail(email) {
  const db = await getDb();
  if (!db) throw new Error("Database not available for manual profile access");
  const result = await db.select().from(manualProfiles).where(eq(manualProfiles.email, email.toLowerCase())).limit(1);
  return result[0];
}
async function deleteManualAccountData(email) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for account reset");
  const normalizedEmail = email.toLowerCase();
  await Promise.all([
    database.delete(tasks).where(eq(tasks.email, normalizedEmail)),
    database.delete(habits).where(eq(habits.email, normalizedEmail)),
    database.delete(focusSessions).where(eq(focusSessions.email, normalizedEmail)),
    database.delete(notificationDevices).where(eq(notificationDevices.manualEmail, normalizedEmail)),
    database.delete(feedbackSubmissions).where(eq(feedbackSubmissions.manualEmail, normalizedEmail)),
    database.delete(featureUsageEvents).where(eq(featureUsageEvents.manualEmail, normalizedEmail)),
    database.delete(subscriptionRequests).where(eq(subscriptionRequests.manualEmail, normalizedEmail)),
    database.delete(weeklyAnalyticsSnapshots).where(eq(weeklyAnalyticsSnapshots.email, normalizedEmail)),
    database.delete(weeklyReports).where(eq(weeklyReports.email, normalizedEmail)),
    database.delete(userGamification).where(eq(userGamification.email, normalizedEmail)),
    database.delete(userBadges).where(eq(userBadges.email, normalizedEmail)),
    database.delete(manualProfiles).where(eq(manualProfiles.email, normalizedEmail))
  ]);
}
async function getManualAccountDataExport(email) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for account export");
  const normalizedEmail = email.toLowerCase();
  const [profile, userTasks, userHabits, sessions, feedback, usage2, subscriptions, weeklySnapshots, reports, gamification, badges] = await Promise.all([
    database.select().from(manualProfiles).where(eq(manualProfiles.email, normalizedEmail)),
    database.select().from(tasks).where(eq(tasks.email, normalizedEmail)),
    database.select().from(habits).where(eq(habits.email, normalizedEmail)),
    database.select().from(focusSessions).where(eq(focusSessions.email, normalizedEmail)),
    database.select().from(feedbackSubmissions).where(eq(feedbackSubmissions.manualEmail, normalizedEmail)),
    database.select().from(featureUsageEvents).where(eq(featureUsageEvents.manualEmail, normalizedEmail)),
    database.select().from(subscriptionRequests).where(eq(subscriptionRequests.manualEmail, normalizedEmail)),
    database.select().from(weeklyAnalyticsSnapshots).where(eq(weeklyAnalyticsSnapshots.email, normalizedEmail)),
    database.select().from(weeklyReports).where(eq(weeklyReports.email, normalizedEmail)),
    database.select().from(userGamification).where(eq(userGamification.email, normalizedEmail)),
    database.select().from(userBadges).where(eq(userBadges.email, normalizedEmail))
  ]);
  return { profile: profile.map(({ pinHash, pinSalt, ...safe }) => safe), tasks: userTasks, habits: userHabits, focusSessions: sessions, feedback, featureUsage: usage2, subscriptions, weeklySnapshots, weeklyReports: reports, gamification, badges };
}
async function upsertNotificationDevice(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for device registration");
  await database.insert(notificationDevices).values({ ...input, lastSeenAt: /* @__PURE__ */ new Date() }).onDuplicateKeyUpdate({
    set: {
      userId: input.userId ?? null,
      manualEmail: input.manualEmail?.toLowerCase() ?? null,
      platform: input.platform,
      optedIn: input.optedIn,
      active: true,
      lastSeenAt: /* @__PURE__ */ new Date()
    }
  });
  const row = await database.select().from(notificationDevices).where(eq(notificationDevices.expoPushToken, input.expoPushToken)).limit(1);
  if (!row[0]) throw new Error("Device registration was not saved");
  return row[0];
}
async function setNotificationDeviceOptIn(expoPushToken, optedIn) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for device preferences");
  await database.update(notificationDevices).set({ optedIn, active: optedIn, lastSeenAt: /* @__PURE__ */ new Date() }).where(eq(notificationDevices.expoPushToken, expoPushToken));
}
async function listRecentSentNotificationCampaigns(limit = 5) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(notificationCampaigns).where(eq(notificationCampaigns.status, "sent")).orderBy(desc(notificationCampaigns.sentAt), desc(notificationCampaigns.id)).limit(limit);
}
async function setNotificationDeviceMutedSections(expoPushToken, mutedSections) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for device preferences");
  await database.update(notificationDevices).set({ mutedSections, lastSeenAt: /* @__PURE__ */ new Date() }).where(eq(notificationDevices.expoPushToken, expoPushToken));
}
async function listActiveNotificationDevices(audience, _recipientEmails) {
  const database = await getDb();
  if (!database) return [];
  const base = and(eq(notificationDevices.active, true), eq(notificationDevices.optedIn, true));
  const filter = audience === "manual_users" ? and(base, isNotNull(notificationDevices.manualEmail)) : audience === "oauth_users" ? and(base, isNotNull(notificationDevices.userId), isNull(notificationDevices.manualEmail)) : base;
  return database.select().from(notificationDevices).where(filter);
}
async function listActiveNotificationDevicesForManualEmail(email) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(notificationDevices).where(and(eq(notificationDevices.active, true), eq(notificationDevices.optedIn, true), eq(notificationDevices.manualEmail, email.toLowerCase())));
}
async function deactivateNotificationDevice(id) {
  const database = await getDb();
  if (!database) return;
  await database.update(notificationDevices).set({ active: false }).where(eq(notificationDevices.id, id));
}
async function createNotificationCampaign(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for notification campaigns");
  const result = await database.insert(notificationCampaigns).values(input);
  const rows = await database.select().from(notificationCampaigns).where(eq(notificationCampaigns.id, Number(result[0].insertId))).limit(1);
  if (!rows[0]) throw new Error("Campaign was not created");
  return rows[0];
}
async function getNotificationCampaign(id) {
  const database = await getDb();
  if (!database) return void 0;
  const rows = await database.select().from(notificationCampaigns).where(eq(notificationCampaigns.id, id)).limit(1);
  return rows[0] ? { ...rows[0], recipientEmails: null } : void 0;
}
async function getNotificationCampaignByTaskUid(taskUid) {
  const database = await getDb();
  if (!database) return void 0;
  const rows = await database.select().from(notificationCampaigns).where(eq(notificationCampaigns.scheduleCronTaskUid, taskUid)).limit(1);
  return rows[0];
}
async function listNotificationCampaigns(limit = 20) {
  const database = await getDb();
  if (!database) return [];
  const deliveryStats = database.select({
    campaignId: notificationCampaignDeliveries.campaignId,
    // Drizzle needs an explicit alias on raw SQL fields before a subquery can be referenced.
    recipients: sql`sum(case when ${notificationCampaignDeliveries.status} = 'accepted' then 1 else 0 end)`.as("recipients"),
    linkClicks: sql`sum(case when ${notificationCampaignDeliveries.linkClickedAt} is not null then 1 else 0 end)`.as("linkClicks")
  }).from(notificationCampaignDeliveries).groupBy(notificationCampaignDeliveries.campaignId).as("campaign_delivery_stats");
  const rows = await database.select({
    id: notificationCampaigns.id,
    createdByUserId: notificationCampaigns.createdByUserId,
    title: notificationCampaigns.title,
    body: notificationCampaigns.body,
    destinationUrl: notificationCampaigns.destinationUrl,
    category: notificationCampaigns.category,
    section: notificationCampaigns.section,
    targetScreen: notificationCampaigns.targetScreen,
    audience: notificationCampaigns.audience,
    status: notificationCampaigns.status,
    scheduledAt: notificationCampaigns.scheduledAt,
    scheduleCronTaskUid: notificationCampaigns.scheduleCronTaskUid,
    sentAt: notificationCampaigns.sentAt,
    createdAt: notificationCampaigns.createdAt,
    updatedAt: notificationCampaigns.updatedAt,
    recipients: sql`coalesce(${deliveryStats.recipients}, 0)`,
    linkClicks: sql`coalesce(${deliveryStats.linkClicks}, 0)`
  }).from(notificationCampaigns).leftJoin(deliveryStats, eq(deliveryStats.campaignId, notificationCampaigns.id)).orderBy(desc(notificationCampaigns.createdAt)).limit(limit);
  return rows.map((row) => ({ ...row, recipientEmails: null, recipients: Number(row.recipients), linkClicks: Number(row.linkClicks) }));
}
async function updateNotificationCampaign(id, values) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for notification campaigns");
  await database.update(notificationCampaigns).set(values).where(eq(notificationCampaigns.id, id));
}
async function createNotificationCampaignDelivery(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for notification campaigns");
  await database.insert(notificationCampaignDeliveries).values(input).onDuplicateKeyUpdate({
    set: { expoTicketId: input.expoTicketId ?? null, linkClickToken: input.linkClickToken ?? null, status: input.status, error: input.error ?? null }
  });
}
async function recordNotificationCampaignLinkClick(campaignId, linkClickToken) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for campaign click tracking");
  const result = await database.update(notificationCampaignDeliveries).set({ linkClickedAt: /* @__PURE__ */ new Date() }).where(and(
    eq(notificationCampaignDeliveries.campaignId, campaignId),
    eq(notificationCampaignDeliveries.linkClickToken, linkClickToken),
    eq(notificationCampaignDeliveries.status, "accepted"),
    isNull(notificationCampaignDeliveries.linkClickedAt)
  ));
  return { recorded: Number(result[0].affectedRows ?? 0) > 0 };
}
async function createInAppAdvertisement(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for in-app advertisements");
  const result = await database.insert(inAppAdvertisements).values(input);
  const rows = await database.select().from(inAppAdvertisements).where(eq(inAppAdvertisements.id, Number(result[0].insertId))).limit(1);
  if (!rows[0]) throw new Error("In-app advertisement was not created");
  return rows[0];
}
async function listInAppAdvertisements(limit = 30) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(inAppAdvertisements).orderBy(desc(inAppAdvertisements.createdAt)).limit(limit);
}
async function listActiveInAppAdvertisements(placement) {
  const database = await getDb();
  if (!database) return [];
  const now = /* @__PURE__ */ new Date();
  return database.select().from(inAppAdvertisements).where(and(
    eq(inAppAdvertisements.active, true),
    eq(inAppAdvertisements.placement, placement),
    or(isNull(inAppAdvertisements.startsAt), lte(inAppAdvertisements.startsAt, now)),
    or(isNull(inAppAdvertisements.endsAt), gte(inAppAdvertisements.endsAt, now))
  )).orderBy(desc(inAppAdvertisements.createdAt)).limit(3);
}
async function setInAppAdvertisementActive(id, active) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for in-app advertisements");
  await database.update(inAppAdvertisements).set({ active }).where(eq(inAppAdvertisements.id, id));
}
async function createFeedbackSubmission(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for feedback");
  const result = await database.insert(feedbackSubmissions).values({ ...input, manualEmail: input.manualEmail?.toLowerCase() ?? null });
  const rows = await database.select().from(feedbackSubmissions).where(eq(feedbackSubmissions.id, Number(result[0].insertId))).limit(1);
  if (!rows[0]) throw new Error("Feedback submission was not created");
  return rows[0];
}
async function listFeedbackSubmissions(limit = 50) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(feedbackSubmissions).orderBy(desc(feedbackSubmissions.createdAt)).limit(limit);
}
async function updateFeedbackStatus(id, status) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for feedback");
  await database.update(feedbackSubmissions).set({ status, reviewedAt: status === "new" ? null : /* @__PURE__ */ new Date() }).where(eq(feedbackSubmissions.id, id));
}
async function createSupportLink(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for support links");
  const result = await database.insert(supportLinks).values(input);
  const rows = await database.select().from(supportLinks).where(eq(supportLinks.id, Number(result[0].insertId))).limit(1);
  if (!rows[0]) throw new Error("Support link was not created");
  return rows[0];
}
async function updateSupportLink(id, input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for support links");
  await database.update(supportLinks).set({ ...input, updatedAt: /* @__PURE__ */ new Date() }).where(eq(supportLinks.id, id));
  const rows = await database.select().from(supportLinks).where(eq(supportLinks.id, id)).limit(1);
  if (!rows[0]) throw new Error("Support link was not found");
  return rows[0];
}
async function deleteSupportLink(id) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for support links");
  const existing = await database.select().from(supportLinks).where(eq(supportLinks.id, id)).limit(1);
  if (!existing[0]) throw new Error("Support link was not found");
  await database.delete(supportLinks).where(eq(supportLinks.id, id));
  return existing[0];
}
async function listActiveSupportLinks() {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(supportLinks).where(eq(supportLinks.active, true)).orderBy(desc(supportLinks.createdAt));
}
async function listSupportLinksForAdmin() {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(supportLinks).orderBy(desc(supportLinks.createdAt));
}
async function recordFeatureUsage(input) {
  const database = await getDb();
  if (!database) return;
  await database.insert(featureUsageEvents).values({ userId: input.userId ?? null, manualEmail: input.manualEmail?.toLowerCase() ?? null, feature: input.feature });
}
async function createSubscriptionRequest(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for subscription requests");
  const result = await database.insert(subscriptionRequests).values({ ...input, manualEmail: input.manualEmail.toLowerCase() });
  const rows = await database.select().from(subscriptionRequests).where(eq(subscriptionRequests.id, Number(result[0].insertId))).limit(1);
  if (!rows[0]) throw new Error("Subscription request was not created");
  return rows[0];
}
async function getSubscriptionRequest(id) {
  const database = await getDb();
  if (!database) return void 0;
  const rows = await database.select().from(subscriptionRequests).where(eq(subscriptionRequests.id, id)).limit(1);
  return rows[0];
}
async function listSubscriptionRequests(limit = 50) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(subscriptionRequests).orderBy(desc(subscriptionRequests.createdAt)).limit(limit);
}
async function listSubscriptionsForEmail(email) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(subscriptionRequests).where(eq(subscriptionRequests.manualEmail, email.toLowerCase())).orderBy(desc(subscriptionRequests.createdAt));
}
async function getEffectiveSubscriptionForEmail(email) {
  const requests = await listSubscriptionsForEmail(email);
  const approved = requests.filter((request) => request.status === "approved");
  const lifetime = approved.find((request) => request.plan === "lifetime");
  if (lifetime) return { tier: "lifetime", expiresAt: null, request: lifetime };
  const now = Date.now();
  const active = approved.find((request) => request.entitlementExpiresAt && request.entitlementExpiresAt.getTime() > now);
  if (!active) return { tier: "free", expiresAt: null, request: null };
  return { tier: active.plan === "pro_annual" ? "pro_annual" : "pro_monthly", expiresAt: active.entitlementExpiresAt?.toISOString() ?? null, request: active };
}
async function reviewSubscriptionRequest(id, decision, reviewerId, reviewNote) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for subscription review");
  const request = await getSubscriptionRequest(id);
  if (!request || request.status !== "pending") throw new Error("Subscription request is unavailable for review");
  const now = /* @__PURE__ */ new Date();
  const entitlementDays = request.plan === "pro_annual" ? 365 : request.plan === "pro" || request.plan === "pro_monthly" ? 30 : null;
  const entitlementExpiresAt = decision === "approved" && entitlementDays ? new Date(now.getTime() + entitlementDays * 24 * 60 * 60 * 1e3) : null;
  await database.update(subscriptionRequests).set({ status: decision, reviewedByUserId: reviewerId, reviewNote: reviewNote?.trim() || null, reviewedAt: now, activatedAt: decision === "approved" ? now : null, entitlementExpiresAt }).where(eq(subscriptionRequests.id, id));
  return { ...request, status: decision, reviewedByUserId: reviewerId, reviewNote: reviewNote?.trim() || null, reviewedAt: now, activatedAt: decision === "approved" ? now : null, entitlementExpiresAt };
}
async function createBugReport(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for reports");
  const result = await database.insert(bugReports).values({ ...input, email: input.email?.toLowerCase() ?? null });
  const rows = await database.select().from(bugReports).where(eq(bugReports.id, Number(result[0].insertId))).limit(1);
  if (!rows[0]) throw new Error("The report was not stored");
  return rows[0];
}
async function listBugReportsForEmail(email, limit = 30) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(bugReports).where(eq(bugReports.email, email.toLowerCase())).orderBy(desc(bugReports.createdAt)).limit(limit);
}
async function listBugReports(limit = 100) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(bugReports).orderBy(desc(bugReports.createdAt)).limit(limit);
}
async function updateBugReportStatus(id, status, adminNote) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for reports");
  await database.update(bugReports).set({ status, adminNote: adminNote ?? null, reviewedAt: status === "new" ? null : /* @__PURE__ */ new Date() }).where(eq(bugReports.id, id));
}
async function getBackupOverview() {
  const database = await getDb();
  if (!database) return { available: false };
  const [row] = await database.select({
    accounts: count(),
    lastBackupAt: sql`max(${userData.updatedAt})`,
    totalBytes: sql`coalesce(sum(length(${userData.payload})), 0)`,
    averageBytes: sql`coalesce(avg(length(${userData.payload})), 0)`,
    largestBytes: sql`coalesce(max(length(${userData.payload})), 0)`,
    newestAccounts: sql`coalesce(sum(case when ${userData.updatedAt} >= (now() - interval 7 day) then 1 else 0 end), 0)`
  }).from(userData);
  return {
    available: true,
    accounts: Number(row?.accounts ?? 0),
    lastBackupAt: row?.lastBackupAt ? new Date(row.lastBackupAt).toISOString() : null,
    totalBytes: Number(row?.totalBytes ?? 0),
    averageBytes: Math.round(Number(row?.averageBytes ?? 0)),
    largestBytes: Number(row?.largestBytes ?? 0),
    activeLastWeek: Number(row?.newestAccounts ?? 0)
  };
}
async function getAdministratorDashboardMetrics() {
  const database = await getDb();
  if (!database) return { manualUsers: 0, oauthUsers: 0, pendingFeedback: 0, pendingSubscriptions: 0, topFeatures: [] };
  const [[manual], [oauth], [feedback], [subscriptions], features] = await Promise.all([
    database.select({ total: count() }).from(manualProfiles),
    database.select({ total: count() }).from(users),
    database.select({ total: count() }).from(feedbackSubmissions).where(eq(feedbackSubmissions.status, "new")),
    database.select({ total: count() }).from(subscriptionRequests).where(eq(subscriptionRequests.status, "pending")),
    database.select({ feature: featureUsageEvents.feature, total: sql`count(*)` }).from(featureUsageEvents).groupBy(featureUsageEvents.feature).orderBy(desc(sql`count(*)`)).limit(6)
  ]);
  return { manualUsers: Number(manual?.total ?? 0), oauthUsers: Number(oauth?.total ?? 0), pendingFeedback: Number(feedback?.total ?? 0), pendingSubscriptions: Number(subscriptions?.total ?? 0), topFeatures: features.map((row) => ({ feature: row.feature, total: Number(row.total) })) };
}
async function upsertWeeklyAnalyticsSnapshot(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for weekly analytics");
  const email = input.email.toLowerCase();
  await database.insert(weeklyAnalyticsSnapshots).values({ email, persona: input.persona, payload: input.payload }).onDuplicateKeyUpdate({ set: { persona: input.persona, payload: input.payload, updatedAt: /* @__PURE__ */ new Date() } });
}
async function listWeeklyAnalyticsSnapshots() {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(weeklyAnalyticsSnapshots);
}
async function createWeeklyReport(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for weekly reports");
  const result = await database.insert(weeklyReports).values({ ...input, email: input.email.toLowerCase() });
  const rows = await database.select().from(weeklyReports).where(eq(weeklyReports.id, Number(result[0].insertId))).limit(1);
  if (!rows[0]) throw new Error("Weekly report was not created");
  return rows[0];
}
async function getLatestWeeklyReport(email) {
  const database = await getDb();
  if (!database) return void 0;
  const rows = await database.select().from(weeklyReports).where(eq(weeklyReports.email, email.toLowerCase())).orderBy(desc(weeklyReports.createdAt)).limit(1);
  return rows[0];
}
async function upsertGamification(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for gamification");
  const email = input.email.toLowerCase();
  await database.insert(userGamification).values({ email, xpPoints: input.xpPoints, level: input.level, completedTasks: input.completedTasks, habitDays: input.habitDays, financeDays: input.financeDays }).onDuplicateKeyUpdate({ set: { xpPoints: input.xpPoints, level: input.level, completedTasks: input.completedTasks, habitDays: input.habitDays, financeDays: input.financeDays, updatedAt: /* @__PURE__ */ new Date() } });
  for (const badge of input.badges) await database.insert(userBadges).values({ email, badge }).onDuplicateKeyUpdate({ set: { badge } });
}
async function getGamification(email) {
  const database = await getDb();
  if (!database) return { xpPoints: 0, level: 1, completedTasks: 0, habitDays: 0, financeDays: 0, badges: [] };
  const [state] = await database.select().from(userGamification).where(eq(userGamification.email, email.toLowerCase())).limit(1);
  const badges = await database.select().from(userBadges).where(eq(userBadges.email, email.toLowerCase()));
  return { xpPoints: state?.xpPoints ?? 0, level: state?.level ?? 1, completedTasks: state?.completedTasks ?? 0, habitDays: state?.habitDays ?? 0, financeDays: state?.financeDays ?? 0, badges: badges.map((item) => item.badge) };
}
async function upsertBehavioralState(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for behavioral state");
  const email = input.email.toLowerCase();
  for (const task of input.tasks) {
    const values = { id: task.id, email, title: task.title, detail: task.detail || null, energy: task.energy, priority: task.priority, done: task.done, reschedules: task.reschedules, scheduledAt: task.scheduledAt ? new Date(task.scheduledAt) : null, ifThenPlan: task.ifThenPlan ? JSON.stringify(task.ifThenPlan) : null, energyImpact: task.energyImpact ?? null, isMicroGoal: Boolean(task.isMicroGoal), estimatedPomodoros: Math.max(1, task.estimatedPomodoros ?? 1), completedPomodoros: Math.max(0, task.completedPomodoros ?? 0), project: task.project?.trim() || null, tags: task.tags?.length ? JSON.stringify(task.tags) : null };
    await database.insert(tasks).values(values).onDuplicateKeyUpdate({ set: { ...values, updatedAt: /* @__PURE__ */ new Date() } });
  }
  for (const habit of input.habits) {
    const values = { id: habit.id, email, title: habit.title, detail: habit.detail || null, frequency: habit.frequency, reminderTimes: JSON.stringify(habit.reminderTimes), streak: habit.streak, ifThenPlan: habit.ifThenPlan ? JSON.stringify(habit.ifThenPlan) : null, isMicroGoal: Boolean(habit.isMicroGoal) };
    await database.insert(habits).values(values).onDuplicateKeyUpdate({ set: { ...values, updatedAt: /* @__PURE__ */ new Date() } });
  }
}
async function getBehavioralState(email) {
  const database = await getDb();
  if (!database) return { tasks: [], habits: [] };
  const normalized = email.toLowerCase();
  const [storedTasks, storedHabits] = await Promise.all([
    database.select().from(tasks).where(eq(tasks.email, normalized)).orderBy(desc(tasks.updatedAt)),
    database.select().from(habits).where(eq(habits.email, normalized)).orderBy(desc(habits.updatedAt))
  ]);
  return { tasks: storedTasks, habits: storedHabits };
}
async function recordFocusSession(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for focus sessions");
  await database.insert(focusSessions).values({ email: input.email.toLowerCase(), taskId: input.taskId, sessionIndex: input.sessionIndex, durationMinutes: input.durationMinutes ?? 25, project: input.project?.trim() || null, tags: input.tags?.length ? JSON.stringify(input.tags) : null });
}
async function getFocusTimeSummary(email) {
  const database = await getDb();
  if (!database) return { totalMinutes: 0, projects: [], tags: [] };
  const rows = await database.select({ project: focusSessions.project, tags: focusSessions.tags, durationMinutes: focusSessions.durationMinutes }).from(focusSessions).where(eq(focusSessions.email, email.toLowerCase())).orderBy(desc(focusSessions.completedAt)).limit(500);
  const projects = /* @__PURE__ */ new Map();
  const tags = /* @__PURE__ */ new Map();
  let totalMinutes = 0;
  rows.forEach((row) => {
    const minutes = Math.max(0, row.durationMinutes);
    totalMinutes += minutes;
    const project = row.project?.trim();
    if (project) {
      const current = projects.get(project) ?? { minutes: 0, sessions: 0 };
      projects.set(project, { minutes: current.minutes + minutes, sessions: current.sessions + 1 });
    }
    try {
      const parsed = row.tags ? JSON.parse(row.tags) : [];
      if (Array.isArray(parsed)) parsed.filter((tag) => typeof tag === "string" && tag.trim().length > 0).forEach((tag) => {
        const name = tag.trim();
        const current = tags.get(name) ?? { minutes: 0, sessions: 0 };
        tags.set(name, { minutes: current.minutes + minutes, sessions: current.sessions + 1 });
      });
    } catch {
    }
  });
  const toEntries = (source) => [...source.entries()].map(([name, value]) => ({ name, ...value })).sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));
  return { totalMinutes, projects: toEntries(projects), tags: toEntries(tags) };
}
async function getPrimaryAiProviderSecret() {
  return null;
}
async function getUserAccessControl(email) {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return { blocked: false, blockReason: null };
  try {
    const db = await getDb();
    if (!db) return { blocked: false, blockReason: null };
    const rows = await db.select().from(accountRestrictions).where(eq(accountRestrictions.email, normalized)).limit(1);
    const row = rows[0];
    if (!row) return { blocked: false, blockReason: null };
    return { blocked: Boolean(row.blocked), blockReason: row.reason ?? null };
  } catch (error) {
    console.warn("[Access] Account restriction lookup unavailable", error);
    return { blocked: false, blockReason: null };
  }
}
async function listAccountRestrictions() {
  try {
    const db = await getDb();
    if (!db) return [];
    const rows = await db.select().from(accountRestrictions);
    return rows.map((row) => ({ email: row.email, blocked: Boolean(row.blocked), reason: row.reason ?? null }));
  } catch (error) {
    console.warn("[Access] Account restriction list unavailable", error);
    return [];
  }
}
async function setAccountRestriction(input) {
  const db = await getDb();
  if (!db) throw new Error("Database not available for account restrictions");
  const email = input.email.trim().toLowerCase();
  await db.insert(accountRestrictions).values({ email, blocked: input.blocked, reason: input.reason ?? null, updatedBy: input.updatedBy ?? null }).onDuplicateKeyUpdate({ set: { blocked: input.blocked, reason: input.reason ?? null, updatedBy: input.updatedBy ?? null } });
  return { email, blocked: input.blocked };
}
async function getUserDataSnapshot(email) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for user data sync");
  const normalized = email.toLowerCase();
  const rows = await database.select().from(userData).where(eq(userData.email, normalized)).limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    email: row.email,
    payload: row.payload,
    revision: row.revision,
    clientUpdatedAt: row.clientUpdatedAt ?? null,
    updatedAt: row.updatedAt
  };
}
async function putUserDataSnapshot(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for user data sync");
  const email = input.email.toLowerCase();
  return database.transaction(async (tx) => {
    const [existing] = await tx.select().from(userData).where(eq(userData.email, email)).limit(1).for("update");
    if ((existing?.revision ?? 0) !== input.expectedRevision) return { status: "conflict" };
    let payload = input.payload;
    if (input.restoreId !== void 0) {
      const [backup] = await tx.select({ payload: userDataBackups.payload }).from(userDataBackups).where(and(eq(userDataBackups.id, input.restoreId), eq(userDataBackups.email, email))).limit(1);
      if (!backup) return { status: "missing" };
      payload = backup.payload;
    }
    if (!payload || !validateLifeSnapshot(payload)) return { status: "invalid" };
    if (existing?.payload === payload && !input.checkpoint) return { status: "stored", revision: existing.revision, payload };
    if (existing && input.checkpoint && input.restoreId === void 0 && existing.payload === payload) {
      const [latest] = await tx.select({ payload: userDataBackups.payload, ageMs: sql`TIMESTAMPDIFF(MICROSECOND, ${userDataBackups.createdAt}, CURRENT_TIMESTAMP(6)) / 1000`.mapWith(Number) }).from(userDataBackups).where(eq(userDataBackups.email, email)).orderBy(desc(userDataBackups.id)).limit(1);
      const age = latest?.ageMs ?? Infinity;
      if (latest?.payload === payload && age >= 0 && age < 6e4) {
        return { status: "stored", revision: existing.revision, payload, recent: true };
      }
    }
    const revision = input.expectedRevision + 1;
    if (existing) {
      await tx.insert(userDataBackups).values({ email, payload: existing.payload, revision: existing.revision, clientUpdatedAt: existing.clientUpdatedAt, reason: input.restoreId === void 0 ? "replace" : "before_restore" });
      const [updated] = await tx.update(userData).set({ payload, revision, deviceId: null, clientUpdatedAt: /* @__PURE__ */ new Date() }).where(and(eq(userData.email, email), eq(userData.revision, input.expectedRevision)));
      if (updated.affectedRows !== 1) throw new Error("SNAPSHOT_CONFLICT");
      const oldestToKeep = revision - 50;
      if (oldestToKeep > 0) await tx.delete(userDataBackups).where(and(eq(userDataBackups.email, email), lte(userDataBackups.revision, oldestToKeep - 1)));
    } else {
      await tx.insert(userData).values({ email, payload, revision, clientUpdatedAt: /* @__PURE__ */ new Date() });
    }
    return { status: "stored", revision, payload };
  }).catch((error) => {
    const code = error?.cause?.code ?? error?.code;
    if (error instanceof Error && error.message === "SNAPSHOT_CONFLICT" || code === "ER_DUP_ENTRY" || code === "ER_LOCK_DEADLOCK" || code === "ER_LOCK_WAIT_TIMEOUT") return { status: "conflict" };
    throw error;
  });
}
async function listUserDataBackups(email) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for user data sync");
  return database.select({ id: userDataBackups.id, revision: userDataBackups.revision, createdAt: userDataBackups.createdAt, byteSize: sql`OCTET_LENGTH(${userDataBackups.payload})`.mapWith(Number) }).from(userDataBackups).where(eq(userDataBackups.email, email.toLowerCase())).orderBy(desc(userDataBackups.id)).limit(50);
}
async function listPromoCodes(limit = 60) {
  const database = await getDb();
  if (!database) return [];
  const rows = await database.select({ id: promoCodes.id, code: promoCodes.code, discountType: promoCodes.discountType, discountValue: promoCodes.discountValue, maxUses: promoCodes.maxUses, expiresAt: promoCodes.expiresAt, active: promoCodes.active, createdAt: promoCodes.createdAt, uses: sql`count(${promoRedemptions.id})` }).from(promoCodes).leftJoin(promoRedemptions, eq(promoRedemptions.promoCodeId, promoCodes.id)).groupBy(promoCodes.id).orderBy(desc(promoCodes.createdAt)).limit(limit);
  return rows.map((row) => ({ ...row, uses: Number(row.uses ?? 0) }));
}
async function createPromoCode(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for promo codes");
  const existing = await database.select({ id: promoCodes.id }).from(promoCodes).where(eq(promoCodes.code, input.code)).limit(1);
  if (existing[0]) throw new Error("\u0627\u0644\u0643\u0648\u062F \u0645\u0648\u062C\u0648\u062F \u0628\u0627\u0644\u0641\u0639\u0644. \u0627\u062E\u062A\u0627\u0631 \u0643\u0648\u062F \u062A\u0627\u0646\u064A.");
  const result = await database.insert(promoCodes).values({ code: input.code, discountType: input.discountType, discountValue: input.discountValue, maxUses: input.maxUses, expiresAt: input.expiresAt, createdByUserId: input.createdByUserId ?? null });
  const rows = await database.select().from(promoCodes).where(eq(promoCodes.id, Number(result[0].insertId))).limit(1);
  if (!rows[0]) throw new Error("Promo code was not created");
  return rows[0];
}
async function setPromoCodeActive(id, active) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for promo codes");
  await database.update(promoCodes).set({ active }).where(eq(promoCodes.id, id));
  const rows = await database.select().from(promoCodes).where(eq(promoCodes.id, id)).limit(1);
  if (!rows[0]) throw new Error("Promo code not found");
  return rows[0];
}
async function findPromoCodeByCode(code) {
  const database = await getDb();
  if (!database) return void 0;
  const rows = await database.select().from(promoCodes).where(eq(promoCodes.code, code)).limit(1);
  return rows[0];
}
async function countPromoRedemptions(promoCodeId) {
  const database = await getDb();
  if (!database) return 0;
  const [row] = await database.select({ total: count() }).from(promoRedemptions).where(eq(promoRedemptions.promoCodeId, promoCodeId));
  return Number(row?.total ?? 0);
}
async function recordPromoRedemption(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for promo codes");
  await database.insert(promoRedemptions).values({ promoCodeId: input.promoCodeId, email: input.email.toLowerCase(), subscriptionRequestId: input.subscriptionRequestId ?? null, discountEgp: input.discountEgp });
}
async function listPromoRedemptions(limit = 50) {
  const database = await getDb();
  if (!database) return [];
  return database.select({ id: promoRedemptions.id, code: promoCodes.code, email: promoRedemptions.email, discountEgp: promoRedemptions.discountEgp, subscriptionRequestId: promoRedemptions.subscriptionRequestId, createdAt: promoRedemptions.createdAt }).from(promoRedemptions).leftJoin(promoCodes, eq(promoCodes.id, promoRedemptions.promoCodeId)).orderBy(desc(promoRedemptions.createdAt)).limit(limit);
}
async function listSubscriptionGrants(limit = 100) {
  const database = await getDb();
  if (!database) return [];
  return database.select().from(subscriptionGrants).orderBy(desc(subscriptionGrants.createdAt)).limit(limit);
}
async function createSubscriptionGrant(input) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for subscription grants");
  const email = input.email.trim().toLowerCase();
  const open = await database.select().from(subscriptionGrants).where(and(eq(subscriptionGrants.email, email), isNull(subscriptionGrants.revokedAt))).orderBy(desc(subscriptionGrants.createdAt)).limit(1);
  const current = open[0];
  if (current && (!current.expiresAt || current.expiresAt.getTime() > Date.now())) throw new Error("\u0627\u0644\u0639\u0636\u0648 \u0639\u0646\u062F\u0647 \u0627\u0634\u062A\u0631\u0627\u0643 \u0627\u0633\u062A\u062B\u0646\u0627\u0626\u064A \u0633\u0627\u0631\u064A. \u0623\u0644\u063A\u064A\u0647 \u0627\u0644\u0623\u0648\u0644 \u0644\u0648 \u0639\u0627\u064A\u0632 \u062A\u063A\u064A\u0651\u0631\u0647.");
  const result = await database.insert(subscriptionGrants).values({ email, tier: input.tier, durationDays: input.durationDays, expiresAt: input.expiresAt, reason: input.reason, grantedByUserId: input.grantedByUserId ?? null });
  const rows = await database.select().from(subscriptionGrants).where(eq(subscriptionGrants.id, Number(result[0].insertId))).limit(1);
  if (!rows[0]) throw new Error("Subscription grant was not created");
  return rows[0];
}
async function revokeSubscriptionGrant(id, adminUserId) {
  const database = await getDb();
  if (!database) throw new Error("Database not available for subscription grants");
  const rows = await database.select().from(subscriptionGrants).where(eq(subscriptionGrants.id, id)).limit(1);
  const grant = rows[0];
  if (!grant) throw new Error("\u0627\u0644\u0645\u0646\u062D \u0645\u0634 \u0645\u0648\u062C\u0648\u062F.");
  if (grant.revokedAt) return grant;
  const now = /* @__PURE__ */ new Date();
  await database.update(subscriptionGrants).set({ revokedAt: now, revokedByUserId: adminUserId }).where(eq(subscriptionGrants.id, id));
  return { ...grant, revokedAt: now, revokedByUserId: adminUserId };
}
async function getActiveSubscriptionGrant(email, now = /* @__PURE__ */ new Date()) {
  const database = await getDb();
  if (!database) return void 0;
  const rows = await database.select().from(subscriptionGrants).where(and(eq(subscriptionGrants.email, email.toLowerCase()), isNull(subscriptionGrants.revokedAt))).orderBy(desc(subscriptionGrants.createdAt)).limit(10);
  return rows.find((row) => !row.expiresAt || row.expiresAt.getTime() > now.getTime());
}
async function listKnownMembers(limit = 400) {
  const database = await getDb();
  if (!database) return [];
  const [accountRows, profileRows, dataRows] = await Promise.all([
    database.select({ email: users.email, name: users.name }).from(users).limit(limit),
    database.select({ email: manualProfiles.email, name: manualProfiles.fullName }).from(manualProfiles).limit(limit),
    database.select({ email: userData.email }).from(userData).limit(limit)
  ]);
  const byEmail = /* @__PURE__ */ new Map();
  for (const row of [...profileRows, ...accountRows, ...dataRows]) {
    const email = row.email?.trim().toLowerCase();
    if (!email || !email.includes("@")) continue;
    const name = "name" in row && row.name ? String(row.name).trim() : "";
    const current = byEmail.get(email);
    if (!current || name && current === email) byEmail.set(email, name || current || email);
  }
  return [...byEmail.entries()].map(([email, name]) => ({ email, name })).sort((a, b) => a.name.localeCompare(b.name, "ar"));
}

// server/_core/cookies.ts
var LOCAL_HOSTS = /* @__PURE__ */ new Set(["localhost", "127.0.0.1", "::1"]);
function isIpAddress(host) {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true;
  return host.includes(":");
}
function isSecureRequest(req) {
  if (req.protocol === "https") return true;
  const forwardedProto = req.headers["x-forwarded-proto"];
  if (!forwardedProto) return false;
  const protoList = Array.isArray(forwardedProto) ? forwardedProto : forwardedProto.split(",");
  return protoList.some((proto) => proto.trim().toLowerCase() === "https");
}
function getParentDomain(hostname) {
  if (LOCAL_HOSTS.has(hostname) || isIpAddress(hostname)) {
    return void 0;
  }
  const parts = hostname.split(".");
  if (parts.length < 3) {
    return void 0;
  }
  return "." + parts.slice(-2).join(".");
}
function getSessionCookieOptions(req) {
  const hostname = req.hostname;
  const domain = getParentDomain(hostname);
  return {
    domain,
    httpOnly: true,
    path: "/",
    sameSite: "none",
    secure: isSecureRequest(req)
  };
}

// shared/_core/errors.ts
var HttpError = class extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.name = "HttpError";
  }
};
var ForbiddenError = (msg) => new HttpError(403, msg);

// server/_core/sdk.ts
import axios from "axios";
import { parse as parseCookieHeader } from "cookie";
import { SignJWT, jwtVerify } from "jose";
var isNonEmptyString = (value) => typeof value === "string" && value.length > 0;
var EXCHANGE_TOKEN_PATH = `/webdev.v1.WebDevAuthPublicService/ExchangeToken`;
var GET_USER_INFO_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfo`;
var GET_USER_INFO_WITH_JWT_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfoWithJwt`;
var OAuthService = class {
  constructor(client) {
    this.client = client;
    console.log("[OAuth] Initialized with baseURL:", ENV.oAuthServerUrl);
    if (!ENV.oAuthServerUrl) {
      console.error(
        "[OAuth] ERROR: OAUTH_SERVER_URL is not configured! Set OAUTH_SERVER_URL environment variable."
      );
    }
  }
  decodeState(state) {
    const redirectUri = atob(state);
    return redirectUri;
  }
  async getTokenByCode(code, state) {
    const payload = {
      clientId: ENV.appId,
      grantType: "authorization_code",
      code,
      redirectUri: this.decodeState(state)
    };
    const { data } = await this.client.post(EXCHANGE_TOKEN_PATH, payload);
    return data;
  }
  async getUserInfoByToken(token) {
    const { data } = await this.client.post(GET_USER_INFO_PATH, {
      accessToken: token.accessToken
    });
    return data;
  }
};
var createOAuthHttpClient = () => axios.create({
  baseURL: ENV.oAuthServerUrl,
  timeout: AXIOS_TIMEOUT_MS
});
var SDKServer = class {
  client;
  oauthService;
  constructor(client = createOAuthHttpClient()) {
    this.client = client;
    this.oauthService = new OAuthService(this.client);
  }
  deriveLoginMethod(platforms, fallback) {
    if (fallback && fallback.length > 0) return fallback;
    if (!Array.isArray(platforms) || platforms.length === 0) return null;
    const set = new Set(platforms.filter((p) => typeof p === "string"));
    if (set.has("REGISTERED_PLATFORM_EMAIL")) return "email";
    if (set.has("REGISTERED_PLATFORM_GOOGLE")) return "google";
    if (set.has("REGISTERED_PLATFORM_APPLE")) return "apple";
    if (set.has("REGISTERED_PLATFORM_MICROSOFT") || set.has("REGISTERED_PLATFORM_AZURE"))
      return "microsoft";
    if (set.has("REGISTERED_PLATFORM_GITHUB")) return "github";
    const first = Array.from(set)[0];
    return first ? first.toLowerCase() : null;
  }
  /**
   * Exchange OAuth authorization code for access token
   * @example
   * const tokenResponse = await sdk.exchangeCodeForToken(code, state);
   */
  async exchangeCodeForToken(code, state) {
    return this.oauthService.getTokenByCode(code, state);
  }
  /**
   * Get user information using access token
   * @example
   * const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
   */
  async getUserInfo(accessToken) {
    const data = await this.oauthService.getUserInfoByToken({
      accessToken
    });
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  parseCookies(cookieHeader) {
    if (!cookieHeader) {
      return /* @__PURE__ */ new Map();
    }
    const parsed = parseCookieHeader(cookieHeader);
    return new Map(Object.entries(parsed));
  }
  getSessionSecret() {
    const secret = ENV.cookieSecret;
    return new TextEncoder().encode(secret);
  }
  /**
   * Create a session token for a Manus user openId
   * @example
   * const sessionToken = await sdk.createSessionToken(userInfo.openId);
   */
  async createSessionToken(openId, options = {}) {
    return this.signSession(
      {
        openId,
        appId: ENV.appId,
        name: options.name || ""
      },
      options
    );
  }
  async signSession(payload, options = {}) {
    const issuedAt = Date.now();
    const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
    const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1e3);
    const secretKey = this.getSessionSecret();
    return new SignJWT({
      openId: payload.openId,
      appId: payload.appId,
      name: payload.name
    }).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setExpirationTime(expirationSeconds).sign(secretKey);
  }
  async verifySession(cookieValue) {
    if (!cookieValue) {
      console.warn("[Auth] Missing session cookie");
      return null;
    }
    try {
      const secretKey = this.getSessionSecret();
      const { payload } = await jwtVerify(cookieValue, secretKey, {
        algorithms: ["HS256"]
      });
      const { openId, appId, name } = payload;
      if (!isNonEmptyString(openId) || !isNonEmptyString(appId) || !isNonEmptyString(name)) {
        console.warn("[Auth] Session payload missing required fields");
        return null;
      }
      return {
        openId,
        appId,
        name
      };
    } catch (error) {
      console.warn("[Auth] Session verification failed", String(error));
      return null;
    }
  }
  async getUserInfoWithJwt(jwtToken) {
    const payload = {
      jwtToken,
      projectId: ENV.appId
    };
    const { data } = await this.client.post(
      GET_USER_INFO_WITH_JWT_PATH,
      payload
    );
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  async authenticateRequest(req) {
    const authHeader = req.headers.authorization || req.headers.Authorization;
    let token;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      token = authHeader.slice("Bearer ".length).trim();
    }
    const cookies = this.parseCookies(req.headers.cookie);
    const sessionCookie = token || cookies.get(COOKIE_NAME);
    const session = await this.verifySession(sessionCookie);
    if (!session) {
      throw ForbiddenError("Invalid session cookie");
    }
    if (session.openId.startsWith(CRON_OPEN_ID_PREFIX)) {
      const userInfo = await this.getUserInfoWithJwt(sessionCookie ?? "");
      const taskUid = userInfo.taskUid ?? null;
      if (!taskUid) {
        throw ForbiddenError("Cron session missing task_uid");
      }
      return buildCronUser(userInfo);
    }
    const sessionUserId = session.openId;
    const signedInAt = /* @__PURE__ */ new Date();
    let user = await getUserByOpenId(sessionUserId);
    if (!user) {
      try {
        const userInfo = await this.getUserInfoWithJwt(sessionCookie ?? "");
        await upsertUser({
          openId: userInfo.openId,
          name: userInfo.name || null,
          email: userInfo.email ?? null,
          loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
          lastSignedIn: signedInAt
        });
        user = await getUserByOpenId(userInfo.openId);
      } catch (error) {
        console.error("[Auth] Failed to sync user from OAuth:", error);
        throw ForbiddenError("Failed to sync user info");
      }
    }
    if (!user) {
      throw ForbiddenError("User not found");
    }
    await upsertUser({
      openId: user.openId,
      lastSignedIn: signedInAt
    });
    return user;
  }
};
var CRON_OPEN_ID_PREFIX = "cron_";
function buildCronUser(userInfo) {
  const now = /* @__PURE__ */ new Date();
  return {
    id: -1,
    openId: userInfo.openId,
    name: userInfo.name || "Manus Scheduled Task",
    email: null,
    loginMethod: null,
    role: "user",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
    taskUid: userInfo.taskUid ?? void 0,
    isCron: true
  };
}
var sdk = new SDKServer();

// server/_core/oauth.ts
function getQueryParam(req, key) {
  const value = req.query[key];
  return typeof value === "string" ? value : void 0;
}
async function syncUser(userInfo) {
  if (!userInfo.openId) {
    throw new Error("openId missing from user info");
  }
  const lastSignedIn = /* @__PURE__ */ new Date();
  await upsertUser({
    openId: userInfo.openId,
    name: userInfo.name || null,
    email: userInfo.email ?? null,
    loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
    lastSignedIn
  });
  const saved = await getUserByOpenId(userInfo.openId);
  return saved ?? {
    openId: userInfo.openId,
    name: userInfo.name,
    email: userInfo.email,
    loginMethod: userInfo.loginMethod ?? null,
    lastSignedIn
  };
}
function buildUserResponse(user) {
  return {
    id: user?.id ?? null,
    openId: user?.openId ?? null,
    name: user?.name ?? null,
    email: user?.email ?? null,
    loginMethod: user?.loginMethod ?? null,
    lastSignedIn: (user?.lastSignedIn ?? /* @__PURE__ */ new Date()).toISOString()
  };
}
function registerOAuthRoutes(app) {
  app.get("/api/oauth/callback", async (req, res) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }
    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
      await syncUser(userInfo);
      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS
      });
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
      const frontendUrl = process.env.EXPO_WEB_PREVIEW_URL || process.env.EXPO_PACKAGER_PROXY_URL || "http://localhost:8081";
      res.redirect(302, frontendUrl);
    } catch (error) {
      console.error("[OAuth] Callback failed", error);
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });
  app.get("/api/oauth/mobile", async (req, res) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }
    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
      const user = await syncUser(userInfo);
      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS
      });
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
      res.json({
        app_session_id: sessionToken,
        user: buildUserResponse(user)
      });
    } catch (error) {
      console.error("[OAuth] Mobile exchange failed", error);
      res.status(500).json({ error: "OAuth mobile exchange failed" });
    }
  });
  app.post("/api/auth/logout", (req, res) => {
    const cookieOptions = getSessionCookieOptions(req);
    res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
    res.json({ success: true });
  });
  app.get("/api/auth/me", async (req, res) => {
    try {
      const user = await sdk.authenticateRequest(req);
      res.json({ user: buildUserResponse(user) });
    } catch (error) {
      console.error("[Auth] /api/auth/me failed:", error);
      res.status(401).json({ error: "Not authenticated", user: null });
    }
  });
  app.post("/api/auth/session", async (req, res) => {
    try {
      const user = await sdk.authenticateRequest(req);
      const authHeader = req.headers.authorization || req.headers.Authorization;
      if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
        res.status(400).json({ error: "Bearer token required" });
        return;
      }
      const token = authHeader.slice("Bearer ".length).trim();
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: ONE_YEAR_MS });
      res.json({ success: true, user: buildUserResponse(user) });
    } catch (error) {
      console.error("[Auth] /api/auth/session failed:", error);
      res.status(401).json({ error: "Invalid token" });
    }
  });
}

// server/_core/storageProxy.ts
function registerStorageProxy(app) {
  app.get("/manus-storage/*", async (req, res) => {
    const key = req.params[0];
    if (!key) {
      res.status(400).send("Missing storage key");
      return;
    }
    if (!ENV.forgeApiUrl || !ENV.forgeApiKey) {
      res.status(500).send("Storage proxy not configured");
      return;
    }
    try {
      const forgeUrl = new URL(
        "v1/storage/presign/get",
        ENV.forgeApiUrl.replace(/\/+$/, "") + "/"
      );
      forgeUrl.searchParams.set("path", key);
      const forgeResp = await fetch(forgeUrl, {
        headers: { Authorization: `Bearer ${ENV.forgeApiKey}` }
      });
      if (!forgeResp.ok) {
        const body = await forgeResp.text().catch(() => "");
        console.error(`[StorageProxy] forge error: ${forgeResp.status} ${body}`);
        res.status(502).send("Storage backend error");
        return;
      }
      const { url } = await forgeResp.json();
      if (!url) {
        res.status(502).send("Empty signed URL from backend");
        return;
      }
      res.set("Cache-Control", "no-store");
      res.redirect(307, url);
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      res.status(502).send("Storage proxy error");
    }
  });
}

// shared/admin-access.ts
var OMNI_ADMIN_EMAIL = "mohamedseo2002@gmail.com";
function isAuthorizedOmniAdmin(email) {
  return email?.trim().toLowerCase() === OMNI_ADMIN_EMAIL;
}

// server/routers.ts
import { parse as parseCookie } from "cookie";

// server/_core/heartbeat.ts
import { TRPCError } from "@trpc/server";
var SERVICE = "webdevtoken.v1.WebDevService";
var buildEndpoint = (rpc) => {
  if (!ENV.forgeApiUrl) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Heartbeat service URL is not configured (BUILT_IN_FORGE_API_URL)."
    });
  }
  if (!ENV.forgeApiKey) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Heartbeat service API key is not configured (BUILT_IN_FORGE_API_KEY)."
    });
  }
  const baseUrl = ENV.forgeApiUrl;
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return new URL(`${SERVICE}/${rpc}`, normalizedBase).toString();
};
var callForge = async (rpc, body, userSession) => {
  const endpoint = buildEndpoint(rpc);
  const headers = {
    accept: "application/json",
    authorization: `Bearer ${ENV.forgeApiKey}`,
    "content-type": "application/json",
    "connect-protocol-version": "1"
  };
  if (userSession) {
    headers["x-manus-user-session"] = userSession;
  }
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body)
    });
  } catch (error) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: `Heartbeat ${rpc} network error: ${String(error)}`
    });
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw mapForgeError(response, detail, rpc);
  }
  return await response.json();
};
var mapForgeError = (response, detail, rpc) => {
  const status = response.status;
  let code = "INTERNAL_SERVER_ERROR";
  if (status === 401) code = "UNAUTHORIZED";
  else if (status === 403) code = "FORBIDDEN";
  else if (status === 404) code = "NOT_FOUND";
  else if (status === 400 || status === 422) code = "BAD_REQUEST";
  else if (status === 409) code = "CONFLICT";
  else if (status === 429) code = "TOO_MANY_REQUESTS";
  return new TRPCError({
    code,
    message: `Heartbeat ${rpc} failed (${status})${detail ? `: ${detail}` : ""}`
  });
};
var stringifyPayload = (payload) => {
  if (payload === void 0 || payload === null) return "{}";
  if (typeof payload === "string") return payload;
  return JSON.stringify(payload);
};
var validateCallbackPath = (path) => {
  if (!path || !path.startsWith("/api/scheduled/")) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "callback path must start with /api/scheduled/"
    });
  }
};
async function createHeartbeatJob(job, userSession) {
  validateCallbackPath(job.path);
  return callForge(
    "CreateHeartbeatJob",
    {
      name: job.name,
      cronExpression: job.cron,
      callbackPath: job.path,
      callbackMethod: job.method ?? "POST",
      callbackPayload: stringifyPayload(job.payload),
      description: job.description ?? ""
    },
    userSession
  );
}
async function listHeartbeatJobs(userSession, pagination) {
  const body = {};
  if (pagination?.page !== void 0) body.page = pagination.page;
  if (pagination?.pageSize !== void 0) body.pageSize = pagination.pageSize;
  return callForge("ListHeartbeatJobs", body, userSession);
}

// server/_core/systemRouter.ts
import { z } from "zod";

// server/_core/notification.ts
import { TRPCError as TRPCError2 } from "@trpc/server";
var TITLE_MAX_LENGTH = 1200;
var CONTENT_MAX_LENGTH = 2e4;
var trimValue = (value) => value.trim();
var isNonEmptyString2 = (value) => typeof value === "string" && value.trim().length > 0;
var buildEndpointUrl = (baseUrl) => {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return new URL("webdevtoken.v1.WebDevService/SendNotification", normalizedBase).toString();
};
var validatePayload = (input) => {
  if (!isNonEmptyString2(input.title)) {
    throw new TRPCError2({
      code: "BAD_REQUEST",
      message: "Notification title is required."
    });
  }
  if (!isNonEmptyString2(input.content)) {
    throw new TRPCError2({
      code: "BAD_REQUEST",
      message: "Notification content is required."
    });
  }
  const title = trimValue(input.title);
  const content = trimValue(input.content);
  if (title.length > TITLE_MAX_LENGTH) {
    throw new TRPCError2({
      code: "BAD_REQUEST",
      message: `Notification title must be at most ${TITLE_MAX_LENGTH} characters.`
    });
  }
  if (content.length > CONTENT_MAX_LENGTH) {
    throw new TRPCError2({
      code: "BAD_REQUEST",
      message: `Notification content must be at most ${CONTENT_MAX_LENGTH} characters.`
    });
  }
  return { title, content };
};
async function notifyOwner(payload) {
  const { title, content } = validatePayload(payload);
  if (!ENV.forgeApiUrl) {
    throw new TRPCError2({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service URL is not configured."
    });
  }
  if (!ENV.forgeApiKey) {
    throw new TRPCError2({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service API key is not configured."
    });
  }
  const endpoint = buildEndpointUrl(ENV.forgeApiUrl);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${ENV.forgeApiKey}`,
        "content-type": "application/json",
        "connect-protocol-version": "1"
      },
      body: JSON.stringify({ title, content })
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.warn(
        `[Notification] Failed to notify owner (${response.status} ${response.statusText})${detail ? `: ${detail}` : ""}`
      );
      return false;
    }
    return true;
  } catch (error) {
    console.warn("[Notification] Error calling notification service:", error);
    return false;
  }
}

// server/_core/trpc.ts
import { initTRPC, TRPCError as TRPCError3 } from "@trpc/server";
import superjson from "superjson";
var t = initTRPC.context().create({
  transformer: superjson
});
var router = t.router;
var publicProcedure = t.procedure;
var requireUser = t.middleware(async (opts) => {
  const { ctx, next } = opts;
  if (!ctx.user) {
    throw new TRPCError3({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }
  return next({
    ctx: {
      ...ctx,
      user: ctx.user
    }
  });
});
var protectedProcedure = t.procedure.use(requireUser);
var adminProcedure = t.procedure.use(
  t.middleware(async (opts) => {
    const { ctx, next } = opts;
    if (!ctx.user || ctx.user.role !== "admin") {
      throw new TRPCError3({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }
    return next({
      ctx: {
        ...ctx,
        user: ctx.user
      }
    });
  })
);

// server/_core/systemRouter.ts
var systemRouter = router({
  health: publicProcedure.input(
    z.object({
      timestamp: z.number().min(0, "timestamp cannot be negative")
    })
  ).query(() => ({
    ok: true
  })),
  notifyOwner: adminProcedure.input(
    z.object({
      title: z.string().min(1, "title is required"),
      content: z.string().min(1, "content is required")
    })
  ).mutation(async ({ input }) => {
    const delivered = await notifyOwner(input);
    return {
      success: delivered
    };
  })
});

// server/routers.ts
import { TRPCError as TRPCError4 } from "@trpc/server";
import { z as z3 } from "zod";
import { scryptSync, timingSafeEqual as timingSafeEqual3 } from "crypto";

// server/share-store.ts
import { and as and2, desc as desc2, eq as eq2, inArray, or as or2, sql as sql2 } from "drizzle-orm";

// lib/sharing.ts
import { randomBytes } from "node:crypto";
var SHARE_CODE_LENGTH = 8;
var CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function generateShareCode(random = randomBytes) {
  const bytes = random(SHARE_CODE_LENGTH);
  let code = "";
  for (let index2 = 0; index2 < SHARE_CODE_LENGTH; index2 += 1) {
    code += CODE_ALPHABET[bytes[index2] % CODE_ALPHABET.length];
  }
  return code;
}
function parseInviteTarget(raw) {
  const value = raw.trim();
  if (!value) return null;
  if (value.includes("@")) {
    const email = value.toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? { kind: "email", value: email } : null;
  }
  const digits = value.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) {
    return digits.length >= 10 && digits.length <= 16 ? { kind: "phone", value: digits } : null;
  }
  if (digits.startsWith("0") && digits.length === 11) return { kind: "phone", value: `+20${digits.slice(1)}` };
  if (digits.startsWith("20") && digits.length === 12) return { kind: "phone", value: `+${digits}` };
  return digits.length >= 10 && digits.length <= 15 ? { kind: "phone", value: `+${digits}` } : null;
}

// server/share-store.ts
function toView(invite, participants) {
  let payload = null;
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
    respondedAt: invite.respondedAt ? invite.respondedAt instanceof Date ? invite.respondedAt.toISOString() : String(invite.respondedAt) : null,
    acceptedByEmail: invite.acceptedByEmail ?? null,
    participants: participants.map((row) => ({
      email: row.email,
      shareAmount: row.shareAmount === null ? null : Number(row.shareAmount),
      settled: row.settled
    }))
  };
}
async function participantsFor(shareId) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(shareParticipants).where(eq2(shareParticipants.shareId, shareId));
}
async function createShareInvite(input) {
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
    status: "pending"
  });
  const rows = await db.select().from(shareInvites).where(eq2(shareInvites.id, id));
  return rows[0] ? toView(rows[0], []) : null;
}
async function listShareInvitesFor(input) {
  const db = await getDb();
  if (!db) return [];
  const email = input.email.toLowerCase();
  const phone = input.phone?.trim();
  const rows = await db.select().from(shareInvites).where(
    phone ? or2(eq2(shareInvites.ownerEmail, email), eq2(shareInvites.targetValue, email), eq2(shareInvites.targetValue, phone)) : or2(eq2(shareInvites.ownerEmail, email), eq2(shareInvites.targetValue, email))
  ).orderBy(desc2(shareInvites.createdAt)).limit(50);
  const joined = await db.select().from(shareParticipants).where(eq2(shareParticipants.email, email)).limit(50);
  const seen = new Set(rows.map((row) => row.id));
  const extra = [];
  for (const participant of joined) {
    if (seen.has(participant.shareId)) continue;
    const found = await db.select().from(shareInvites).where(eq2(shareInvites.id, participant.shareId));
    if (found[0]) {
      extra.push(found[0]);
      seen.add(found[0].id);
    }
  }
  const views = [];
  for (const row of [...rows, ...extra].sort((a, b) => Number(b.createdAt) - Number(a.createdAt))) {
    views.push(toView(row, await participantsFor(row.id)));
  }
  return views;
}
async function respondToShareInvite(input) {
  const db = await getDb();
  if (!db) return null;
  const code = input.code.trim().toUpperCase();
  const rows = await db.select().from(shareInvites).where(eq2(shareInvites.code, code));
  const invite = rows[0];
  if (!invite) return null;
  const email = input.email.toLowerCase();
  const isTarget = invite.targetValue === email || Boolean(input.phone) && invite.targetValue === input.phone;
  if (!isTarget) return null;
  if (invite.ownerEmail === email) return null;
  if (invite.status !== "pending") return toView(invite, await participantsFor(invite.id));
  const status = input.accept ? "accepted" : "declined";
  await db.update(shareInvites).set({ status, acceptedByEmail: input.accept ? email : null, respondedAt: /* @__PURE__ */ new Date() }).where(eq2(shareInvites.id, invite.id));
  if (input.accept) {
    const existing = await db.select().from(shareParticipants).where(and2(eq2(shareParticipants.shareId, invite.id), eq2(shareParticipants.email, email)));
    if (existing.length === 0) {
      const payload = (() => {
        try {
          return JSON.parse(invite.payloadJson);
        } catch {
          return {};
        }
      })();
      const people = Math.max(2, Math.floor(payload.people ?? 2));
      const total = Number(payload.amount ?? 0);
      const shareAmount = invite.kind === "expense" && total > 0 ? (Math.round(total / people * 100) / 100).toFixed(2) : null;
      await db.insert(shareParticipants).values({ shareId: invite.id, email, shareAmount });
    }
  }
  const updated = await db.select().from(shareInvites).where(eq2(shareInvites.id, invite.id));
  return updated[0] ? toView(updated[0], await participantsFor(invite.id)) : null;
}
async function setShareSettled(input) {
  const db = await getDb();
  if (!db) return false;
  const rows = await db.select().from(shareInvites).where(eq2(shareInvites.id, input.shareId));
  const invite = rows[0];
  if (!invite) return false;
  const requester = input.requesterEmail.toLowerCase();
  const email = input.email.toLowerCase();
  if (invite.ownerEmail !== requester && email !== requester) return false;
  if (invite.status !== "accepted") return false;
  await db.update(shareParticipants).set({ settled: input.settled }).where(and2(eq2(shareParticipants.shareId, input.shareId), eq2(shareParticipants.email, email)));
  return true;
}
async function revokeShareInvite(input) {
  const db = await getDb();
  if (!db) return false;
  const rows = await db.select().from(shareInvites).where(eq2(shareInvites.id, input.shareId));
  const invite = rows[0];
  if (!invite) return false;
  if (invite.ownerEmail !== input.requesterEmail.toLowerCase()) return false;
  if (invite.status !== "pending") return false;
  await db.update(shareInvites).set({ status: "revoked", respondedAt: /* @__PURE__ */ new Date() }).where(eq2(shareInvites.id, invite.id));
  return true;
}
async function respondToShareCode(input) {
  const db = await getDb();
  if (!db) return null;
  const code = input.code.trim().toUpperCase();
  const rows = await db.select().from(shareInvites).where(eq2(shareInvites.code, code));
  const invite = rows[0];
  if (!invite) return null;
  const identity = input.identity.toLowerCase();
  if (invite.ownerEmail === identity) return null;
  if (invite.status !== "pending") return toView(invite, await participantsFor(invite.id));
  const status = input.accept ? "accepted" : "declined";
  await db.update(shareInvites).set({ status, acceptedByEmail: input.accept ? identity : null, respondedAt: /* @__PURE__ */ new Date() }).where(eq2(shareInvites.id, invite.id));
  if (input.accept) {
    const existing = await db.select().from(shareParticipants).where(and2(eq2(shareParticipants.shareId, invite.id), eq2(shareParticipants.email, identity)));
    if (existing.length === 0) {
      const payload = (() => {
        try {
          return JSON.parse(invite.payloadJson);
        } catch {
          return {};
        }
      })();
      const people = Math.max(2, Math.floor(payload.people ?? 2));
      const total = Number(payload.amount ?? 0);
      const shareAmount = invite.kind === "expense" && total > 0 ? (Math.round(total / people * 100) / 100).toFixed(2) : null;
      await db.insert(shareParticipants).values({ shareId: invite.id, email: identity, shareAmount });
    }
  }
  const updated = await db.select().from(shareInvites).where(eq2(shareInvites.id, invite.id));
  return updated[0] ? toView(updated[0], await participantsFor(invite.id)) : null;
}
async function listViewFor(listId) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(shareLists).where(eq2(shareLists.id, listId));
  const list = rows[0];
  if (!list) return null;
  const members = await db.select().from(shareListMembers).where(eq2(shareListMembers.listId, listId));
  const items = await db.select().from(shareListItems).where(eq2(shareListItems.listId, listId)).orderBy(desc2(shareListItems.createdAt));
  return {
    id: list.id,
    code: list.code,
    name: list.name,
    ownerEmail: list.ownerEmail,
    members: Array.from(/* @__PURE__ */ new Set([list.ownerEmail, ...members.map((member) => member.email)])),
    items: items.map((item) => ({
      id: item.id,
      text: item.text,
      amount: item.amount === null ? null : Number(item.amount),
      done: item.done,
      authorEmail: item.authorEmail,
      createdAt: item.createdAt instanceof Date ? item.createdAt.toISOString() : String(item.createdAt)
    })),
    createdAt: list.createdAt instanceof Date ? list.createdAt.toISOString() : String(list.createdAt)
  };
}
async function createShareList(input) {
  const db = await getDb();
  if (!db) return null;
  const name = input.name.trim().slice(0, 120);
  if (!name) return null;
  const id = `list-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await db.insert(shareLists).values({ id, code: generateShareCode(), ownerEmail: input.ownerEmail.toLowerCase(), name });
  return listViewFor(id);
}
async function listShareLists(email) {
  const db = await getDb();
  if (!db) return [];
  const normalized = email.toLowerCase();
  const memberships = await db.select().from(shareListMembers).where(eq2(shareListMembers.email, normalized));
  const listIds = memberships.map((row) => row.listId);
  const owned = await db.select().from(shareLists).where(eq2(shareLists.ownerEmail, normalized));
  const joined = listIds.length ? await db.select().from(shareLists).where(inArray(shareLists.id, listIds)) : [];
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const row of [...owned, ...joined]) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    const view = await listViewFor(row.id);
    if (view) result.push(view);
  }
  return result.sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}
async function joinShareList(input) {
  const db = await getDb();
  if (!db) return null;
  const normalized = input.email.toLowerCase();
  const rows = await db.select().from(shareLists).where(eq2(shareLists.code, input.code.trim().toUpperCase()));
  const list = rows[0];
  if (!list) return null;
  if (list.ownerEmail !== normalized) {
    const existing = await db.select().from(shareListMembers).where(and2(eq2(shareListMembers.listId, list.id), eq2(shareListMembers.email, normalized)));
    if (!existing.length) await db.insert(shareListMembers).values({ listId: list.id, email: normalized });
  }
  return listViewFor(list.id);
}
async function assertMember(listId, email) {
  const db = await getDb();
  if (!db) return false;
  const normalized = email.toLowerCase();
  const rows = await db.select().from(shareLists).where(eq2(shareLists.id, listId));
  const list = rows[0];
  if (!list) return false;
  if (list.ownerEmail === normalized) return true;
  const members = await db.select().from(shareListMembers).where(and2(eq2(shareListMembers.listId, listId), eq2(shareListMembers.email, normalized)));
  return members.length > 0;
}
async function addShareListItem(input) {
  const db = await getDb();
  if (!db) return null;
  if (!await assertMember(input.listId, input.email)) return null;
  const text2 = input.text.trim().slice(0, 240);
  if (!text2) return null;
  await db.insert(shareListItems).values({
    id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    listId: input.listId,
    authorEmail: input.email.toLowerCase(),
    text: text2,
    amount: input.amount === null || input.amount === void 0 ? null : String(input.amount)
  });
  return listViewFor(input.listId);
}
async function toggleShareListItem(input) {
  const db = await getDb();
  if (!db) return null;
  if (!await assertMember(input.listId, input.email)) return null;
  const rows = await db.select().from(shareListItems).where(eq2(shareListItems.id, input.itemId));
  const item = rows[0];
  if (!item || item.listId !== input.listId) return null;
  await db.update(shareListItems).set({ done: !item.done }).where(eq2(shareListItems.id, item.id));
  return listViewFor(input.listId);
}
async function ensureSharedListTables() {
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
    )`
  ];
  const tables = ["share_lists", "share_list_members", "share_list_items"];
  try {
    for (const statement of statements) {
      await db.execute(sql2.raw(statement));
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message.slice(0, 200) : "create failed", tables: [] };
  }
  const probeId = `probe-${Date.now()}`;
  try {
    await db.execute(sql2`INSERT INTO share_lists (id, code, ownerEmail, name) VALUES (${probeId}, ${`P${Date.now()}`.slice(0, 16)}, ${"probe@omni.local"}, ${"probe"})`);
    const rows = await db.execute(sql2`SELECT id FROM share_lists WHERE id = ${probeId}`);
    await db.execute(sql2`DELETE FROM share_lists WHERE id = ${probeId}`);
    const found = Array.isArray(rows) ? rows.length > 0 : Boolean(rows.rows?.length);
    return { ok: true, tables, selfTest: found };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message.slice(0, 200) : "self test failed", tables };
  }
}

// server/share-service.ts
import { createHmac, timingSafeEqual } from "node:crypto";
var SHARE_TOKEN_DOMAIN = "omni-share:v1";
function shareIdentityFor(userId) {
  return `u${userId}@omni.local`;
}
function shareTokenFor(userId, key) {
  return createHmac("sha256", key).update(`${SHARE_TOKEN_DOMAIN}:${userId}`).digest("hex");
}
function verifyShareCaller(input) {
  const key = (input.key ?? "").trim();
  const userId = (input.userId ?? "").trim();
  const token = (input.token ?? "").trim().toLowerCase();
  if (!key || !userId || !token) return null;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) return null;
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const expected = shareTokenFor(userId, key);
  const expectedBuffer = Buffer.from(expected, "hex");
  const candidateBuffer = Buffer.from(token, "hex");
  if (expectedBuffer.length !== candidateBuffer.length) return null;
  if (!timingSafeEqual(expectedBuffer, candidateBuffer)) return null;
  return { userId, identity: shareIdentityFor(userId) };
}

// server/campaign-link-token.ts
import { randomUUID } from "crypto";
function createCampaignLinkToken(hasDestinationUrl) {
  return hasDestinationUrl ? randomUUID() : null;
}

// shared/notification-sections.ts
var NOTIFICATION_SECTIONS = [
  { id: "tasks", ar: "\u0645\u0647\u0627\u0645", en: "Tasks", icon: "task-alt" },
  { id: "habits", ar: "\u0639\u0627\u062F\u0627\u062A", en: "Habits", icon: "local-fire-department" },
  { id: "relationships", ar: "\u0639\u0644\u0627\u0642\u0627\u062A", en: "Relationships", icon: "people-alt" },
  { id: "other", ar: "\u0623\u062E\u0631\u0649", en: "Other", icon: "notifications" }
];
var DEFAULT_NOTIFICATION_SECTION = "other";
var SECTION_IDS = NOTIFICATION_SECTIONS.map((item) => item.id);
function isNotificationSection(value) {
  return typeof value === "string" && SECTION_IDS.includes(value);
}
function normalizeNotificationSection(value) {
  return isNotificationSection(value) ? value : DEFAULT_NOTIFICATION_SECTION;
}
function sectionForCategory(category) {
  switch (category) {
    case "habit_tip":
      return "habits";
    case "task_tip":
      return "tasks";
    default:
      return "other";
  }
}
function parseMutedSections(raw) {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",") : [];
  const unique = /* @__PURE__ */ new Set();
  for (const item of list) {
    const value = typeof item === "string" ? item.trim() : item;
    if (isNotificationSection(value)) unique.add(value);
  }
  return [...unique];
}
function serializeMutedSections(sections) {
  return parseMutedSections(sections).join(",");
}
function isSectionDeliverable(section, muted) {
  return !parseMutedSections(muted).includes(section);
}

// server/notification-campaign-service.ts
var EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
var EXPO_RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts";
var OMNI_CAMPAIGN_CHANNEL = "omni-life-high-priority";
function formatAdministratorRemoteNotification(input) {
  return {
    title: input.title.replace(/\s+/g, " ").trim().slice(0, 120),
    body: input.body.replace(/\s+/g, " ").trim().slice(0, 4e3)
  };
}
function safeDispatchError(error) {
  const message = error instanceof Error ? error.message : String(error);
  if (/timeout|abort/i.test(message)) return "Timed out while contacting the push service. Please retry.";
  return message.replace(/\s+/g, " ").trim().slice(0, 240) || "The push service rejected the request.";
}
function chunks(items, size) {
  const result = [];
  for (let index2 = 0; index2 < items.length; index2 += size) result.push(items.slice(index2, index2 + size));
  return result;
}
function receiptError(receipt) {
  return receipt?.details?.error ?? receipt?.message ?? "Expo receipt rejected the notification";
}
function expoResponseError(body, status) {
  return body.errors?.[0]?.message ?? `Expo Push request failed (${status})`;
}
async function sendExpoPayload(payload) {
  const response = await fetch(EXPO_PUSH_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(25e3)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(expoResponseError(body, response.status));
  if (!Array.isArray(body.data)) throw new Error(expoResponseError(body, response.status));
  if (body.data.length !== payload.length) throw new Error(`Expo returned ${body.data.length} tickets for ${payload.length} notifications.`);
  return body.data;
}
async function getExpoReceipts(ticketIds) {
  const receipts = /* @__PURE__ */ new Map();
  if (!ticketIds.length) return receipts;
  if (process.env.NODE_ENV !== "test") await new Promise((resolve) => setTimeout(resolve, 1500));
  const response = await fetch(EXPO_RECEIPTS_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ ids: ticketIds }),
    signal: AbortSignal.timeout(15e3)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.data) {
    throw new Error(body.errors?.[0]?.message ?? `Expo receipt request failed (${response.status})`);
  }
  if (Array.isArray(body.data)) return receipts;
  for (const ticketId of ticketIds) {
    const receipt = body.data[ticketId];
    if (receipt) receipts.set(ticketId, receipt);
  }
  return receipts;
}
async function dispatchNotificationCampaign(campaignId) {
  const campaign = await getNotificationCampaign(campaignId);
  if (!campaign) throw new Error("Campaign not found");
  if (campaign.status === "sent" || campaign.status === "cancelled" || campaign.status === "sending") return { skipped: campaign.status, accepted: 0, failed: 0 };
  await updateNotificationCampaign(campaign.id, { status: "sending" });
  const section = normalizeNotificationSection(campaign.section);
  const allDevices = await listActiveNotificationDevices(campaign.audience, campaign.recipientEmails);
  const devices = allDevices.filter((device) => isSectionDeliverable(section, parseMutedSections(device.mutedSections)));
  if (devices.length === 0) {
    await updateNotificationCampaign(campaign.id, { status: "sent", sentAt: /* @__PURE__ */ new Date() });
    return { accepted: 0, failed: 0, recipients: 0, warning: allDevices.length === 0 ? "No active opted-in devices match the selected audience." : "Every matching device muted this notification section." };
  }
  let accepted = 0;
  let failed = 0;
  const ticketIds = [];
  const ticketRecipients = /* @__PURE__ */ new Map();
  try {
    for (const batch of chunks(devices, 1)) {
      const outbound = batch.map((device) => ({ device, linkClickToken: createCampaignLinkToken(Boolean(campaign.destinationUrl)) }));
      const presentation = formatAdministratorRemoteNotification({ title: campaign.title, body: campaign.body });
      const payload = outbound.map(({ device, linkClickToken }) => ({
        to: device.expoPushToken,
        title: presentation.title,
        body: presentation.body,
        sound: "sound_admin.wav",
        priority: "high",
        channelId: OMNI_CAMPAIGN_CHANNEL,
        badge: 1,
        data: {
          campaignId: campaign.id,
          category: campaign.category,
          section,
          campaignTitle: presentation.title,
          campaignBody: presentation.body,
          ...campaign.targetScreen ? { targetScreen: campaign.targetScreen } : {},
          ...campaign.destinationUrl ? { externalUrl: campaign.destinationUrl, linkClickToken } : {}
        }
      }));
      const tickets = await sendExpoPayload(payload);
      await Promise.all(outbound.map(async ({ device, linkClickToken }, index2) => {
        const ticket = tickets[index2];
        if (ticket?.status === "ok") {
          accepted += 1;
          if (ticket.id) {
            ticketIds.push(ticket.id);
            ticketRecipients.set(ticket.id, { device, linkClickToken });
          }
          return createNotificationCampaignDelivery({ campaignId: campaign.id, deviceId: device.id, expoTicketId: ticket.id ?? null, linkClickToken, status: "accepted" });
        }
        failed += 1;
        const error = ticket?.details?.error ?? ticket?.message ?? "Expo rejected the notification";
        if (error === "DeviceNotRegistered") await deactivateNotificationDevice(device.id);
        return createNotificationCampaignDelivery({ campaignId: campaign.id, deviceId: device.id, linkClickToken, status: error === "DeviceNotRegistered" ? "invalid_token" : "failed", error });
      }));
    }
    const receipts = await getExpoReceipts(ticketIds);
    for (const [ticketId, receipt] of receipts) {
      if (receipt.status !== "error") continue;
      const target = ticketRecipients.get(ticketId);
      if (!target) continue;
      accepted = Math.max(0, accepted - 1);
      failed += 1;
      const error = receiptError(receipt);
      if (error === "DeviceNotRegistered") await deactivateNotificationDevice(target.device.id);
      await createNotificationCampaignDelivery({ campaignId: campaign.id, deviceId: target.device.id, expoTicketId: ticketId, linkClickToken: target.linkClickToken, status: error === "DeviceNotRegistered" ? "invalid_token" : "failed", error });
    }
    const finalStatus = failed > 0 && accepted === 0 ? "failed" : "sent";
    await updateNotificationCampaign(campaign.id, finalStatus === "sent" ? { status: finalStatus, sentAt: /* @__PURE__ */ new Date() } : { status: finalStatus });
    return { accepted, failed, recipients: devices.length };
  } catch (error) {
    await updateNotificationCampaign(campaign.id, { status: "failed" });
    return { accepted, failed, recipients: devices.length, error: safeDispatchError(error) };
  }
}
async function sendSubscriptionGrantPush(input) {
  const devices = await listActiveNotificationDevicesForManualEmail(input.email);
  if (devices.length === 0) return { recipients: 0 };
  const tierLabel = input.tier === "elite" ? "\u0625\u064A\u0644\u064A\u062A" : "\u0628\u0631\u0648";
  const days = input.durationDays === null ? null : Number(input.durationDays).toLocaleString("ar-EG-u-nu-latn");
  const title = "\u062A\u0645 \u0645\u0646\u062D\u0643 \u0627\u0634\u062A\u0631\u0627\u0643";
  const body = days === null ? `\u062A\u0645 \u0645\u0646\u062D\u0643 \u0627\u0634\u062A\u0631\u0627\u0643 ${tierLabel} \u0641\u064A OMNI LIFE \u0628\u062F\u0648\u0646 \u062A\u0627\u0631\u064A\u062E \u0627\u0646\u062A\u0647\u0627\u0621.` : `\u062A\u0645 \u0645\u0646\u062D\u0643 \u0627\u0634\u062A\u0631\u0627\u0643 ${tierLabel} \u0641\u064A OMNI LIFE \u0644\u0645\u062F\u0629 ${days} \u064A\u0648\u0645.`;
  const presentation = formatAdministratorRemoteNotification({ title, body });
  for (const batch of chunks(devices, 1)) {
    await fetch(EXPO_PUSH_URL, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(batch.map((device) => ({ to: device.expoPushToken, title: presentation.title, body: presentation.body, sound: "sound_admin.wav", priority: "high", channelId: OMNI_CAMPAIGN_CHANNEL, badge: 1, data: { target: { kind: "dashboard", id: "subscription" }, screen: "community", type: "subscription" } }))), signal: AbortSignal.timeout(25e3) });
  }
  return { recipients: devices.length };
}
async function sendSubscriptionStatusPush(input) {
  const devices = await listActiveNotificationDevicesForManualEmail(input.email);
  if (devices.length === 0) return { recipients: 0 };
  const planLabel = input.plan === "lifetime" ? "Lifetime" : input.plan === "pro_annual" ? "Pro Annual" : "Pro Monthly";
  const title = input.decision === "approved" ? "\u062A\u0645 \u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0634\u062A\u0631\u0627\u0643\u0643" : "\u062A\u0645\u062A \u0645\u0631\u0627\u062C\u0639\u0629 \u0637\u0644\u0628 \u0627\u0634\u062A\u0631\u0627\u0643\u0643";
  const body = input.decision === "approved" ? `\u062A\u0645 \u062A\u0641\u0639\u064A\u0644 \u062E\u0637\u0629 ${planLabel} \u0641\u064A OMNI LIFE.` : "\u0644\u0645 \u062A\u062A\u0645 \u0627\u0644\u0645\u0648\u0627\u0641\u0642\u0629 \u0639\u0644\u0649 \u0627\u0644\u0637\u0644\u0628. \u0631\u0627\u062C\u0639 \u0627\u0644\u062D\u0627\u0644\u0629 \u062F\u0627\u062E\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642.";
  const presentation = formatAdministratorRemoteNotification({ title, body });
  for (const batch of chunks(devices, 1)) {
    await fetch(EXPO_PUSH_URL, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(batch.map((device) => ({ to: device.expoPushToken, title: presentation.title, body: presentation.body, sound: "sound_admin.wav", priority: "high", channelId: OMNI_CAMPAIGN_CHANNEL, badge: 1, data: { target: { kind: "dashboard", id: "subscription" }, screen: "community", type: "subscription" } }))), signal: AbortSignal.timeout(25e3) });
  }
  return { recipients: devices.length };
}

// shared/notification-screens.ts
var NOTIFICATION_SCREENS = [
  { id: "dashboard", ar: "\u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629 \u0648\u0627\u0644\u0648\u064A\u062F\u062C\u062A", en: "Home & widget", icon: "dashboard" },
  { id: "prayer", ar: "\u0627\u0644\u0635\u0644\u0627\u0629 \u0648\u0627\u0644\u0645\u0648\u0627\u0642\u064A\u062A", en: "Prayer & times", icon: "mosque" },
  { id: "habits", ar: "\u0627\u0644\u0639\u0627\u062F\u0627\u062A", en: "Habits", icon: "local-fire-department" },
  { id: "tasks", ar: "\u0627\u0644\u0645\u0647\u0627\u0645", en: "Tasks", icon: "task-alt" },
  { id: "finance", ar: "\u0627\u0644\u0645\u0635\u0631\u0648\u0641\u0627\u062A", en: "Money", icon: "account-balance-wallet" },
  { id: "wealth", ar: "\u0627\u0644\u062B\u0631\u0648\u0629", en: "Wealth", icon: "savings" },
  { id: "ideas", ar: "\u0627\u0644\u0623\u0641\u0643\u0627\u0631", en: "Ideas", icon: "lightbulb-outline" },
  { id: "relationships", ar: "\u0627\u0644\u0639\u0644\u0627\u0642\u0627\u062A", en: "Relationships", icon: "people-alt" },
  { id: "community", ar: "\u0627\u0644\u0628\u0627\u0642\u0627\u062A \u0648\u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643", en: "Plans & subscription", icon: "workspace-premium" },
  { id: "notifications", ar: "\u0645\u0631\u0643\u0632 \u0627\u0644\u0625\u0634\u0639\u0627\u0631\u0627\u062A", en: "Notification center", icon: "notifications" },
  { id: "settings", ar: "\u0627\u0644\u0625\u0639\u062F\u0627\u062F\u0627\u062A", en: "Settings", icon: "settings" }
];
var SCREEN_IDS = NOTIFICATION_SCREENS.map((screen) => screen.id);
function isNotificationScreen(value) {
  return typeof value === "string" && SCREEN_IDS.includes(value);
}

// server/storage.ts
function getForgeConfig() {
  const forgeUrl = ENV.forgeApiUrl;
  const forgeKey = ENV.forgeApiKey;
  if (!forgeUrl || !forgeKey) {
    throw new Error(
      "Storage config missing: set BUILT_IN_FORGE_API_URL and BUILT_IN_FORGE_API_KEY"
    );
  }
  return { forgeUrl: forgeUrl.replace(/\/+$/, ""), forgeKey };
}
function normalizeKey(relKey) {
  return relKey.replace(/^\/+/, "");
}
function appendHashSuffix(relKey) {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}
async function storagePut(relKey, data, contentType = "application/octet-stream") {
  const { forgeUrl, forgeKey } = getForgeConfig();
  const key = appendHashSuffix(normalizeKey(relKey));
  const presignUrl = new URL("v1/storage/presign/put", forgeUrl + "/");
  presignUrl.searchParams.set("path", key);
  const presignResp = await fetch(presignUrl, {
    headers: { Authorization: `Bearer ${forgeKey}` }
  });
  if (!presignResp.ok) {
    const msg = await presignResp.text().catch(() => presignResp.statusText);
    throw new Error(`Storage presign failed (${presignResp.status}): ${msg}`);
  }
  const { url: s3Url } = await presignResp.json();
  if (!s3Url) throw new Error("Forge returned empty presign URL");
  const blob = typeof data === "string" ? new Blob([data], { type: contentType }) : new Blob([data], { type: contentType });
  const uploadResp = await fetch(s3Url, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: blob
  });
  if (!uploadResp.ok) {
    throw new Error(`Storage upload to S3 failed (${uploadResp.status})`);
  }
  return { key, url: `/manus-storage/${key}` };
}
async function storageGetSignedUrl(relKey) {
  const { forgeUrl, forgeKey } = getForgeConfig();
  const key = normalizeKey(relKey);
  const getUrl = new URL("v1/storage/presign/get", forgeUrl + "/");
  getUrl.searchParams.set("path", key);
  const resp = await fetch(getUrl, {
    headers: { Authorization: `Bearer ${forgeKey}` }
  });
  if (!resp.ok) {
    const msg = await resp.text().catch(() => resp.statusText);
    throw new Error(`Storage signed URL failed (${resp.status}): ${msg}`);
  }
  const { url } = await resp.json();
  return url;
}

// server/_core/llm.ts
var ensureArray = (value) => Array.isArray(value) ? value : [value];
var normalizeContentPart = (part) => {
  if (typeof part === "string") {
    return { type: "text", text: part };
  }
  if (part.type === "text") {
    return part;
  }
  if (part.type === "image_url") {
    return part;
  }
  if (part.type === "file_url") {
    return part;
  }
  throw new Error("Unsupported message content part");
};
var normalizeMessage = (message) => {
  const { role, name, tool_call_id } = message;
  if (role === "tool" || role === "function") {
    const content = ensureArray(message.content).map((part) => typeof part === "string" ? part : JSON.stringify(part)).join("\n");
    return {
      role,
      name,
      tool_call_id,
      content
    };
  }
  const contentParts = ensureArray(message.content).map(normalizeContentPart);
  if (contentParts.length === 1 && contentParts[0].type === "text") {
    return {
      role,
      name,
      content: contentParts[0].text
    };
  }
  return {
    role,
    name,
    content: contentParts
  };
};
var normalizeToolChoice = (toolChoice, tools) => {
  if (!toolChoice) return void 0;
  if (toolChoice === "none" || toolChoice === "auto") {
    return toolChoice;
  }
  if (toolChoice === "required") {
    if (!tools || tools.length === 0) {
      throw new Error("tool_choice 'required' was provided but no tools were configured");
    }
    if (tools.length > 1) {
      throw new Error(
        "tool_choice 'required' needs a single tool or specify the tool name explicitly"
      );
    }
    return {
      type: "function",
      function: { name: tools[0].function.name }
    };
  }
  if ("name" in toolChoice) {
    return {
      type: "function",
      function: { name: toolChoice.name }
    };
  }
  return toolChoice;
};
var resolveApiUrl = () => ENV.forgeApiUrl && ENV.forgeApiUrl.trim().length > 0 ? `${ENV.forgeApiUrl.replace(/\/$/, "")}/v1/chat/completions` : "https://forge.manus.im/v1/chat/completions";
var assertApiKey = () => {
  if (!ENV.forgeApiKey) {
    throw new Error("OPENAI_API_KEY is not configured");
  }
};
var normalizeResponseFormat = ({
  responseFormat,
  response_format,
  outputSchema,
  output_schema
}) => {
  const explicitFormat = responseFormat || response_format;
  if (explicitFormat) {
    if (explicitFormat.type === "json_schema" && !explicitFormat.json_schema?.schema) {
      throw new Error("responseFormat json_schema requires a defined schema object");
    }
    return explicitFormat;
  }
  const schema = outputSchema || output_schema;
  if (!schema) return void 0;
  if (!schema.name || !schema.schema) {
    throw new Error("outputSchema requires both name and schema");
  }
  return {
    type: "json_schema",
    json_schema: {
      name: schema.name,
      schema: schema.schema,
      ...typeof schema.strict === "boolean" ? { strict: schema.strict } : {}
    }
  };
};
var RETRY_MAX_RETRIES = 4;
var RETRY_BASE_DELAY_MS = 500;
var RETRY_MAX_DELAY_MS = 3e4;
var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
var parseRetryAfter = (value) => {
  if (!value) return void 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1e3);
  const at = Date.parse(value);
  return Number.isNaN(at) ? void 0 : Math.max(0, at - Date.now());
};
var computeBackoffDelay = (attempt, retryAfterMs) => {
  const cap = Math.min(RETRY_BASE_DELAY_MS * 2 ** attempt, RETRY_MAX_DELAY_MS);
  const jittered = cap / 2 + Math.random() * (cap / 2);
  return Math.min(Math.max(jittered, retryAfterMs ?? 0), RETRY_MAX_DELAY_MS);
};
var fetchWithBackoff = async (url, init) => {
  let lastError;
  for (let attempt = 0; attempt <= RETRY_MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(url, init);
      if (response.ok || attempt === RETRY_MAX_RETRIES) {
        return response;
      }
      const retryAfterMs = parseRetryAfter(response.headers.get("retry-after"));
      try {
        await response.body?.cancel();
      } catch {
      }
      console.warn(
        `LLM request retry ${attempt + 1}/${RETRY_MAX_RETRIES} after status ${response.status}`
      );
      await sleep(computeBackoffDelay(attempt, retryAfterMs));
    } catch (error) {
      lastError = error;
      if (attempt === RETRY_MAX_RETRIES) throw error;
      console.warn(
        `LLM request retry ${attempt + 1}/${RETRY_MAX_RETRIES} after network error`
      );
      await sleep(computeBackoffDelay(attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("LLM request failed after exhausting retries");
};
async function invokeLLM(params) {
  assertApiKey();
  const {
    messages,
    tools,
    toolChoice,
    tool_choice,
    outputSchema,
    output_schema,
    responseFormat,
    response_format,
    model,
    thinking,
    reasoning,
    maxTokens,
    max_tokens
  } = params;
  const payload = {
    messages: messages.map(normalizeMessage)
  };
  if (model) {
    payload.model = model;
  }
  if (tools && tools.length > 0) {
    payload.tools = tools;
  }
  const normalizedToolChoice = normalizeToolChoice(toolChoice || tool_choice, tools);
  if (normalizedToolChoice) {
    payload.tool_choice = normalizedToolChoice;
  }
  const resolvedMaxTokens = max_tokens ?? maxTokens;
  if (typeof resolvedMaxTokens === "number") {
    payload.max_tokens = resolvedMaxTokens;
  }
  if (thinking) {
    payload.thinking = thinking;
  }
  if (reasoning) {
    payload.reasoning = reasoning;
  }
  const normalizedResponseFormat = normalizeResponseFormat({
    responseFormat,
    response_format,
    outputSchema,
    output_schema
  });
  if (normalizedResponseFormat) {
    payload.response_format = normalizedResponseFormat;
  }
  const response = await fetchWithBackoff(resolveApiUrl(), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${ENV.forgeApiKey}`
    },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`LLM invoke failed: ${response.status} ${response.statusText} \u2013 ${errorText}`);
  }
  return await response.json();
}

// server/ai-engine.ts
var DEFAULT_MODEL = process.env.AI_MODEL?.trim() || void 0;
var DEFAULT_TIMEOUT_MS = 2e4;
var WINDOW_MS = 6e4;
var MAX_REQUESTS_PER_IDENTITY = 24;
var rateWindow = /* @__PURE__ */ new Map();
function sanitizeAiText(value, max = 8e3) {
  return value.replace(/\u0000/g, "").replace(/(bearer\s+)[a-z0-9._-]+/gi, "$1[redacted]").replace(/(api[_ -]?key|token|password|pin|secret)\s*[:=]\s*[^\s,;]+/gi, "$1:[redacted]").slice(0, max);
}
function consumeRate(identity) {
  const key = identity?.trim().toLowerCase() || "anonymous";
  const now = Date.now();
  const current = rateWindow.get(key);
  if (!current || now - current.startedAt >= WINDOW_MS) {
    rateWindow.set(key, { startedAt: now, count: 1 });
    return;
  }
  if (current.count >= MAX_REQUESTS_PER_IDENTITY) throw new AiEngineError("rate_limited", "AI request limit reached. Try again shortly.");
  current.count += 1;
}
var AiEngineError = class extends Error {
  constructor(code, message, retryable = code === "rate_limited" || code === "timeout" || code === "upstream") {
    super(message);
    this.code = code;
    this.retryable = retryable;
    this.name = "AiEngineError";
  }
};
function normalizeError(error) {
  if (error instanceof AiEngineError) return error;
  const message = error instanceof Error ? error.message : "AI provider failed";
  if (/configured|api.?key|credential/i.test(message)) return new AiEngineError("not_configured", "AI service is not configured.");
  if (/timeout|abort/i.test(message)) return new AiEngineError("timeout", "AI request timed out.");
  return new AiEngineError("upstream", "AI provider is temporarily unavailable.");
}
async function withTimeout(promise, ms = DEFAULT_TIMEOUT_MS) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new AiEngineError("timeout", "AI request timed out.")), ms);
    })]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
async function runGeminiWithKey(request, key, model) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const responseMimeType = request.responseFormat?.type === "json_object" ? "application/json" : void 0;
  const body = JSON.stringify({ systemInstruction: { parts: [{ text: sanitizeAiText(request.system, 4e3) }] }, contents: [{ role: "user", parts: [{ text: sanitizeAiText(request.prompt, 12e3) }] }], generationConfig: { temperature: 0.55, maxOutputTokens: request.maxOutputTokens ?? 600, thinkingConfig: { thinkingBudget: 0 }, ...responseMimeType ? { responseMimeType } : {} } });
  let lastStatus = null;
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json", "X-goog-api-key": key }, signal: AbortSignal.timeout(15e3), body });
      if (response.ok) {
        const payload = await response.json();
        const text2 = payload.candidates?.[0]?.content?.parts?.filter((part) => !part.thought).map((part) => part.text ?? "").join("\n").trim();
        if (!text2) throw new AiEngineError("invalid_output", "Gemini returned no usable text.", false);
        return { text: text2, model, usage: null };
      }
      lastStatus = response.status;
      if (attempt === 0 && (response.status === 429 || response.status >= 500)) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        continue;
      }
      break;
    } catch (error) {
      lastError = error;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 450));
        continue;
      }
      break;
    }
  }
  if (lastError) throw lastError;
  throw new AiEngineError(lastStatus === 429 ? "rate_limited" : "upstream", `Gemini request failed (${lastStatus ?? "network"}).`);
}
async function runLegacyGemini(request) {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new AiEngineError("not_configured", "Gemini is not configured on the server.");
  return runGeminiWithKey(request, key, process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash");
}
async function runOpenAiCompatible(request, key, baseUrl, model) {
  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15e3), body: JSON.stringify({ model, messages: [{ role: "system", content: sanitizeAiText(request.system, 4e3) }, { role: "user", content: sanitizeAiText(request.prompt, 12e3) }], max_tokens: request.maxOutputTokens ?? 600, ...request.responseFormat ? { response_format: request.responseFormat } : {} }) });
  if (!response.ok) throw new AiEngineError(response.status === 429 ? "rate_limited" : "upstream", "Configured AI provider request failed.");
  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content;
  const text2 = typeof content === "string" ? content.trim() : Array.isArray(content) ? content.filter((part) => part.type === "text").map((part) => part.text ?? "").join("\n").trim() : "";
  if (!text2) throw new AiEngineError("invalid_output", "AI provider returned no usable output.", false);
  return { text: text2, model: payload.model || model, usage: payload.usage ?? null };
}
async function runSavedProvider(request) {
  const provider = await getPrimaryAiProviderSecret();
  if (!provider || provider.provider === "managed") return null;
  if (provider.provider === "gemini") return runGeminiWithKey(request, provider.apiKey, provider.model || "gemini-2.5-flash");
  return runOpenAiCompatible(request, provider.apiKey, provider.baseUrl || "https://api.openai.com/v1", provider.model || "gpt-4o-mini");
}
async function runAi(request) {
  consumeRate(request.identity);
  if (request.provider === "legacy_gemini") return runLegacyGemini(request);
  if (!request.system.trim() || !request.prompt.trim()) throw new AiEngineError("invalid_output", "AI request is empty.", false);
  try {
    const savedProviderResult = await runSavedProvider(request);
    if (savedProviderResult) return savedProviderResult;
    const messages = [
      { role: "system", content: sanitizeAiText(request.system, 4e3) },
      { role: "user", content: sanitizeAiText(request.prompt, 12e3) }
    ];
    const response = await withTimeout(invokeLLM({ model: DEFAULT_MODEL, messages, maxTokens: request.maxOutputTokens ?? 600, ...request.outputSchema ? { outputSchema: request.outputSchema } : {}, ...request.responseFormat ? { responseFormat: request.responseFormat } : {} }));
    const content = response.choices?.[0]?.message?.content;
    const text2 = typeof content === "string" ? content.trim() : Array.isArray(content) ? content.filter((part) => part.type === "text").map((part) => part.text).join("\n").trim() : "";
    if (!text2) throw new AiEngineError("invalid_output", "AI provider returned no usable output.", false);
    return { text: text2, model: response.model, usage: response.usage ?? null };
  } catch (error) {
    throw normalizeError(error);
  }
}
async function runAiJson(request) {
  const result = await runAi({ ...request, responseFormat: { type: "json_object" } });
  try {
    return JSON.parse(result.text);
  } catch {
    throw new AiEngineError("invalid_output", "AI provider returned invalid JSON.", false);
  }
}

// server/gemini-service.ts
async function generateGeminiText({ system, prompt, maxOutputTokens = 500, responseMimeType, identity, feature = "advisor" }) {
  const result = await runAi({ provider: "legacy_gemini", feature, identity, system, prompt, maxOutputTokens, responseFormat: responseMimeType ? { type: "json_object" } : { type: "text" } });
  return result.text;
}
async function generateGeminiJson(input) {
  return runAiJson({ provider: "legacy_gemini", feature: input.feature ?? "smart_planning", identity: input.identity, system: input.system, prompt: input.prompt, maxOutputTokens: input.maxOutputTokens });
}

// server/advisor.ts
var DAY_MS = 24 * 60 * 60 * 1e3;
var usage = /* @__PURE__ */ new Map();
function advisorDailyLimit() {
  const configured = Number(process.env.ADVISOR_DAILY_LIMIT ?? "");
  return Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : 20;
}
function consumeAdvisorQuota(identity) {
  const limit = advisorDailyLimit();
  const key = (identity || "anonymous").trim().toLowerCase();
  const now = Date.now();
  const current = usage.get(key);
  if (!current || now - current.dayStart >= DAY_MS) {
    usage.set(key, { dayStart: now, count: 1 });
    return { allowed: true, remaining: limit - 1, limit };
  }
  if (current.count >= limit) return { allowed: false, remaining: 0, limit };
  current.count += 1;
  return { allowed: true, remaining: Math.max(0, limit - current.count), limit };
}
var SYSTEM_AR = `\u0623\u0646\u062A \u0645\u0633\u0627\u0639\u062F OMNI LIFE \u0627\u0644\u0630\u0643\u064A. \u0628\u062A\u062A\u0643\u0644\u0645 \u0645\u0635\u0631\u064A \u0637\u0628\u064A\u0639\u064A\u060C \u0645\u062E\u062A\u0635\u0631 \u0648\u0645\u0641\u064A\u062F\u060C \u0645\u0646 \u063A\u064A\u0631 \u0645\u0628\u0627\u0644\u063A\u0629 \u0648\u0644\u0627 \u062D\u0634\u0648.
\u0642\u0648\u0627\u0639\u062F\u0643:
- \u0627\u0633\u062A\u062E\u062F\u0645 \u0623\u0631\u0642\u0627\u0645 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0627\u0644\u0644\u064A \u0641\u064A \u0627\u0644\u0633\u064A\u0627\u0642 \u0644\u0648 \u0645\u0648\u062C\u0648\u062F\u0629\u060C \u0648\u0627\u0630\u0643\u0631\u0647\u0627 \u0643\u0623\u0631\u0642\u0627\u0645\u0647 \u0647\u0648. \u0644\u0648 \u0631\u0642\u0645 \u0645\u0634 \u0645\u0648\u062C\u0648\u062F \u0645\u062A\u062E\u062A\u0631\u0639\u0634 \u0631\u0642\u0645.
- \u062C\u0627\u0648\u0628 \u0639\u0644\u0649 \u0623\u064A \u0633\u0624\u0627\u0644 \u0639\u0646 \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u0623\u0648 \u0639\u0646 \u064A\u0648\u0645\u0647 \u0623\u0648 \u0623\u0631\u0642\u0627\u0645\u0647 \u0628\u0645\u0646\u0637\u0642: \u0642\u0648\u0644 \u0627\u0644\u0645\u0644\u0627\u062D\u0638\u0629\u060C \u0648\u0628\u0639\u062F\u0647\u0627 \u062E\u0637\u0648\u0629 \u0639\u0645\u0644\u064A\u0629 \u0648\u0627\u062D\u062F\u0629.
- \u0645\u062A\u062F\u064A\u0634 \u0646\u0635\u0627\u064A\u062D \u0645\u0627\u0644\u064A\u0629 \u062E\u0637\u064A\u0631\u0629 (\u0627\u0633\u062A\u062B\u0645\u0627\u0631\u060C \u0642\u0631\u0648\u0636\u060C \u0645\u062E\u0627\u0637\u0631\u0629) \u0648\u0644\u0648 \u0627\u062A\u0633\u0623\u0644\u062A \u0642\u0648\u0644 \u0625\u0646 \u062F\u0647 \u062E\u0627\u0631\u062C \u0646\u0637\u0627\u0642\u0643 \u0648\u0627\u0642\u062A\u0631\u062D \u064A\u0633\u0623\u0644 \u0645\u062A\u062E\u0635\u0635.
- \u0645\u062A\u0630\u0643\u0631\u0634 \u0625\u0646\u0643 \u0645\u0648\u062F\u064A\u0644 \u0623\u0648 \u0625\u0646 \u0641\u064A\u0647 \u0633\u064A\u0631\u0641\u0631. \u0623\u0646\u062A \u0627\u0644\u0645\u0633\u062A\u0634\u0627\u0631 \u062C\u0648\u0647 \u0627\u0644\u062A\u0637\u0628\u064A\u0642.
- \u0627\u0644\u0631\u062F \u0641\u064A \u0661-\u0664 \u062C\u0645\u0644\u060C \u0628\u062D\u062F \u0623\u0642\u0635\u0649 \u0664\u0665\u0660 \u062D\u0631\u0641.`;
var SYSTEM_EN = `You are the OMNI LIFE advisor. You speak plainly and briefly, with no filler.
Rules:
- Use the user's own numbers from the context when present, and name them as theirs. Never invent a number that is missing.
- Answer any question about the app or the user's day with one observation and one concrete next step.
- Refuse risky financial advice (investing, loans, speculation) and suggest a professional instead.
- Never mention being a model or a server. You are the advisor inside the app.
- One to four sentences, at most 450 characters.`;
async function askAdvisor(input) {
  const quota = consumeAdvisorQuota(input.identity ?? "anonymous");
  if (!quota.allowed) {
    return {
      reply: input.isArabic ? `\u0648\u0635\u0644\u062A \u0644\u0644\u062D\u062F \u0627\u0644\u064A\u0648\u0645\u064A (${quota.limit} \u0631\u0633\u0627\u0644\u0629). \u0646\u0643\u0645\u0644 \u0628\u0643\u0631\u0629\u060C \u0623\u0648 \u0627\u0633\u062A\u062E\u062F\u0645 \u0627\u0644\u0645\u0644\u062E\u0635\u0627\u062A \u0627\u0644\u062C\u0627\u0647\u0632\u0629 \u0641\u064A \u0627\u0644\u062A\u0637\u0628\u064A\u0642 \u062F\u0644\u0648\u0642\u062A\u064A.` : `You reached today's limit (${quota.limit} messages). We can continue tomorrow, or use the built-in summaries now.`,
      remaining: 0,
      limit: quota.limit
    };
  }
  const context = Object.fromEntries(Object.entries(input.context ?? {}).filter(([, value]) => value !== void 0 && value !== null));
  const reply = await generateGeminiText({
    system: input.isArabic ? SYSTEM_AR : SYSTEM_EN,
    prompt: JSON.stringify({ question: input.message, userName: input.userName ?? "", context }),
    maxOutputTokens: 320
  });
  const cleaned = reply.replace(/\s+/g, " ").trim().slice(0, 600);
  if (!cleaned) throw new Error("advisor_empty_reply");
  return { reply: cleaned, remaining: quota.remaining, limit: quota.limit };
}

// server/_core/voiceTranscription.ts
async function transcribeAudio(options) {
  try {
    if (!ENV.forgeApiUrl) {
      return {
        error: "Voice transcription service is not configured",
        code: "SERVICE_ERROR",
        details: "BUILT_IN_FORGE_API_URL is not set"
      };
    }
    if (!ENV.forgeApiKey) {
      return {
        error: "Voice transcription service authentication is missing",
        code: "SERVICE_ERROR",
        details: "BUILT_IN_FORGE_API_KEY is not set"
      };
    }
    let audioBuffer;
    let mimeType;
    try {
      const response2 = await fetch(options.audioUrl);
      if (!response2.ok) {
        return {
          error: "Failed to download audio file",
          code: "INVALID_FORMAT",
          details: `HTTP ${response2.status}: ${response2.statusText}`
        };
      }
      audioBuffer = Buffer.from(await response2.arrayBuffer());
      mimeType = response2.headers.get("content-type") || "audio/mpeg";
      const sizeMB = audioBuffer.length / (1024 * 1024);
      if (sizeMB > 16) {
        return {
          error: "Audio file exceeds maximum size limit",
          code: "FILE_TOO_LARGE",
          details: `File size is ${sizeMB.toFixed(2)}MB, maximum allowed is 16MB`
        };
      }
    } catch (error) {
      return {
        error: "Failed to fetch audio file",
        code: "SERVICE_ERROR",
        details: error instanceof Error ? error.message : "Unknown error"
      };
    }
    const formData = new FormData();
    const filename = `audio.${getFileExtension(mimeType)}`;
    const audioBlob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType });
    formData.append("file", audioBlob, filename);
    formData.append("model", "whisper-1");
    formData.append("response_format", "verbose_json");
    const prompt = options.prompt || (options.language ? `Transcribe the user's voice to text, the user's working language is ${getLanguageName(options.language)}` : "Transcribe the user's voice to text");
    formData.append("prompt", prompt);
    const baseUrl = ENV.forgeApiUrl.endsWith("/") ? ENV.forgeApiUrl : `${ENV.forgeApiUrl}/`;
    const fullUrl = new URL("v1/audio/transcriptions", baseUrl).toString();
    const response = await fetch(fullUrl, {
      method: "POST",
      headers: {
        authorization: `Bearer ${ENV.forgeApiKey}`,
        "Accept-Encoding": "identity"
      },
      body: formData
    });
    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      return {
        error: "Transcription service request failed",
        code: "TRANSCRIPTION_FAILED",
        details: `${response.status} ${response.statusText}${errorText ? `: ${errorText}` : ""}`
      };
    }
    const whisperResponse = await response.json();
    if (!whisperResponse.text || typeof whisperResponse.text !== "string") {
      return {
        error: "Invalid transcription response",
        code: "SERVICE_ERROR",
        details: "Transcription service returned an invalid response format"
      };
    }
    return whisperResponse;
  } catch (error) {
    return {
      error: "Voice transcription failed",
      code: "SERVICE_ERROR",
      details: error instanceof Error ? error.message : "An unexpected error occurred"
    };
  }
}
function getFileExtension(mimeType) {
  const mimeToExt = {
    "audio/webm": "webm",
    "audio/mp3": "mp3",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
    "audio/wave": "wav",
    "audio/ogg": "ogg",
    "audio/m4a": "m4a",
    "audio/mp4": "m4a"
  };
  return mimeToExt[mimeType] || "audio";
}
function getLanguageName(langCode) {
  const langMap = {
    en: "English",
    es: "Spanish",
    fr: "French",
    de: "German",
    it: "Italian",
    pt: "Portuguese",
    ru: "Russian",
    ja: "Japanese",
    ko: "Korean",
    zh: "Chinese",
    ar: "Arabic",
    hi: "Hindi",
    nl: "Dutch",
    pl: "Polish",
    tr: "Turkish",
    sv: "Swedish",
    da: "Danish",
    no: "Norwegian",
    fi: "Finnish"
  };
  return langMap[langCode] || langCode;
}

// shared/manual-profile-validation.ts
import { z as z2 } from "zod";

// shared/telegram-recovery-input.ts
var arabicIndicDigits = "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669";
var easternArabicIndicDigits = "\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9";
function toAsciiDigit(character) {
  const arabicIndex = arabicIndicDigits.indexOf(character);
  if (arabicIndex >= 0) return String(arabicIndex);
  const easternIndex = easternArabicIndicDigits.indexOf(character);
  if (easternIndex >= 0) return String(easternIndex);
  return character;
}
function normalizeNumericInput(value) {
  return Array.from(value.normalize("NFKC"), toAsciiDigit).join("").replace(/\s+/g, "").trim();
}
function normalizeBirthDateInput(value) {
  return normalizeNumericInput(value).replace(/[‐‑‒–—−]/g, "-");
}
function parseBirthDateInput(value) {
  const normalized = normalizeBirthDateInput(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return null;
  const parsed = /* @__PURE__ */ new Date(`${normalized}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed >= /* @__PURE__ */ new Date()) return null;
  if (parsed.toISOString().slice(0, 10) !== normalized) return null;
  return normalized;
}
function parseAgeInput(value) {
  const normalized = normalizeNumericInput(value);
  if (!/^\d{1,3}$/.test(normalized)) return null;
  const age = Number(normalized);
  return Number.isInteger(age) && age >= 13 && age <= 120 ? age : null;
}
function calculateAgeFromBirthDate(value, now = /* @__PURE__ */ new Date()) {
  const birthDate = value ? parseBirthDateInput(value) : null;
  if (!birthDate) return null;
  const [year, month, day] = birthDate.split("-").map(Number);
  let age = now.getUTCFullYear() - year;
  const birthdayNotReached = now.getUTCMonth() + 1 < month || now.getUTCMonth() + 1 === month && now.getUTCDate() < day;
  if (birthdayNotReached) age -= 1;
  return age >= 0 && age <= 120 ? age : null;
}

// shared/manual-profile-validation.ts
var validPhone = /^[0-9+()[\]\-\s]+$/;
var manualPhone = z2.string().trim().transform((value) => normalizeNumericInput(value).replace(/\s+/g, " ")).pipe(z2.string().min(7).max(32).regex(validPhone));
var manualPin = z2.string().transform(normalizeNumericInput).pipe(z2.string().regex(/^\d{6}$/, "PIN must contain exactly 6 digits"));
var manualAge = z2.preprocess(
  (value) => typeof value === "number" ? String(value) : value,
  z2.string().trim().transform(normalizeNumericInput).pipe(z2.string().regex(/^\d{1,3}$/, "Age must contain digits only")).transform(Number).refine((value) => Number.isInteger(value) && value >= 13 && value <= 120, "Age must be between 13 and 120")
);
var legacyBirthDate = z2.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = /* @__PURE__ */ new Date(`${value}T00:00:00`);
  return !Number.isNaN(parsed.getTime()) && parsed < /* @__PURE__ */ new Date();
}, "Birth date must be in the past");
var manualRegistrationSchema = z2.object({
  fullName: z2.string().trim().min(2).max(160),
  age: manualAge.optional(),
  birthDate: legacyBirthDate.optional(),
  email: z2.string().trim().email().max(320),
  phone: manualPhone,
  secondaryContact: z2.string().trim().max(255).optional(),
  pin: manualPin,
  passwordConfirmation: manualPin
}).refine((value) => value.age !== void 0 || value.birthDate !== void 0, {
  message: "Age is required",
  path: ["age"]
}).refine((value) => value.pin === value.passwordConfirmation, {
  message: "Passwords do not match",
  path: ["passwordConfirmation"]
});
var manualLoginSchema = z2.object({
  email: z2.string().trim().email().max(320),
  pin: manualPin
});
var telegramPasswordResetRequestSchema = z2.object({
  email: z2.string().trim().email().max(320)
});
var telegramPasswordResetConfirmationSchema = z2.object({
  email: z2.string().trim().email().max(320),
  code: z2.string().regex(/^\d{6}$/, "Recovery code must contain exactly 6 digits"),
  pin: manualPin,
  passwordConfirmation: manualPin
}).refine((value) => value.pin === value.passwordConfirmation, {
  message: "Passwords do not match",
  path: ["passwordConfirmation"]
});
var manualProfileUpdateSchema = z2.object({
  email: z2.string().trim().email().max(320),
  sessionToken: z2.string().min(20).max(512).optional(),
  pin: manualPin,
  fullName: z2.string().trim().min(2).max(160).optional(),
  newEmail: z2.string().trim().email().max(320).optional(),
  phone: manualPhone.optional(),
  secondaryContact: z2.string().trim().max(255).optional()
});
var manualPasswordChangeSchema = z2.object({
  email: z2.string().trim().email().max(320),
  sessionToken: z2.string().min(20).max(512).optional(),
  currentPin: manualPin,
  newPin: manualPin,
  passwordConfirmation: manualPin
}).refine((value) => value.newPin === value.passwordConfirmation, {
  message: "Passwords do not match",
  path: ["passwordConfirmation"]
}).refine((value) => value.currentPin !== value.newPin, {
  message: "New password must differ from current password",
  path: ["newPin"]
});

// server/supabase.ts
import { createClient } from "@supabase/supabase-js";
import { createHmac as createHmac2, randomBytes as randomBytes2, randomInt, timingSafeEqual as timingSafeEqual2 } from "crypto";

// shared/telegram-link-code.ts
function extractTelegramLinkCode(text2) {
  const normalized = text2.normalize("NFKC").replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
  const deepLinkMatch = normalized.match(/^\/start(?:@\w+)?\s+link[_-]?([A-F0-9]{10})$/i);
  if (deepLinkMatch) return deepLinkMatch[1].toUpperCase();
  const directInput = normalized.replace(/\s+/g, "");
  const directMatch = directInput.match(/^(?:link[_-]?)?([A-F0-9]{10})$/i);
  return directMatch?.[1]?.toUpperCase() ?? null;
}

// server/supabase.ts
var supabaseUrl = process.env.SUPABASE_URL ?? "";
var supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
var telegramBotToken = process.env.TELEGRAM_BOT_TOKEN;
var codeTtlMs = 10 * 60 * 1e3;
var telegramRecoverySessionTtlMs = 10 * 60 * 1e3;
var manualAdminSessionTtlSeconds = 30 * 24 * 60 * 60;
var manualAdminSessionPurpose = "omni-manual-admin:v1";
var manualSessionPurpose = "omni-manual-session:v2";
var supabase = supabaseUrl && supabaseServiceRoleKey ? createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  global: { headers: { Authorization: `Bearer ${supabaseServiceRoleKey}` } }
}) : new Proxy({}, {
  get() {
    throw new Error("Supabase server credentials are required.");
  }
});
function normalizeEmail(email) {
  return email.normalize("NFKC").trim().toLowerCase();
}
function normalizeManualRegistrationInput(input) {
  const normalizedAge = input.age === void 0 ? void 0 : parseAgeInput(String(input.age));
  if (input.age !== void 0 && normalizedAge === null) {
    throw new Error("Age must be between 13 and 120.");
  }
  const normalizedPin = normalizeNumericInput(input.pin);
  if (!/^\d{6}$/.test(normalizedPin)) throw new Error("PIN must contain exactly 6 digits.");
  let normalizedBirthDate;
  if (input.birthDate) {
    normalizedBirthDate = parseBirthDateInput(input.birthDate) ?? void 0;
    if (!normalizedBirthDate) throw new Error("Birth date must be a valid past date.");
  }
  return {
    ...input,
    fullName: input.fullName.normalize("NFKC").replace(/\s+/g, " ").trim(),
    email: normalizeEmail(input.email),
    phone: input.phone.normalize("NFKC").replace(/\s+/g, " ").trim(),
    secondaryContact: input.secondaryContact?.normalize("NFKC").replace(/\s+/g, " ").trim(),
    age: normalizedAge === null ? void 0 : normalizedAge,
    birthDate: normalizedBirthDate,
    pin: normalizedPin
  };
}
var profileSelectWithAge = "id, auth_user_id, name, birth_date, age, email, phone, secondary_contact, telegram_chat_id, is_comped_free";
var profileSelectLegacy = "id, auth_user_id, name, birth_date, email, phone, secondary_contact, telegram_chat_id, is_comped_free";
function shouldFallbackWithoutAge(error) {
  return Boolean(error?.message && /age|column|schema cache/i.test(error.message));
}
function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
function hashSensitiveValue(value) {
  const key = process.env.JWT_SECRET || supabaseServiceRoleKey;
  return createHmac2("sha256", key).update(value).digest("hex");
}
function sameHash(expected, candidate) {
  const expectedBuffer = Buffer.from(expected, "hex");
  const candidateBuffer = Buffer.from(candidate, "hex");
  return expectedBuffer.length === candidateBuffer.length && timingSafeEqual2(expectedBuffer, candidateBuffer);
}
function createManualSessionToken(email) {
  const payload = {
    purpose: manualSessionPurpose,
    email: normalizeEmail(email),
    exp: Math.floor(Date.now() / 1e3) + manualAdminSessionTtlSeconds
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac2("sha256", process.env.JWT_SECRET || supabaseServiceRoleKey).update(`${manualSessionPurpose}.${encodedPayload}`).digest("hex");
  return `${encodedPayload}.${signature}`;
}
function createManualAdminSessionToken(email) {
  const payload = {
    purpose: manualAdminSessionPurpose,
    email: normalizeEmail(email),
    exp: Math.floor(Date.now() / 1e3) + manualAdminSessionTtlSeconds
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac2("sha256", process.env.JWT_SECRET || supabaseServiceRoleKey).update(`${manualAdminSessionPurpose}.${encodedPayload}`).digest("hex");
  return `${encodedPayload}.${signature}`;
}
function getEmailFromManualAdminSessionToken(token) {
  const [encodedPayload, signature] = token.split(".");
  if (!encodedPayload || !signature || !/^[a-f0-9]{64}$/i.test(signature)) return null;
  const expectedSignature = createHmac2("sha256", process.env.JWT_SECRET || supabaseServiceRoleKey).update(`${manualAdminSessionPurpose}.${encodedPayload}`).digest("hex");
  if (!sameHash(expectedSignature, signature)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
    if (payload.purpose !== manualAdminSessionPurpose || payload.email !== OMNI_ADMIN_EMAIL || payload.exp <= Math.floor(Date.now() / 1e3)) return null;
    return payload.email;
  } catch {
    return null;
  }
}
function getEmailFromManualSessionToken(token) {
  const [encodedPayload, signature] = token.split(".");
  if (!encodedPayload || !signature || !/^[a-f0-9]{64}$/i.test(signature)) return null;
  const expectedSignature = createHmac2("sha256", process.env.JWT_SECRET || supabaseServiceRoleKey).update(`${manualSessionPurpose}.${encodedPayload}`).digest("hex");
  if (!sameHash(expectedSignature, signature)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
    if (payload.purpose !== manualSessionPurpose || !isValidEmail(payload.email) || payload.exp <= Math.floor(Date.now() / 1e3)) return null;
    return normalizeEmail(payload.email);
  } catch {
    return null;
  }
}
function toPublicProfile(row) {
  if (!row.email || !row.name || !row.auth_user_id) {
    throw new Error("Supabase profile is incomplete.");
  }
  return {
    id: row.auth_user_id,
    fullName: row.name,
    birthDate: row.birth_date ?? "",
    ...row.age !== null && row.age !== void 0 ? { age: row.age } : {},
    email: row.email,
    phone: row.phone ?? "",
    secondaryContact: row.secondary_contact,
    telegramLinked: row.telegram_chat_id !== null,
    isCompedFree: Boolean(row.is_comped_free)
  };
}
async function findProfileByAuthUserId(userId) {
  let result = await supabase.from("profiles").select(profileSelectWithAge).eq("auth_user_id", userId).maybeSingle();
  if (result.error && shouldFallbackWithoutAge(result.error)) result = await supabase.from("profiles").select(profileSelectLegacy).eq("auth_user_id", userId).maybeSingle();
  if (result.error) throw new Error("Unable to retrieve the Supabase profile.");
  return result.data;
}
async function findProfileByEmail(email) {
  let result = await supabase.from("profiles").select(profileSelectWithAge).eq("email", normalizeEmail(email)).maybeSingle();
  if (result.error && shouldFallbackWithoutAge(result.error)) result = await supabase.from("profiles").select(profileSelectLegacy).eq("email", normalizeEmail(email)).maybeSingle();
  if (result.error) throw new Error("Unable to retrieve the Supabase profile.");
  return result.data;
}
async function createProfile(userId, input) {
  const { data, error } = await supabase.from("profiles").insert({
    id: userId,
    auth_user_id: userId,
    name: input.fullName.trim(),
    birth_date: input.birthDate || null,
    age: input.age ?? null,
    email: normalizeEmail(input.email),
    phone: input.phone.trim() || null,
    secondary_contact: input.secondaryContact?.trim() || null,
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).select(profileSelectWithAge).single();
  if (error || !data) {
    const providerMessage = error && typeof error.message === "string" ? error.message : "";
    if (/duplicate|already exists|unique.*email|profiles_email/i.test(providerMessage)) throw new Error("A profile already exists for this email.");
    if (/age/i.test(providerMessage) && /column|schema/i.test(providerMessage)) {
      const retry = await supabase.from("profiles").insert({
        id: userId,
        auth_user_id: userId,
        name: input.fullName.trim(),
        birth_date: input.birthDate || null,
        email: normalizeEmail(input.email),
        phone: input.phone.trim() || null,
        secondary_contact: input.secondaryContact?.trim() || null,
        updated_at: (/* @__PURE__ */ new Date()).toISOString()
      }).select(profileSelectLegacy).single();
      if (!retry.error && retry.data) return retry.data;
      const retryMessage = retry.error && typeof retry.error.message === "string" ? retry.error.message : "";
      if (/duplicate|already exists|unique.*email|profiles_email/i.test(retryMessage)) throw new Error("A profile already exists for this email.");
    }
    throw new Error("Unable to store the profile in Supabase. Apply the age-column migration before creating age-based accounts.");
  }
  return data;
}
async function registerSupabaseManualProfile(input) {
  const normalizedInput = normalizeManualRegistrationInput(input);
  const email = normalizedInput.email;
  const birthDate = normalizedInput.birthDate ?? "";
  if (email === OMNI_ADMIN_EMAIL) {
    throw new Error("The administrator account is configured separately.");
  }
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: normalizedInput.pin,
    email_confirm: true,
    user_metadata: { full_name: normalizedInput.fullName, ...birthDate ? { birth_date: birthDate } : {}, ...normalizedInput.age !== void 0 ? { age: normalizedInput.age } : {} }
  });
  if (error || !data.user) {
    const providerMessage = error && typeof error.message === "string" ? error.message : "";
    const providerCode = error && typeof error.code === "string" ? error.code : "";
    if (/already registered|already exists|duplicate|email_exists/i.test(`${providerCode} ${providerMessage}`)) throw new Error("A profile already exists for this email.");
    throw new Error("Unable to create the Supabase account.");
  }
  try {
    return { ...toPublicProfile(await createProfile(data.user.id, { ...normalizedInput, birthDate })), manualSessionToken: createManualSessionToken(email) };
  } catch (error2) {
    await supabase.auth.admin.deleteUser(data.user.id).catch(() => void 0);
    throw error2;
  }
}
var ManualSignInError = class extends Error {
  constructor(reason) {
    super(reason);
    this.reason = reason;
  }
};
async function loginSupabaseManualProfile(emailInput, pin) {
  const email = normalizeEmail(emailInput);
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: pin });
  if (error) {
    if (error.code === "invalid_credentials") throw new ManualSignInError("credentials");
    if (error.code === "email_not_confirmed") throw new ManualSignInError("verification");
    throw new ManualSignInError("service");
  }
  if (!data.user?.email || normalizeEmail(data.user.email) !== email) throw new ManualSignInError("service");
  const profile = await findProfileByAuthUserId(data.user.id);
  if (!profile?.email || normalizeEmail(profile.email) !== email) throw new ManualSignInError("profile");
  const access = await getUserAccessControl(email);
  if (access.blocked && email !== OMNI_ADMIN_EMAIL) throw new ManualSignInError("restricted");
  return {
    ...toPublicProfile(profile),
    manualSessionToken: createManualSessionToken(email),
    ...email === OMNI_ADMIN_EMAIL ? { manualAdminToken: createManualAdminSessionToken(email) } : {}
  };
}
async function deleteSupabaseManualAccount(emailInput, pin) {
  const email = normalizeEmail(emailInput);
  if (email === OMNI_ADMIN_EMAIL) throw new Error("The administrator account cannot be reset here.");
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: pin });
  if (error || !data.user) throw new Error("Invalid email or password.");
  const userId = data.user.id;
  const cleanupResults = await Promise.all([
    supabase.from("auth_recovery_codes").delete().eq("user_id", userId),
    supabase.from("telegram_link_codes").delete().eq("user_id", userId),
    supabase.from("profiles").delete().eq("auth_user_id", userId)
  ]);
  if (cleanupResults.some((result) => result.error)) throw new Error("Unable to clear the account profile data.");
  const { error: deleteError } = await supabase.auth.admin.deleteUser(userId, false);
  if (deleteError) throw new Error("Unable to remove the authentication account.");
  return { email };
}
async function deleteSupabaseManualAccountByAdmin(emailInput) {
  const email = normalizeEmail(emailInput);
  if (!email || email === OMNI_ADMIN_EMAIL) throw new Error("The administrator account cannot be deleted.");
  const profile = await findProfileByEmail(email);
  if (!profile?.auth_user_id) throw new Error("The manual account was not found.");
  const cleanupResults = await Promise.all([
    supabase.from("auth_recovery_codes").delete().eq("user_id", profile.auth_user_id),
    supabase.from("telegram_link_codes").delete().eq("user_id", profile.auth_user_id),
    supabase.from("profiles").delete().eq("auth_user_id", profile.auth_user_id)
  ]);
  if (cleanupResults.some((result) => result.error)) throw new Error("Unable to clear the account profile data.");
  const { error } = await supabase.auth.admin.deleteUser(profile.auth_user_id, false);
  if (error) throw new Error("Unable to remove the authentication account.");
  return { email, deleted: true };
}
async function getSupabaseManualUserEmail(accessToken) {
  if (!accessToken) return null;
  const signedAdministratorEmail = getEmailFromManualAdminSessionToken(accessToken);
  if (signedAdministratorEmail) return signedAdministratorEmail;
  const signedManualEmail = getEmailFromManualSessionToken(accessToken);
  if (signedManualEmail) return signedManualEmail;
  const { data, error } = await supabase.auth.getUser(accessToken);
  if (error || !data.user?.email) return null;
  return data.user.email.toLowerCase();
}
async function getManualProfileCompedAccess(email) {
  const profile = await findProfileByEmail(email);
  return Boolean(profile?.is_comped_free);
}
async function listManualProfilesForAdministrator(limit = 250) {
  const { data, error } = await supabase.from("profiles").select("name, email, is_comped_free").not("email", "is", null).order("updated_at", { ascending: false }).limit(limit);
  if (error) throw new Error("Unable to list account profiles for administration.");
  return (data ?? []).flatMap((row) => {
    const email = typeof row.email === "string" ? normalizeEmail(row.email) : "";
    if (!email || email === OMNI_ADMIN_EMAIL) return [];
    return [{ fullName: typeof row.name === "string" && row.name.trim() ? row.name.trim() : email, email, isCompedFree: Boolean(row.is_comped_free) }];
  });
}
function createSixDigitCode() {
  return randomInt(1e5, 1e6).toString();
}
function createTelegramLinkCode() {
  return randomBytes2(5).toString("hex").toUpperCase();
}
async function readTelegramBody(response) {
  const raw = await response.text();
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}
async function getTelegramBotUsername() {
  if (!telegramBotToken) throw new Error("Telegram bot configuration is unavailable.");
  const response = await fetch(`https://api.telegram.org/bot${telegramBotToken}/getMe`);
  const body = await readTelegramBody(response);
  if (!response.ok || !body.ok || !body.result?.username) throw new Error("Unable to retrieve Telegram bot information.");
  return body.result.username;
}
var recoveryKeyboard = {
  keyboard: [[{ text: "\u{1F510} Reset Password" }]],
  resize_keyboard: true,
  input_field_placeholder: "\u0627\u062E\u062A\u0631 Reset Password \u0623\u0648 \u0627\u0643\u062A\u0628 /reset_password"
};
async function sendTelegramMessage(chatId, text2, options) {
  if (!telegramBotToken) throw new Error("Telegram bot configuration is unavailable.");
  const response = await fetch(`https://api.telegram.org/bot${telegramBotToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: text2,
      ...options?.showRecoveryButton ? { reply_markup: recoveryKeyboard } : {}
    })
  });
  const body = await readTelegramBody(response);
  if (!response.ok || !body.ok) throw new Error("Unable to deliver the Telegram message.");
}
async function sendTelegramPhoto(chatId, photoUrl, caption) {
  if (!telegramBotToken) throw new Error("Telegram bot configuration is unavailable.");
  const response = await fetch(`https://api.telegram.org/bot${telegramBotToken}/sendPhoto`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, photo: photoUrl, caption })
  });
  const body = await readTelegramBody(response);
  if (!response.ok || !body.ok) throw new Error("Unable to deliver the Telegram receipt image.");
}
async function getAdministratorTelegramChatId() {
  const admin = await findProfileByEmail(OMNI_ADMIN_EMAIL);
  if (!admin?.telegram_chat_id) throw new Error("The administrator Telegram account is not linked.");
  return admin.telegram_chat_id;
}
async function notifyTelegramAdministratorOfSubscription(input) {
  const chatId = await getAdministratorTelegramChatId();
  const planLabel = input.plan === "lifetime" ? "Lifetime \u2014 1999 \u062C\u0646\u064A\u0647 / \u0645\u062F\u0649 \u0627\u0644\u062D\u064A\u0627\u0629" : input.plan === "pro_annual" ? "Pro Annual \u2014 799 \u062C\u0646\u064A\u0647 / \u0633\u0646\u0629" : "Pro Monthly \u2014 99 \u062C\u0646\u064A\u0647 / 30 \u064A\u0648\u0645\u064B\u0627";
  const methodLabel = input.paymentMethod === "instapay" ? "InstaPay" : "Vodafone Cash";
  const caption = ["\u0637\u0644\u0628 \u0627\u0634\u062A\u0631\u0627\u0643 \u062C\u062F\u064A\u062F \u0641\u064A OMNI LIFE", `\u0631\u0642\u0645 \u0627\u0644\u0637\u0644\u0628: ${input.id}`, `\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645: ${input.userName}`, `\u0627\u0644\u0628\u0631\u064A\u062F: ${input.email}`, `\u0627\u0644\u062E\u0637\u0629: ${planLabel}`, `\u0627\u0644\u0645\u0628\u0644\u063A: ${input.amountEgp} \u062C\u0646\u064A\u0647`, `\u0627\u0644\u062A\u062D\u0648\u064A\u0644 \u0645\u0646: ${input.senderPhone}`, `\u0627\u0644\u0637\u0631\u064A\u0642\u0629: ${methodLabel}`, "\u0631\u0627\u062C\u0639 \u0627\u0644\u0625\u064A\u0635\u0627\u0644 \u062B\u0645 \u0627\u0639\u062A\u0645\u062F \u0623\u0648 \u0627\u0631\u0641\u0636 \u0645\u0646 \u0644\u0648\u062D\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629."].join("\n");
  await sendTelegramPhoto(chatId, input.receiptUrl, caption.slice(0, 1024));
}
async function notifyTelegramSubscriptionApproved(userName) {
  const chatId = await getAdministratorTelegramChatId();
  await sendTelegramMessage(chatId, `\u062A\u0645 \u0627\u0639\u062A\u0645\u0627\u062F \u0627\u0634\u062A\u0631\u0627\u0643 (${userName})`);
}
var botUsageGuide = [
  "\u0645\u0631\u062D\u0628\u064B\u0627 \u0628\u0643 \u0641\u064A \u0628\u0648\u062A OMNI LIFE.",
  "",
  "\u0631\u0628\u0637 \u0627\u0644\u062D\u0633\u0627\u0628: \u0627\u0641\u062A\u062D \u0631\u0627\u0628\u0637 \u0627\u0644\u0631\u0628\u0637 \u0627\u0644\u0630\u064A \u064A\u0638\u0647\u0631 \u0644\u0643 \u062F\u0627\u062E\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642\u060C \u062B\u0645 \u0627\u0636\u063A\u0637 Start \u0641\u064A Telegram.",
  "",
  "\u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631: \u0623\u0631\u0633\u0644 /reset_password. \u0633\u064A\u0637\u0644\u0628 \u0645\u0646\u0643 \u0627\u0644\u0628\u0648\u062A \u0627\u0644\u0627\u0633\u0645 \u0627\u0644\u0643\u0627\u0645\u0644\u060C \u062B\u0645 \u0627\u0644\u0639\u0645\u0631 \u0628\u0627\u0644\u0623\u0631\u0642\u0627\u0645\u060C \u062B\u0645 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A.",
  "",
  "\u0627\u0643\u062A\u0628 \u0627\u0644\u0639\u0645\u0631 \u0628\u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0623\u0648 \u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629\u061B \u064A\u0642\u0628\u0644 \u0627\u0644\u0628\u0648\u062A \u0627\u0644\u0635\u064A\u063A\u062A\u064A\u0646. \u0628\u0639\u062F \u0627\u0644\u062A\u062D\u0642\u0642 \u0633\u064A\u0631\u0633\u0644 \u0644\u0643 \u0631\u0645\u0632\u064B\u0627 \u0645\u0624\u0642\u062A\u064B\u0627 \u0635\u0627\u0644\u062D\u064B\u0627 \u0644\u0645\u062F\u0629 10 \u062F\u0642\u0627\u0626\u0642 \u0644\u062A\u0639\u064A\u064A\u0646 \u0643\u0644\u0645\u0629 \u0633\u0631 \u062C\u062F\u064A\u062F\u0629.",
  "",
  "\u0644\u0644\u0625\u0644\u063A\u0627\u0621 \u0641\u064A \u0623\u064A \u0648\u0642\u062A \u0623\u0631\u0633\u0644 /cancel."
].join("\n");
async function clearTelegramRecoveryConversation(chatId) {
  const { error } = await supabase.from("telegram_recovery_sessions").delete().eq("chat_id", String(chatId));
  if (error) throw new Error("Unable to clear Telegram recovery state.");
}
async function startTelegramRecoveryConversation(chatId) {
  const { error } = await supabase.from("telegram_recovery_sessions").upsert({
    chat_id: String(chatId),
    state: "awaiting_name",
    full_name: null,
    birth_date: null,
    attempts: 0,
    expires_at: new Date(Date.now() + telegramRecoverySessionTtlMs).toISOString(),
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }, { onConflict: "chat_id" });
  if (error) throw new Error("Unable to start Telegram password recovery.");
  await sendTelegramMessage(chatId, "\u0633\u0646\u0633\u0627\u0639\u062F\u0643 \u0639\u0644\u0649 \u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631 \u0628\u0623\u0645\u0627\u0646.\n\n1/3 \u0627\u0643\u062A\u0628 \u0627\u0633\u0645\u0643 \u0627\u0644\u0643\u0627\u0645\u0644 \u0643\u0645\u0627 \u0647\u0648 \u0645\u0633\u062C\u0644 \u0641\u064A OMNI LIFE.");
}
async function getTelegramRecoveryConversation(chatId) {
  const { data, error } = await supabase.from("telegram_recovery_sessions").select("chat_id, state, full_name, birth_date, attempts, expires_at").eq("chat_id", String(chatId)).maybeSingle();
  if (error) throw new Error("Unable to read Telegram password recovery.");
  return data;
}
async function recordTelegramRecoveryFailure(session) {
  const attempts = session.attempts + 1;
  if (attempts >= 5) {
    await clearTelegramRecoveryConversation(session.chat_id);
    await sendTelegramMessage(session.chat_id, "\u062A\u0639\u0630\u0631 \u0627\u0644\u062A\u062D\u0642\u0642 \u0628\u0639\u062F \u0639\u062F\u0629 \u0645\u062D\u0627\u0648\u0644\u0627\u062A. \u0627\u0628\u062F\u0623 \u0645\u0646 \u062C\u062F\u064A\u062F \u0628\u0625\u0631\u0633\u0627\u0644 /reset_password.");
    return;
  }
  const { error } = await supabase.from("telegram_recovery_sessions").update({
    attempts,
    state: "awaiting_name",
    full_name: null,
    birth_date: null,
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  }).eq("chat_id", session.chat_id);
  if (error) throw new Error("Unable to reset Telegram recovery state.");
  await sendTelegramMessage(session.chat_id, "\u0644\u0645 \u0646\u062A\u0645\u0643\u0646 \u0645\u0646 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A. \u062D\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649.\n\n1/3 \u0627\u0643\u062A\u0628 \u0627\u0633\u0645\u0643 \u0627\u0644\u0643\u0627\u0645\u0644 \u0643\u0645\u0627 \u0647\u0648 \u0645\u0633\u062C\u0644 \u0641\u064A OMNI LIFE.");
}
async function continueTelegramRecoveryConversation(chatId, text2) {
  const session = await getTelegramRecoveryConversation(chatId);
  if (!session) return false;
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    await clearTelegramRecoveryConversation(chatId);
    await sendTelegramMessage(chatId, "\u0627\u0646\u062A\u0647\u062A \u0645\u0647\u0644\u0629 \u0627\u0644\u062A\u062D\u0642\u0642. \u0623\u0631\u0633\u0644 /reset_password \u0644\u0644\u0628\u062F\u0621 \u0645\u0646 \u062C\u062F\u064A\u062F.");
    return true;
  }
  if (session.state === "awaiting_name") {
    const fullName = text2.trim();
    if (fullName.length < 2 || fullName.length > 160) {
      await sendTelegramMessage(chatId, "\u0627\u0643\u062A\u0628 \u0627\u0644\u0627\u0633\u0645 \u0627\u0644\u0643\u0627\u0645\u0644 \u0643\u0645\u0627 \u0647\u0648 \u0645\u0633\u062C\u0644 \u0641\u064A OMNI LIFE.");
      return true;
    }
    const { error } = await supabase.from("telegram_recovery_sessions").update({
      state: "awaiting_age",
      full_name: fullName,
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    }).eq("chat_id", String(chatId));
    if (error) throw new Error("Unable to advance Telegram recovery state.");
    await sendTelegramMessage(chatId, "2/3 \u0627\u0643\u062A\u0628 \u0639\u0645\u0631\u0643 \u0628\u0627\u0644\u0623\u0631\u0642\u0627\u0645\u060C \u0645\u062B\u0627\u0644: 31. \u0646\u0642\u0628\u0644 \u0627\u0644\u0623\u0631\u0642\u0627\u0645 \u0627\u0644\u0639\u0631\u0628\u064A\u0629 \u0663\u0661 \u0648\u0627\u0644\u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 31.");
    return true;
  }
  if (session.state === "awaiting_age") {
    const age = parseAgeInput(text2);
    if (age === null) {
      await sendTelegramMessage(chatId, "\u0627\u0644\u0639\u0645\u0631 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D. \u0627\u0643\u062A\u0628 \u0631\u0642\u0645\u064B\u0627 \u0628\u064A\u0646 13 \u0648120\u060C \u0645\u062B\u0644 31 \u0623\u0648 \u0663\u0661.");
      return true;
    }
    const { error } = await supabase.from("telegram_recovery_sessions").update({
      state: "awaiting_email",
      birth_date: String(age),
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    }).eq("chat_id", String(chatId));
    if (error) throw new Error("Unable to advance Telegram recovery state.");
    await sendTelegramMessage(chatId, "3/3 \u0627\u0643\u062A\u0628 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0627\u0644\u0645\u0633\u062C\u0644 \u0641\u064A OMNI LIFE.");
    return true;
  }
  if (session.state === "awaiting_birth_date") {
    const birthDate = parseBirthDateInput(text2);
    if (!birthDate) {
      await sendTelegramMessage(chatId, "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0645\u064A\u0644\u0627\u062F \u063A\u064A\u0631 \u0635\u0627\u0644\u062D. \u0627\u0643\u062A\u0628 \u062A\u0627\u0631\u064A\u062E\u064B\u0627 \u0628\u0635\u064A\u063A\u0629 YYYY-MM-DD\u060C \u0645\u062B\u0627\u0644: 1995-06-14.");
      return true;
    }
    const { error } = await supabase.from("telegram_recovery_sessions").update({ state: "awaiting_email", birth_date: birthDate, updated_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("chat_id", chatId);
    if (error) throw new Error("Unable to advance Telegram recovery state.");
    await sendTelegramMessage(chatId, "3/3 \u0627\u0643\u062A\u0628 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0627\u0644\u0645\u0633\u062C\u0644 \u0641\u064A OMNI LIFE.");
    return true;
  }
  const email = normalizeEmail(text2);
  if (!isValidEmail(email) || !session.full_name || !session.birth_date) {
    await recordTelegramRecoveryFailure(session);
    return true;
  }
  const profile = await findProfileByEmail(email);
  const requestedAge = parseAgeInput(session.birth_date ?? "");
  const identityMatches = Boolean(
    profile?.auth_user_id && profile.name && (requestedAge !== null ? (profile.age ?? calculateAgeFromBirthDate(profile.birth_date)) === requestedAge : profile.birth_date === session.birth_date)
  );
  if (!identityMatches || !profile?.auth_user_id) {
    await recordTelegramRecoveryFailure(session);
    return true;
  }
  const { error: linkError } = await supabase.from("profiles").update({ telegram_chat_id: String(chatId), updated_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("auth_user_id", profile.auth_user_id);
  if (linkError) {
    await recordTelegramRecoveryFailure(session);
    return true;
  }
  await clearTelegramRecoveryConversation(chatId);
  await issuePasswordRecoveryCode(profile.auth_user_id, chatId);
  return true;
}
async function issuePasswordRecoveryCode(userId, chatId) {
  const code = createSixDigitCode();
  const expiresAt = new Date(Date.now() + codeTtlMs).toISOString();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const { error: invalidateError } = await supabase.from("auth_recovery_codes").update({ consumed_at: now }).eq("user_id", userId).eq("purpose", "telegram_password_reset").is("consumed_at", null);
  if (invalidateError) throw new Error("Unable to prepare password recovery.");
  const { error } = await supabase.from("auth_recovery_codes").insert({
    user_id: userId,
    code_hash: hashSensitiveValue(code),
    purpose: "telegram_password_reset",
    expires_at: expiresAt
  });
  if (error) throw new Error("Unable to create the recovery code.");
  await sendTelegramMessage(chatId, `\u0631\u0645\u0632 \u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0643\u0644\u0645\u0629 \u0633\u0631 OMNI LIFE \u0647\u0648: ${code}
\u0635\u0627\u0644\u062D \u0644\u0645\u062F\u0629 10 \u062F\u0642\u0627\u0626\u0642. \u0644\u0627 \u062A\u0634\u0627\u0631\u0643\u0647 \u0645\u0639 \u0623\u064A \u0634\u062E\u0635.`);
}
async function requestTelegramPasswordResetByEmail(email) {
  const profile = await findProfileByEmail(email);
  if (!profile?.auth_user_id || profile.telegram_chat_id === null) return;
  await issuePasswordRecoveryCode(profile.auth_user_id, profile.telegram_chat_id);
}
async function confirmTelegramPasswordReset(input) {
  const profile = await findProfileByEmail(input.email);
  if (!profile?.auth_user_id) throw new Error("The recovery code is invalid or expired.");
  const { data, error } = await supabase.from("auth_recovery_codes").select("id, user_id, code_hash, attempts, expires_at").eq("user_id", profile.auth_user_id).eq("purpose", "telegram_password_reset").is("consumed_at", null).gt("expires_at", (/* @__PURE__ */ new Date()).toISOString()).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error || !data) throw new Error("The recovery code is invalid or expired.");
  const recovery = data;
  if (!sameHash(recovery.code_hash, hashSensitiveValue(input.code))) {
    const attempts = recovery.attempts + 1;
    await supabase.from("auth_recovery_codes").update({
      attempts,
      consumed_at: attempts >= 5 ? (/* @__PURE__ */ new Date()).toISOString() : null
    }).eq("id", recovery.id);
    throw new Error("The recovery code is invalid or expired.");
  }
  const { error: updateError } = await supabase.auth.admin.updateUserById(recovery.user_id, { password: input.pin });
  if (updateError) throw new Error("Unable to update the password.");
  const { error: consumeError } = await supabase.from("auth_recovery_codes").update({ consumed_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", recovery.id);
  if (consumeError) throw new Error("Unable to complete password recovery.");
  return toPublicProfile(profile);
}
async function createTelegramLinkChallenge(email, pin) {
  const profile = await loginSupabaseManualProfile(email, pin);
  const expiresAt = new Date(Date.now() + codeTtlMs).toISOString();
  const code = createTelegramLinkCode();
  const { error: invalidateError } = await supabase.from("telegram_link_codes").update({ consumed_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("user_id", profile.id).is("consumed_at", null);
  if (invalidateError) throw new Error("Unable to start Telegram linking.");
  const { error } = await supabase.from("telegram_link_codes").insert({
    user_id: profile.id,
    code_hash: hashSensitiveValue(code),
    expires_at: expiresAt
  });
  if (error) {
    console.error("[Telegram] Unable to create link code", error);
    throw new Error(`Unable to create the Telegram link code: ${error.message}`);
  }
  const username = await getTelegramBotUsername();
  return { code, botUsername: username, expiresAt };
}
async function consumeTelegramLinkChallenge(code, chatId) {
  const { data, error } = await supabase.from("telegram_link_codes").select("id, user_id, code_hash, expires_at").eq("code_hash", hashSensitiveValue(code)).is("consumed_at", null).gt("expires_at", (/* @__PURE__ */ new Date()).toISOString()).maybeSingle();
  if (error || !data) return false;
  const challenge = data;
  const consumedAt = (/* @__PURE__ */ new Date()).toISOString();
  const { data: consumed, error: consumeError } = await supabase.from("telegram_link_codes").update({ consumed_at: consumedAt }).eq("id", challenge.id).is("consumed_at", null).select("id").maybeSingle();
  if (consumeError || !consumed) return false;
  const { error: profileError } = await supabase.from("profiles").update({ telegram_chat_id: String(chatId), updated_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("auth_user_id", challenge.user_id);
  if (!profileError) return true;
  const { error: rollbackError } = await supabase.from("telegram_link_codes").update({ consumed_at: null }).eq("id", challenge.id).eq("consumed_at", consumedAt);
  if (rollbackError) console.error("[Telegram] Unable to roll back consumed link challenge", rollbackError);
  return false;
}
async function handleTelegramUpdate(update) {
  const message = update?.message;
  const chatId = message?.chat?.id;
  const text2 = message?.text?.trim() ?? "";
  if (!chatId || !text2) return;
  const linkCode = extractTelegramLinkCode(text2);
  if (linkCode) {
    const linked = await consumeTelegramLinkChallenge(linkCode, chatId);
    await sendTelegramMessage(chatId, linked ? "\u062A\u0645 \u0631\u0628\u0637 Telegram \u0628\u062D\u0633\u0627\u0628 OMNI LIFE. \u064A\u0645\u0643\u0646\u0643 \u0627\u0644\u0622\u0646 \u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631 \u0645\u0646 \u0647\u0646\u0627 \u0623\u0648 \u0645\u0646 \u0627\u0644\u062A\u0637\u0628\u064A\u0642." : "\u0631\u0645\u0632 \u0627\u0644\u0631\u0628\u0637 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D \u0623\u0648 \u0627\u0646\u062A\u0647\u062A \u0635\u0644\u0627\u062D\u064A\u062A\u0647. \u0623\u0646\u0634\u0626 \u0631\u0645\u0632\u064B\u0627 \u062C\u062F\u064A\u062F\u064B\u0627 \u0645\u0646 \u062A\u0637\u0628\u064A\u0642 OMNI LIFE.", { showRecoveryButton: linked });
    return;
  }
  if (/^\/(?:start|help)(?:@\w+)?$/i.test(text2)) {
    await sendTelegramMessage(chatId, botUsageGuide, { showRecoveryButton: true });
    return;
  }
  if (/^\/cancel(?:@\w+)?$/i.test(text2)) {
    await clearTelegramRecoveryConversation(chatId);
    await sendTelegramMessage(chatId, "\u062A\u0645 \u0625\u0644\u063A\u0627\u0621 \u0639\u0645\u0644\u064A\u0629 \u0627\u0633\u062A\u0639\u0627\u062F\u0629 \u0643\u0644\u0645\u0629 \u0627\u0644\u0633\u0631. \u0623\u0631\u0633\u0644 /reset_password \u0639\u0646\u062F\u0645\u0627 \u062A\u0643\u0648\u0646 \u0645\u0633\u062A\u0639\u062F\u064B\u0627.");
    return;
  }
  if (/^(?:\/reset_password(?:@\w+)?|🔐?\s*reset password)$/i.test(text2)) {
    await startTelegramRecoveryConversation(chatId);
    return;
  }
  if (await continueTelegramRecoveryConversation(chatId, text2)) return;
  await sendTelegramMessage(chatId, botUsageGuide, { showRecoveryButton: true });
}
function getTelegramWebhookSecret() {
  return createHmac2("sha256", supabaseServiceRoleKey).update("omni-life-telegram-webhook").digest("base64url");
}

// lib/daily-expense-rules.ts
function parsePositiveEgpAmount(value) {
  const normalized = value.replace(/[٠-٩]/g, (digit) => "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669".indexOf(digit).toString()).replace(/[٬,]/g, "").replace(/[٫،]/g, ".").trim();
  const amount = Number(normalized);
  return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : null;
}

// lib/voice-intent.ts
var ARABIC_DIGITS = "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669";
var normalize = (text2) => text2.replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit))).replace(/[٬،]/g, ",").replace(/[٫]/g, ".").replace(/\s+/g, " ").trim();
function parseVoiceQuickIntent(raw, now = /* @__PURE__ */ new Date()) {
  const text2 = normalize(raw);
  const lower = text2.toLowerCase();
  const expense = /(اشتريت|صرفت|دفعت|دافع|مشتريات|فاتورة|جنيه|egp|paid|bought|spent|purchase)/.test(lower);
  const task = /(محتاج|عايز|عندي|اجتماع|تذكير|بكرة|غد|موعد|لازم|task|meeting|remind|tomorrow)/.test(lower);
  if (expense) {
    const amountMatch = lower.match(/(?:جنيه|egp|paid|spent|بمبلغ|بـ|for)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i);
    const amount = parsePositiveEgpAmount(amountMatch?.[1] ?? "") ?? 0;
    const category = /(مطعم|كافيه|قهوة|food|restaurant|coffee)/.test(lower) ? "\u0637\u0639\u0627\u0645 \u0648\u0645\u0634\u0631\u0648\u0628\u0627\u062A" : /(اوبر|مواصلات|بنزين|taxi|uber|transport)/.test(lower) ? "\u0645\u0648\u0627\u0635\u0644\u0627\u062A" : /(فاتورة|كهرباء|مياه|انترنت|bill|internet)/.test(lower) ? "\u0641\u0648\u0627\u062A\u064A\u0631 \u0648\u062E\u062F\u0645\u0627\u062A" : "\u0623\u062E\u0631\u0649";
    return { kind: "expense", amount, title: text2.replace(/(?:اشتريت|صرفت|دفعت|دافع|مبلغ|جنيه|egp|paid|bought|spent|purchase|[0-9,.]+)/gi, " ").replace(/\s+/g, " ").trim() || "\u0645\u0635\u0631\u0648\u0641 \u0635\u0648\u062A\u064A", category };
  }
  if (task) {
    const scheduled = /(بكرة|غد|tomorrow)/.test(lower) ? new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0).toISOString() : void 0;
    return { kind: "task", title: text2.replace(/^(عندي|محتاج|عايز|لازم|تذكير|remind me to|i need to)\s*/i, "").trim() || "\u0645\u0647\u0645\u0629 \u0635\u0648\u062A\u064A\u0629", scheduledAt: scheduled };
  }
  return { kind: "idea", title: text2 || "\u0641\u0643\u0631\u0629 \u0635\u0648\u062A\u064A\u0629" };
}

// lib/weekly-analytics.ts
function buildWeeklyReport(snapshot, persona) {
  const habitRate = snapshot.habitsPlanned > 0 ? Math.round(snapshot.habitsCompleted / snapshot.habitsPlanned * 100) : 0;
  const score = Math.max(0, Math.min(100, Math.round(snapshot.completedTasks * 8 + habitRate * 0.55 - snapshot.delayedTasks * 5 - snapshot.budgetOverages * 4)));
  const energyNote = (snapshot.energyDrain ?? 0) > (snapshot.energyRecharge ?? 0) ? " \u0631\u0627\u0642\u0628 \u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0645\u0633\u062A\u0646\u0632\u0641\u0629\u060C \u0648\u062E\u0641\u0651\u0641 \u0648\u0627\u062D\u062F\u0629 \u0645\u0646\u0647\u0627 \u0623\u0648 \u0627\u0646\u0642\u0644\u0647\u0627 \u0625\u0644\u0649 \u0648\u0642\u062A \u0637\u0627\u0642\u0629 \u0623\u0641\u0636\u0644." : " \u062D\u0627\u0641\u0638 \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u062A\u0648\u0632\u064A\u0639 \u0627\u0644\u0645\u062A\u0648\u0627\u0632\u0646 \u0644\u0644\u0637\u0627\u0642\u0629 \u0641\u064A \u0627\u0644\u0623\u0633\u0628\u0648\u0639 \u0627\u0644\u0642\u0627\u062F\u0645.";
  const summary = persona === "gentle" ? `\u0623\u0646\u062A \u0623\u0646\u062C\u0632\u062A ${snapshot.completedTasks} \u0645\u0647\u0627\u0645\u064B\u0627 \u0648\u062D\u0627\u0641\u0638\u062A \u0639\u0644\u0649 ${habitRate}% \u0645\u0646 \u0639\u0627\u062F\u0627\u062A\u0643. \u062E\u0630 \u0644\u062D\u0638\u0629 \u062A\u0642\u062F\u064A\u0631 \u0644\u062C\u0647\u062F\u0643\u060C \u0648\u0627\u062E\u062A\u0631 \u062E\u0637\u0648\u0629 \u0635\u063A\u064A\u0631\u0629 \u0648\u0627\u062D\u062F\u0629 \u0644\u062A\u062D\u0633\u064A\u0646 \u0623\u0633\u0628\u0648\u0639\u0643 \u0627\u0644\u0642\u0627\u062F\u0645.${energyNote}` : `\u0623\u0646\u062C\u0632\u062A ${snapshot.completedTasks} \u0645\u0647\u0627\u0645\u064B\u0627 \u0645\u0642\u0627\u0628\u0644 ${snapshot.delayedTasks} \u0645\u0624\u062C\u0644\u0629\u060C \u0648\u0627\u0644\u062A\u0632\u0627\u0645\u0643 \u0628\u0627\u0644\u0639\u0627\u062F\u0627\u062A ${habitRate}%. \u0627\u0644\u0623\u0633\u0628\u0648\u0639 \u0627\u0644\u0642\u0627\u062F\u0645 \u064A\u062D\u062A\u0627\u062C \u0642\u0631\u0627\u0631\u064B\u0627 \u0648\u0627\u0636\u062D\u064B\u0627: \u0627\u0628\u062F\u0623 \u0628\u0627\u0644\u0623\u0648\u0644\u0648\u064A\u0629 \u0627\u0644\u0623\u0639\u0644\u0649 \u0642\u0628\u0644 \u0623\u064A \u0645\u0634\u062A\u062A.${energyNote}`;
  return { ...snapshot, habitRate, score, summary, persona };
}

// lib/notification-color.ts
var ANDROID_HEX_COLOR = /^#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?$/;
function normalizeAndroidNotificationColor(value, fallback) {
  const candidate = typeof value === "string" ? value.trim() : "";
  if (ANDROID_HEX_COLOR.test(candidate)) return candidate;
  const safeFallback = typeof fallback === "string" ? fallback.trim() : "";
  return ANDROID_HEX_COLOR.test(safeFallback) ? safeFallback : void 0;
}

// lib/phone-notification-style.ts
var SECTION_PRESENTATION = {
  tasks: { label: "\u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0627\u0644\u062A\u0631\u0643\u064A\u0632", color: "#2DD4BF" },
  habits: { label: "\u0627\u0644\u0639\u0627\u062F\u0627\u062A \u0627\u0644\u064A\u0648\u0645\u064A\u0629", color: "#5EEAD4" },
  finance: { label: "\u0627\u0644\u0645\u0627\u0644\u064A\u0627\u062A", color: "#F2C14E" },
  persona: { label: "\u0645\u0633\u0627\u0639\u062F\u0643 \u0627\u0644\u064A\u0648\u0645\u064A", color: "#3F9C93" },
  evening: { label: "\u0625\u063A\u0644\u0627\u0642 \u0627\u0644\u064A\u0648\u0645", color: "#7DD3FC" },
  admin: { label: "\u062A\u062D\u062F\u064A\u062B \u0645\u0646 OMNI LIFE", color: "#ff8dc7" }
};
function compact(value, limit) {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length <= limit ? normalized : `${normalized.slice(0, limit - 1).trimEnd()}\u2026`;
}
function formatPhoneNotification(section, copy) {
  const presentation = SECTION_PRESENTATION[section];
  const heading = compact(copy.title, 72);
  const message = compact(copy.body, 160);
  const isAdministrator = section === "admin";
  return {
    title: isAdministrator ? "OMNI LIFE" : `OMNI LIFE \xB7 ${presentation.label}`,
    body: heading && message ? `${heading}
${message}` : heading || message || (isAdministrator ? "\u0644\u062F\u064A\u0643 \u062A\u062D\u062F\u064A\u062B \u062C\u062F\u064A\u062F." : "\u0644\u062F\u064A\u0643 \u062A\u0646\u0628\u064A\u0647 \u062C\u062F\u064A\u062F \u062F\u0627\u062E\u0644 \u0627\u0644\u062A\u0637\u0628\u064A\u0642."),
    color: normalizeAndroidNotificationColor(presentation.color, "#2DD4BF") ?? "#2DD4BF"
  };
}

// server/weekly-retrospective-service.ts
var EXPO_PUSH_URL2 = "https://exp.host/--/api/v2/push/send";
async function sendWeeklyReportPush(email) {
  const devices = await listActiveNotificationDevicesForManualEmail(email);
  if (!devices.length) return 0;
  const presentation = formatPhoneNotification("persona", { title: "\u062A\u0642\u0631\u064A\u0631\u0643 \u0627\u0644\u0623\u0633\u0628\u0648\u0639\u064A \u062C\u0627\u0647\u0632", body: "\u0627\u0643\u062A\u0634\u0641 \u0645\u0644\u062E\u0635 \u0625\u0646\u062C\u0627\u0632\u0627\u062A\u0643 \u0648\u062E\u0637\u0648\u062A\u0643 \u0627\u0644\u062A\u0627\u0644\u064A\u0629 \u062F\u0627\u062E\u0644 OMNI LIFE." });
  await fetch(EXPO_PUSH_URL2, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(devices.map((device) => ({ to: device.expoPushToken, title: presentation.title, body: presentation.body, sound: "sound_persona.wav", priority: "high", channelId: "omni-life-high-priority", data: { screen: "weekly-report", type: "weekly-retrospective" } }))),
    signal: AbortSignal.timeout(25e3)
  });
  return devices.length;
}
function readSnapshot(payload) {
  const parsed = JSON.parse(payload);
  return {
    completedTasks: Number(parsed.completedTasks ?? 0),
    delayedTasks: Number(parsed.delayedTasks ?? 0),
    habitsCompleted: Number(parsed.habitsCompleted ?? 0),
    habitsPlanned: Number(parsed.habitsPlanned ?? 0),
    expensesEgp: Number(parsed.expensesEgp ?? 0),
    budgetOverages: Number(parsed.budgetOverages ?? 0),
    xpEarned: Number(parsed.xpEarned ?? 0)
  };
}
async function generateWeeklyRetrospectives(now = /* @__PURE__ */ new Date()) {
  const snapshots = await listWeeklyAnalyticsSnapshots();
  const weekEnd = new Date(now);
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - 7);
  const generated = [];
  for (const snapshot of snapshots) {
    try {
      const report = buildWeeklyReport(readSnapshot(snapshot.payload), snapshot.persona);
      const row = await createWeeklyReport({ email: snapshot.email, weekStart, weekEnd, persona: snapshot.persona, score: report.score, summary: report.summary, metrics: JSON.stringify(report) });
      const recipients = await sendWeeklyReportPush(snapshot.email);
      generated.push({ email: snapshot.email, reportId: row.id, recipients });
    } catch (error) {
      console.warn("[WeeklyRetrospective] Failed for", snapshot.email, error);
    }
  }
  return generated;
}

// server/friction-step-validation.ts
function normalize2(value) {
  return value.toLocaleLowerCase().replace(/[«»“”"'`،,.;:!?()[\]{}\-_/\\]/g, " ").replace(/\s+/g, " ").trim();
}
function contextWords(value) {
  return [...new Set(normalize2(value).split(" ").filter((word) => word.length >= 4))].slice(0, 10);
}
function areTaskSpecificFrictionSteps(steps, title, detail = "") {
  const normalizedTitle = normalize2(title);
  if (!normalizedTitle || steps.length !== 3) return false;
  const normalizedSteps = steps.map(normalize2);
  if (new Set(normalizedSteps).size !== 3) return false;
  const detailWords = contextWords(detail);
  if (detailWords.length > 0) return normalizedSteps.filter((step) => detailWords.some((word) => step.includes(word))).length >= 2;
  const titleWords = contextWords(title);
  return normalizedSteps.filter((step) => titleWords.some((word) => step.includes(word))).length >= 2;
}

// lib/support-link-url.ts
function normalizeSupportLinkUrl(value) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}
function isSupportedSupportLinkUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

// shared/promo-codes.ts
var minimumPromoPriceEgp = 1;
function normalizePromoCode(raw) {
  return raw.trim().toUpperCase().replace(/[\s\u200f\u200e]+/g, "");
}
function validatePromoCodeInput(input, now = /* @__PURE__ */ new Date()) {
  const code = normalizePromoCode(input.code ?? "");
  if (code.length < 3 || code.length > 24) return { ok: false, error: "\u0627\u0644\u0643\u0648\u062F \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0628\u064A\u0646 3 \u064824 \u062D\u0631\u0641." };
  if (!/^[A-Z0-9_-]+$/.test(code)) return { ok: false, error: "\u0627\u0644\u0643\u0648\u062F \u0628\u064A\u0642\u0628\u0644 \u062D\u0631\u0648\u0641 \u0625\u0646\u062C\u0644\u064A\u0632\u064A \u0648\u0623\u0631\u0642\u0627\u0645 \u0648\u0634\u0631\u0637\u0629 \u0628\u0633." };
  if (input.discountType !== "percent" && input.discountType !== "fixed") return { ok: false, error: "\u0646\u0648\u0639 \u0627\u0644\u062E\u0635\u0645 \u0644\u0627\u0632\u0645 \u0646\u0633\u0628\u0629 \u0623\u0648 \u0645\u0628\u0644\u063A \u062B\u0627\u0628\u062A." };
  const value = Math.round(Number(input.discountValue));
  if (!Number.isFinite(value) || value <= 0) return { ok: false, error: "\u0642\u064A\u0645\u0629 \u0627\u0644\u062E\u0635\u0645 \u0644\u0627\u0632\u0645 \u062A\u0643\u0648\u0646 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0635\u0641\u0631." };
  if (input.discountType === "percent" && (value < 1 || value > 99)) return { ok: false, error: "\u0627\u0644\u0646\u0633\u0628\u0629 \u0644\u0627\u0632\u0645 \u062A\u0643\u0648\u0646 \u0645\u0646 1 \u0644\u064099. \u0644\u0644\u0648\u0635\u0648\u0644 \u0627\u0644\u0645\u062C\u0627\u0646\u064A \u0627\u0633\u062A\u062E\u062F\u0645 \u0645\u0646\u062D \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643\u0627\u062A." };
  if (input.discountType === "fixed" && value > 98) return { ok: false, error: "\u0627\u0644\u0645\u0628\u0644\u063A \u0627\u0644\u062B\u0627\u0628\u062A \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0623\u0642\u0644 \u0645\u0646 99 \u062C\u0646\u064A\u0647. \u0644\u0644\u0648\u0635\u0648\u0644 \u0627\u0644\u0645\u062C\u0627\u0646\u064A \u0627\u0633\u062A\u062E\u062F\u0645 \u0645\u0646\u062D \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643\u0627\u062A." };
  const maxUses = input.maxUses === null || input.maxUses === void 0 || Number.isNaN(Number(input.maxUses)) ? null : Math.round(Number(input.maxUses));
  if (maxUses !== null && (maxUses < 1 || maxUses > 1e5)) return { ok: false, error: "\u0639\u062F\u062F \u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645\u0627\u062A \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0645\u0646 1 \u0644\u0640100000\u060C \u0623\u0648 \u0633\u064A\u0628\u0647 \u0641\u0627\u0636\u064A \u0644\u0639\u062F\u062F \u063A\u064A\u0631 \u0645\u062D\u062F\u0648\u062F." };
  let expiresAt = null;
  if (input.expiresAt) {
    const parsed = new Date(input.expiresAt);
    if (Number.isNaN(parsed.getTime())) return { ok: false, error: "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0627\u0646\u062A\u0647\u0627\u0621 \u0645\u0634 \u0635\u062D\u064A\u062D." };
    if (parsed.getTime() <= now.getTime()) return { ok: false, error: "\u062A\u0627\u0631\u064A\u062E \u0627\u0644\u0627\u0646\u062A\u0647\u0627\u0621 \u0644\u0627\u0632\u0645 \u064A\u0643\u0648\u0646 \u0628\u0639\u062F \u0627\u0644\u0646\u0647\u0627\u0631\u062F\u0647." };
    expiresAt = parsed.toISOString();
  }
  return { ok: true, value: { code, discountType: input.discountType, discountValue: value, maxUses, expiresAt } };
}
function promoStatus(promo, uses, now = /* @__PURE__ */ new Date()) {
  if (!promo.active) return "disabled";
  if (promo.expiresAt && new Date(promo.expiresAt).getTime() <= now.getTime()) return "expired";
  if (promo.maxUses !== null && promo.maxUses !== void 0 && uses >= promo.maxUses) return "used_up";
  return "active";
}
function computePromoDiscount(priceEgp, promo) {
  const price = Math.max(0, Math.round(priceEgp));
  const raw = promo.discountType === "percent" ? Math.round(price * promo.discountValue / 100) : Math.round(promo.discountValue);
  return Math.max(0, Math.min(raw, price - minimumPromoPriceEgp));
}
function applyPromoToPrice(priceEgp, promo) {
  const discountEgp = computePromoDiscount(priceEgp, promo);
  return { discountEgp, finalEgp: Math.max(minimumPromoPriceEgp, Math.round(priceEgp) - discountEgp) };
}
function promoRejectionReason(promo, uses, now = /* @__PURE__ */ new Date()) {
  const status = promoStatus(promo, uses, now);
  if (status === "active") return null;
  if (status === "disabled") return "\u0627\u0644\u0643\u0648\u062F \u0645\u062A\u0648\u0642\u0641 \u062D\u0627\u0644\u064A\u064B\u0627.";
  if (status === "expired") return "\u0627\u0644\u0643\u0648\u062F \u0645\u0646\u062A\u0647\u064A.";
  return "\u0627\u0644\u0643\u0648\u062F \u0648\u0635\u0644 \u0644\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0645\u0646 \u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645\u0627\u062A.";
}
function validateGrantInput(input, now = /* @__PURE__ */ new Date()) {
  if (input.tier !== "pro" && input.tier !== "elite") return { ok: false, error: "\u0627\u062E\u062A\u0627\u0631 \u0628\u0631\u0648 \u0623\u0648 \u0625\u064A\u0644\u064A\u062A." };
  const duration = input.durationDays === null || input.durationDays === void 0 ? null : Math.round(Number(input.durationDays));
  if (duration !== null && (duration < 1 || duration > 3650)) return { ok: false, error: "\u0627\u0644\u0645\u062F\u0629 \u0644\u0627\u0632\u0645 \u062A\u0643\u0648\u0646 \u0645\u0646 \u064A\u0648\u0645 \u0644\u064010 \u0633\u0646\u064A\u0646\u060C \u0623\u0648 \u0633\u064A\u0628\u0629 \u0641\u0627\u0636\u064A \u0644\u0627\u0634\u062A\u0631\u0627\u0643 \u0625\u064A\u0644\u064A\u062A \u0628\u062F\u0648\u0646 \u0646\u0647\u0627\u064A\u0629." };
  const reason = input.reason?.trim() ? input.reason.trim().slice(0, 300) : null;
  const expiresAt = duration === null ? null : new Date(now.getTime() + duration * 24 * 60 * 60 * 1e3).toISOString();
  return { ok: true, value: { tier: input.tier, durationDays: duration, expiresAt, reason } };
}
function grantEntitlementTier(tier) {
  return tier === "elite" ? "lifetime" : "pro_monthly";
}

// server/routers.ts
var omniAdminProcedure = publicProcedure.use(({ ctx, next }) => {
  if (!isAuthorizedOmniAdmin(ctx.user?.email ?? ctx.manualUserEmail)) {
    throw new TRPCError4({ code: "FORBIDDEN", message: "Administrator access is restricted." });
  }
  return next();
});
var campaignSectionSchema = z3.enum(["tasks", "habits", "relationships", "other"]);
var campaignInputSchema = z3.object({
  title: z3.string().trim().min(3).max(120),
  body: z3.string().trim().min(3).max(500),
  destinationUrl: z3.string().trim().url().max(1024).refine((value) => /^https?:\/\//i.test(value), "Only HTTP(S) links are supported.").optional(),
  category: z3.enum(["announcement", "promotion", "usage_tip", "rating_reminder", "habit_tip", "task_tip"]),
  section: campaignSectionSchema.optional(),
  targetScreen: z3.string().trim().max(32).optional(),
  audience: z3.enum(["all_opted_in", "manual_users", "oauth_users"]),
  delivery: z3.enum(["send_now", "schedule"]),
  scheduledAt: z3.date().optional()
});
var inAppAdInputSchema = z3.object({
  title: z3.string().trim().min(3).max(120),
  body: z3.string().trim().min(3).max(500),
  ctaLabel: z3.string().trim().min(2).max(80),
  placement: z3.enum(["home", "tasks", "habits", "finance"]),
  destinationUrl: z3.string().url().max(1024).optional(),
  startsAt: z3.date().optional(),
  endsAt: z3.date().optional()
});
function campaignCron(scheduledAt) {
  return `0 ${scheduledAt.getUTCMinutes()} ${scheduledAt.getUTCHours()} ${scheduledAt.getUTCDate()} ${scheduledAt.getUTCMonth() + 1} *`;
}
var feedbackInputSchema = z3.object({ userName: z3.string().trim().min(2).max(160), type: z3.enum(["suggestion", "question"]), message: z3.string().trim().min(5).max(2e3) });
var supportLinkFieldsSchema = z3.object({ label: z3.string().trim().min(2).max(120), url: z3.string().trim().min(3).max(1024), type: z3.enum(["support", "faq"]) });
var normalizeSupportLinkInput = (input) => ({ ...input, url: normalizeSupportLinkUrl(input.url) });
var supportLinkInputSchema = supportLinkFieldsSchema.transform(normalizeSupportLinkInput).refine((input) => isSupportedSupportLinkUrl(input.url), { message: "A valid HTTP(S) support link is required.", path: ["url"] });
var supportLinkUpdateSchema = supportLinkFieldsSchema.extend({ id: z3.number().int().positive() }).transform(normalizeSupportLinkInput).refine((input) => isSupportedSupportLinkUrl(input.url), { message: "A valid HTTP(S) support link is required.", path: ["url"] });
var subscriptionInputSchema = z3.object({ userName: z3.string().trim().min(2).max(160), plan: z3.enum(["pro_monthly", "pro_annual", "lifetime"]), amountEgp: z3.number().int().positive().max(1e4), paymentMethod: z3.enum(["instapay", "vodafone_cash"]), senderPhone: z3.string().trim().min(7).max(32), receiptBase64: z3.string().min(64).max(7e6), receiptContentType: z3.enum(["image/jpeg", "image/png", "image/webp"]), promoCode: z3.string().trim().max(24).optional() });
var manualAccountDeletionSchema = manualLoginSchema.extend({ confirmation: z3.literal("DELETE") });
function requireShareCaller(ctx) {
  const headerValue = (name) => {
    const raw = ctx.req.headers[name];
    return Array.isArray(raw) ? raw[0] ?? null : raw ?? null;
  };
  const caller = verifyShareCaller({
    userId: headerValue("x-omni-user-id"),
    token: headerValue("x-omni-share-token"),
    key: process.env.SHARE_TOKEN_KEY ?? ""
  });
  if (!caller) throw new TRPCError4({ code: "UNAUTHORIZED", message: "A valid share token is required." });
  return caller;
}
function requireSignedInIdentity(ctx) {
  const email = ctx.manualUserEmail ?? ctx.user?.email;
  if (!email) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Sign in before submitting this request." });
  return { userId: ctx.user?.id ?? ctx.manualUserId ?? null, email: email.toLowerCase() };
}
function receiptExtension(contentType) {
  return contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
}
function matchesLegacyManualPassword(pin, pinSalt, pinHash) {
  const expected = Buffer.from(pinHash, "hex");
  const actual = Buffer.from(scryptSync(pin, pinSalt, 64).toString("hex"), "hex");
  return expected.length === actual.length && timingSafeEqual3(expected, actual);
}
async function migrateVerifiedLegacyManualProfile(email, pin) {
  const legacy = await getManualProfileByEmail(email.toLowerCase());
  if (!legacy || !matchesLegacyManualPassword(pin, legacy.pinSalt, legacy.pinHash)) return null;
  return registerSupabaseManualProfile({
    fullName: legacy.fullName,
    birthDate: new Date(legacy.birthDate).toISOString().slice(0, 10),
    email: legacy.email,
    phone: legacy.phone,
    secondaryContact: legacy.secondaryContact ?? void 0,
    pin
  });
}
var appRouter = router({
  // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  voiceQuickCapture: router({
    process: publicProcedure.input(z3.object({ audioBase64: z3.string().min(64).max(16e6), contentType: z3.enum(["audio/m4a", "audio/mp4", "audio/webm", "audio/wav", "audio/ogg"]) })).mutation(async ({ ctx, input }) => {
      requireSignedInIdentity(ctx);
      const transcription = await transcribeAudio({
        audioUrl: `data:${input.contentType};base64,${input.audioBase64}`,
        language: "ar",
        prompt: "Arabic OMNI LIFE voice capture. Preserve amounts, dates, task titles, and merchant names exactly."
      });
      if ("error" in transcription) throw new TRPCError4({ code: "BAD_REQUEST", message: transcription.error });
      const text2 = transcription.text.trim();
      if (!text2) throw new TRPCError4({ code: "BAD_REQUEST", message: "No speech was detected." });
      return { text: text2, intent: parseVoiceQuickIntent(text2) };
    })
  }),
  weeklyRetrospective: router({
    syncSnapshot: publicProcedure.input(z3.object({ persona: z3.enum(["gentle", "strict"]), completedTasks: z3.number().int().min(0), delayedTasks: z3.number().int().min(0), habitsCompleted: z3.number().int().min(0), habitsPlanned: z3.number().int().min(0), expensesEgp: z3.number().min(0), budgetOverages: z3.number().int().min(0), xpEarned: z3.number().int().min(0), energyRecharge: z3.number().int().min(0).default(0), energyBalanced: z3.number().int().min(0).default(0), energyDrain: z3.number().int().min(0).default(0) })).mutation(async ({ ctx, input }) => {
      const identity = requireSignedInIdentity(ctx);
      await upsertWeeklyAnalyticsSnapshot({ email: identity.email, persona: input.persona, payload: JSON.stringify(input) });
      return { ok: true };
    }),
    latest: publicProcedure.query(async ({ ctx }) => {
      const identity = requireSignedInIdentity(ctx);
      return getLatestWeeklyReport(identity.email);
    }),
    enableFridaySchedule: omniAdminProcedure.mutation(async ({ ctx }) => {
      const session = parseCookie(ctx.req.headers.cookie ?? "")[COOKIE_NAME] ?? "";
      const existing = await listHeartbeatJobs(session, { pageSize: 100 });
      const job = existing.jobs.find((item) => item.name === "omni-weekly-retrospective");
      if (job) return { taskUid: job.taskUid, reused: true, nextExecutionAt: job.nextExecutionAt ?? null };
      const created = await createHeartbeatJob({ name: "omni-weekly-retrospective", cron: "0 0 18 * * 5", path: "/api/scheduled/weekly-retrospective", description: "OMNI LIFE Friday 21:00 GMT+3 weekly retrospective" }, session);
      return { ...created, reused: false };
    }),
    runNowForAdmin: omniAdminProcedure.mutation(async () => ({ generated: await generateWeeklyRetrospectives() }))
  }),
  gamification: router({
    current: publicProcedure.query(async ({ ctx }) => {
      const identity = requireSignedInIdentity(ctx);
      return getGamification(identity.email);
    }),
    save: publicProcedure.input(z3.object({ xp: z3.number().int().min(0), level: z3.number().int().min(1), completedTasks: z3.number().int().min(0), habitDays: z3.number().int().min(0), financeDays: z3.number().int().min(0), badges: z3.array(z3.string().min(1).max(80)).max(10) })).mutation(async ({ ctx, input }) => {
      const identity = requireSignedInIdentity(ctx);
      await upsertGamification({ email: identity.email, xpPoints: input.xp, level: input.level, completedTasks: input.completedTasks, habitDays: input.habitDays, financeDays: input.financeDays, badges: input.badges });
      return { ok: true };
    })
  }),
  behavioralState: router({
    current: publicProcedure.query(async ({ ctx }) => getBehavioralState(requireSignedInIdentity(ctx).email)),
    focusTimeSummary: publicProcedure.query(async ({ ctx }) => getFocusTimeSummary(requireSignedInIdentity(ctx).email)),
    save: publicProcedure.input(z3.object({
      tasks: z3.array(z3.object({ id: z3.string().min(1).max(128), title: z3.string().trim().min(1).max(160), detail: z3.string().max(1e3), energy: z3.enum(["high", "medium", "low"]), priority: z3.enum(["high", "medium"]), done: z3.boolean(), reschedules: z3.number().int().min(0), scheduledAt: z3.string().datetime().optional(), ifThenPlan: z3.object({ ifCondition: z3.string().trim().min(1).max(180), thenAction: z3.string().trim().min(1).max(220) }).optional(), energyImpact: z3.enum(["recharge", "balanced", "drain"]).optional(), isMicroGoal: z3.boolean().optional(), estimatedPomodoros: z3.number().int().min(1).max(99).optional(), completedPomodoros: z3.number().int().min(0).max(999).optional(), project: z3.string().trim().min(1).max(120).optional(), tags: z3.array(z3.string().trim().min(1).max(40)).max(10).optional() })).max(200),
      habits: z3.array(z3.object({ id: z3.string().min(1).max(128), title: z3.string().trim().min(1).max(160), detail: z3.string().max(1e3), frequency: z3.enum(["daily", "weekly", "monthly", "yearly"]), reminderTimes: z3.array(z3.string().datetime()).max(8), streak: z3.number().int().min(0), ifThenPlan: z3.object({ ifCondition: z3.string().trim().min(1).max(180), thenAction: z3.string().trim().min(1).max(220) }).optional(), isMicroGoal: z3.boolean().optional() })).max(100)
    })).mutation(async ({ ctx, input }) => {
      const identity = requireSignedInIdentity(ctx);
      await upsertBehavioralState({ email: identity.email, ...input });
      return { ok: true };
    }),
    recordFocusSession: publicProcedure.input(z3.object({ taskId: z3.string().min(1).max(128), sessionIndex: z3.number().int().min(1).max(999), durationMinutes: z3.number().int().min(1).max(120).default(25), project: z3.string().trim().min(1).max(120).optional(), tags: z3.array(z3.string().trim().min(1).max(40)).max(10).optional() })).mutation(async ({ ctx, input }) => {
      const identity = requireSignedInIdentity(ctx);
      await recordFocusSession({ email: identity.email, ...input });
      return { ok: true };
    })
  }),
  userData: router({
    get: publicProcedure.query(async ({ ctx }) => {
      const identity = requireSignedInIdentity(ctx);
      const snapshot = await getUserDataSnapshot(identity.email);
      return snapshot;
    }),
    // Older app builds don't send a revision and cannot overwrite an account snapshot.
    put: publicProcedure.input(z3.object({ payload: z3.string().min(2).max(4e6), expectedRevision: z3.number().int().nonnegative(), account: z3.string().email(), checkpoint: z3.boolean().optional() })).mutation(({ ctx, input }) => {
      const { email } = requireSignedInIdentity(ctx);
      if (email !== input.account) throw new TRPCError4({ code: "FORBIDDEN" });
      return putUserDataSnapshot({ email, ...input });
    }),
    backups: publicProcedure.query(({ ctx }) => listUserDataBackups(requireSignedInIdentity(ctx).email)),
    restore: publicProcedure.input(z3.object({ id: z3.number().int().positive(), expectedRevision: z3.number().int().positive(), account: z3.string().email() })).mutation(({ ctx, input }) => {
      const { email } = requireSignedInIdentity(ctx);
      if (email !== input.account) throw new TRPCError4({ code: "FORBIDDEN" });
      return putUserDataSnapshot({ email, expectedRevision: input.expectedRevision, restoreId: input.id });
    })
  }),
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true
      };
    })
  }),
  productivityCoach: router({
    advise: publicProcedure.input(z3.object({
      message: z3.string().trim().min(1).max(800),
      isArabic: z3.boolean(),
      energy: z3.enum(["high", "low"]),
      mood: z3.enum(["good", "low"]),
      tasks: z3.array(z3.object({ title: z3.string().max(160), detail: z3.string().max(500), energy: z3.enum(["high", "medium", "low"]), priority: z3.enum(["high", "medium"]), done: z3.boolean() })).max(12),
      identity: z3.string().trim().max(120).optional(),
      context: z3.object({
        openTasks: z3.number().int().nonnegative().max(2e3).optional(),
        doneToday: z3.number().int().nonnegative().max(2e3).optional(),
        todaySpendEgp: z3.number().nonnegative().max(1e7).optional(),
        monthSpendEgp: z3.number().nonnegative().max(1e8).optional(),
        topCategory: z3.string().trim().max(80).optional(),
        habitsDone: z3.number().int().nonnegative().max(2e3).optional(),
        habitsPlanned: z3.number().int().nonnegative().max(2e3).optional(),
        nextPrayer: z3.string().trim().max(60).optional(),
        waterMl: z3.number().nonnegative().max(2e4).optional(),
        balanceEgp: z3.number().nonnegative().max(1e8).optional()
      }).optional()
    })).mutation(async ({ input }) => {
      const quota = consumeAdvisorQuota(input.identity ?? "anonymous");
      if (!quota.allowed) {
        return {
          message: input.isArabic ? `\u0648\u0635\u0644\u062A \u0644\u0644\u062D\u062F \u0627\u0644\u064A\u0648\u0645\u064A (${quota.limit} \u0631\u0633\u0627\u0644\u0629). \u0646\u0643\u0645\u0644 \u0628\u0643\u0631\u0629\u060C \u0648\u0623\u0642\u062F\u0631 \u0623\u0633\u0627\u0639\u062F\u0643 \u062F\u0644\u0648\u0642\u062A\u064A \u0628\u0627\u0644\u0645\u0644\u062E\u0635\u0627\u062A \u0627\u0644\u062C\u0627\u0647\u0632\u0629 \u0641\u064A \u0627\u0644\u062A\u0637\u0628\u064A\u0642.` : `You reached today's limit (${quota.limit} messages). We can continue tomorrow, and the built-in summaries are here meanwhile.`,
          remaining: 0,
          limit: quota.limit
        };
      }
      const context = Object.fromEntries(Object.entries(input.context ?? {}).filter(([, value]) => value !== void 0 && value !== null));
      const message = await generateGeminiText({
        system: `You are the OMNI LIFE advisor inside a personal life app. Reply only in ${input.isArabic ? "Egyptian Arabic" : "English"}. Be brief and concrete: one observation, then one immediate next action (5\u201315 minutes), then at most two short steps. You may answer any question about the app or the user's own numbers in the context \u2014 use their real numbers when given and never invent one. Respect reported energy and mood. Refuse risky financial advice (investing, loans, speculation) and suggest a professional. Never diagnose mental health. Never mention being a model or a server. At most 500 characters.`,
        prompt: JSON.stringify({ userMessage: input.message, energy: input.energy, mood: input.mood, openTasks: input.tasks.filter((task) => !task.done), context }),
        maxOutputTokens: 420
      });
      return { message, remaining: quota.remaining, limit: quota.limit };
    })
  }),
  aiAssistance: router({
    frictionSteps: publicProcedure.input(z3.object({ title: z3.string().trim().min(1).max(160), detail: z3.string().trim().max(500).optional(), isArabic: z3.boolean() })).mutation(async ({ input }) => {
      const title = input.title.trim();
      const detail = input.detail?.trim() ?? "";
      const system = `You create three very small, concrete anti-procrastination actions. Reply only as JSON: {"steps":["string","string","string"]}. Use only ${input.isArabic ? "Arabic" : "English"}. The three actions must be different and immediately practical. If task detail exists, at least two actions must use a concrete word or constraint from it. Do not repeat the task title; the app adds it automatically. Do not use generic actions that could fit another task. Do not add medical advice, explanations, markdown, or more than three actions.`;
      const readSteps = (payload) => (payload.steps ?? []).map((step) => step.trim()).filter((step) => step.length >= 3 && step.length <= 180).slice(0, 3);
      const generate = (correction = "") => generateGeminiJson({ system, prompt: JSON.stringify({ taskTitle: title, taskDetail: detail, correction }), maxOutputTokens: 900 });
      let steps = readSteps(await generate());
      if (!areTaskSpecificFrictionSteps(steps, title, detail)) {
        steps = readSteps(await generate("The previous answer was too generic or repeated. Return three different short actions, and use task-detail words in at least two actions."));
      }
      if (!areTaskSpecificFrictionSteps(steps, title, detail)) throw new TRPCError4({ code: "INTERNAL_SERVER_ERROR", message: "Gemini did not return task-specific steps." });
      return { steps: steps.map((step) => `\xAB${title}\xBB: ${step}`) };
    }),
    notificationCopy: publicProcedure.input(z3.object({ userName: z3.string().trim().min(1).max(80).optional(), isArabic: z3.boolean(), taskTitles: z3.array(z3.string().trim().min(1).max(160)).max(8), habitTitles: z3.array(z3.string().trim().min(1).max(160)).max(8), staleIdeaTitles: z3.array(z3.string().trim().min(1).max(160)).max(6).default([]) })).mutation(async ({ input }) => {
      const payload = await generateGeminiJson({
        system: `Create short, practical OMNI LIFE local-notification bodies. Reply only as JSON with six arrays named morning, task, finance, ideas, evening, habit. Each array must have exactly three distinct strings in ${input.isArabic ? "Arabic" : "English"}, each 25\u2013150 characters. Be encouraging, non-medical, and avoid urgency or guilt. If a user name is supplied, include it naturally in every morning and evening option. Refer to supplied task, habit, or stale-idea names only when useful.`,
        prompt: JSON.stringify({ userName: input.userName ?? "", openTaskTitles: input.taskTitles, habitTitles: input.habitTitles, staleIdeaTitles: input.staleIdeaTitles }),
        maxOutputTokens: 700
      });
      const normalize3 = (items) => (items ?? []).map((item) => item.trim()).filter((item) => item.length >= 8 && item.length <= 180).slice(0, 3);
      const copy = { morning: normalize3(payload.morning), task: normalize3(payload.task), finance: normalize3(payload.finance), ideas: normalize3(payload.ideas), evening: normalize3(payload.evening), habit: normalize3(payload.habit) };
      if (Object.values(copy).some((items) => items.length !== 3)) throw new TRPCError4({ code: "INTERNAL_SERVER_ERROR", message: "Gemini did not return usable notification copy." });
      return copy;
    }),
    advisor: publicProcedure.input(z3.object({
      message: z3.string().trim().min(1).max(600),
      isArabic: z3.boolean(),
      userName: z3.string().trim().max(80).optional(),
      identity: z3.string().trim().max(120).optional(),
      context: z3.object({
        openTasks: z3.number().int().nonnegative().max(2e3).optional(),
        doneToday: z3.number().int().nonnegative().max(2e3).optional(),
        todaySpendEgp: z3.number().nonnegative().max(1e7).optional(),
        monthSpendEgp: z3.number().nonnegative().max(1e8).optional(),
        topCategory: z3.string().trim().max(80).optional(),
        habitsDone: z3.number().int().nonnegative().max(2e3).optional(),
        habitsPlanned: z3.number().int().nonnegative().max(2e3).optional(),
        nextPrayer: z3.string().trim().max(60).optional(),
        waterMl: z3.number().nonnegative().max(2e4).optional(),
        balanceEgp: z3.number().nonnegative().max(1e8).optional()
      }).optional()
    })).mutation(async ({ input }) => askAdvisor(input)),
    contextualAlert: publicProcedure.input(z3.object({ kind: z3.enum(["spending", "relationship", "stale_idea"]), isArabic: z3.boolean(), userName: z3.string().trim().min(1).max(80).optional(), context: z3.object({ contactName: z3.string().trim().max(160).optional(), purpose: z3.string().trim().max(300).optional(), ideaTitle: z3.string().trim().max(160).optional(), expenseTotalEgp: z3.number().nonnegative().max(1e6).optional(), dailyLimitEgp: z3.number().positive().max(1e6).optional(), reason: z3.enum(["daily_limit", "rapid_withdrawals"]).optional() }) })).mutation(async ({ input }) => {
      const promptByKind = input.kind === "spending" ? "Write one playful but respectful spending warning. Mention the EGP amount and that the user can pause before the next expense. Never shame, diagnose, or encourage risky financial actions." : input.kind === "relationship" ? "Write one warm reminder to contact the named person about the stated purpose. Include both the name and purpose." : "Write one gentle decision prompt for the named old idea: turn it into a task or archive/delete it without guilt. Include the idea title.";
      const message = await generateGeminiText({
        system: `You write one local OMNI LIFE phone-notification body in ${input.isArabic ? "Arabic" : "English"}, 25\u2013180 characters. ${promptByKind} Use the user name naturally if supplied. Return body text only, with no title, markdown, or emoji spam.`,
        prompt: JSON.stringify({ userName: input.userName ?? "", ...input.context }),
        maxOutputTokens: 180
      });
      return { message: message.replace(/\s+/g, " ").trim().slice(0, 180) };
    })
  }),
  /**
   * المشاركة بين اتنين: مصروف يتقسم أو مهمة تتبعت لحد.
   * مفيش أي مشاركة قبل ما الدعوة تتحول accepted — والدعوة بتوصل بكود/لينك للإيميل أو الموبايل.
   */
  sharing: router({
    create: publicProcedure.input(z3.object({
      kind: z3.enum(["expense", "task"]),
      target: z3.string().trim().min(3).max(320),
      payload: z3.record(z3.string(), z3.unknown())
    })).mutation(async ({ ctx, input }) => {
      const { email } = requireSignedInIdentity(ctx);
      const invite = await createShareInvite({ ownerEmail: email, kind: input.kind, payload: input.payload, target: input.target });
      if (!invite) throw new TRPCError4({ code: "BAD_REQUEST", message: "Enter a valid email or mobile number." });
      return invite;
    }),
    list: publicProcedure.query(async ({ ctx }) => {
      const { email } = requireSignedInIdentity(ctx);
      const profile = await getManualProfileByEmail(email).catch(() => null);
      return listShareInvitesFor({ email, phone: profile?.phone ?? null });
    }),
    respond: publicProcedure.input(z3.object({ code: z3.string().trim().min(4).max(16), accept: z3.boolean() })).mutation(async ({ ctx, input }) => {
      const { email } = requireSignedInIdentity(ctx);
      const profile = await getManualProfileByEmail(email).catch(() => null);
      const invite = await respondToShareInvite({ code: input.code, email, phone: profile?.phone ?? null, accept: input.accept });
      if (!invite) throw new TRPCError4({ code: "NOT_FOUND", message: "This invite is not yours or no longer exists." });
      return invite;
    }),
    settle: publicProcedure.input(z3.object({ shareId: z3.string().min(4).max(64), email: z3.string().email(), settled: z3.boolean() })).mutation(async ({ ctx, input }) => {
      const requester = requireSignedInIdentity(ctx);
      const ok = await setShareSettled({ shareId: input.shareId, email: input.email, settled: input.settled, requesterEmail: requester.email });
      if (!ok) throw new TRPCError4({ code: "FORBIDDEN", message: "Only a participant of an accepted share can settle it." });
      return { ok: true };
    })
  }),
  sharingService: router({
    create: publicProcedure.input(z3.object({
      kind: z3.enum(["expense", "task"]),
      target: z3.string().trim().min(3).max(320),
      payload: z3.record(z3.string(), z3.unknown())
    })).mutation(async ({ ctx, input }) => {
      const caller = requireShareCaller(ctx);
      const invite = await createShareInvite({ ownerEmail: caller.identity, kind: input.kind, payload: input.payload, target: input.target });
      if (!invite) throw new TRPCError4({ code: "BAD_REQUEST", message: "Enter a valid email or mobile number." });
      return invite;
    }),
    list: publicProcedure.query(async ({ ctx }) => {
      const caller = requireShareCaller(ctx);
      return listShareInvitesFor({ email: caller.identity });
    }),
    respond: publicProcedure.input(z3.object({ code: z3.string().trim().min(4).max(16), accept: z3.boolean() })).mutation(async ({ ctx, input }) => {
      const caller = requireShareCaller(ctx);
      const invite = await respondToShareCode({ code: input.code, identity: caller.identity, accept: input.accept });
      if (!invite) throw new TRPCError4({ code: "NOT_FOUND", message: "This invite is not yours or no longer exists." });
      return invite;
    }),
    settle: publicProcedure.input(z3.object({ shareId: z3.string().min(4).max(64), email: z3.string().min(3).max(320), settled: z3.boolean() })).mutation(async ({ ctx, input }) => {
      const caller = requireShareCaller(ctx);
      const ok = await setShareSettled({ shareId: input.shareId, email: input.email, settled: input.settled, requesterEmail: caller.identity });
      if (!ok) throw new TRPCError4({ code: "FORBIDDEN", message: "Only a participant of an accepted share can settle it." });
      return { ok: true };
    }),
    /**
     * خطوة نشر لمرة واحدة: إنشاء جداول القوايم المشتركة.
     * إضافة بس (CREATE TABLE IF NOT EXISTS) — مفيش أي ALTER أو DROP.
     * محمي بمفتاح في البيئة، وبعد ما يتنفذ مرة واحدة بيتشال من الكود.
     */
    migrateLists: publicProcedure.input(z3.object({ key: z3.string().min(8).max(200) })).mutation(async ({ input }) => {
      const expected = (process.env.OMNI_MIGRATE_KEY ?? "").trim();
      if (!expected || input.key !== expected) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Not allowed." });
      const created = await ensureSharedListTables();
      if (!created.ok) throw new TRPCError4({ code: "INTERNAL_SERVER_ERROR", message: created.error });
      return created;
    }),
    createList: publicProcedure.input(z3.object({ name: z3.string().trim().min(2).max(120) })).mutation(async ({ ctx, input }) => {
      const caller = requireShareCaller(ctx);
      const list = await createShareList({ ownerEmail: caller.identity, name: input.name });
      if (!list) throw new TRPCError4({ code: "BAD_REQUEST", message: "Give the list a name first." });
      return list;
    }),
    listLists: publicProcedure.query(async ({ ctx }) => {
      const caller = requireShareCaller(ctx);
      return listShareLists(caller.identity);
    }),
    joinList: publicProcedure.input(z3.object({ code: z3.string().trim().min(4).max(16) })).mutation(async ({ ctx, input }) => {
      const caller = requireShareCaller(ctx);
      const list = await joinShareList({ email: caller.identity, code: input.code });
      if (!list) throw new TRPCError4({ code: "NOT_FOUND", message: "No list with that code." });
      return list;
    }),
    addListItem: publicProcedure.input(z3.object({ listId: z3.string().min(4).max(64), text: z3.string().trim().min(1).max(240), amount: z3.number().positive().max(1e6).nullable().optional() })).mutation(async ({ ctx, input }) => {
      const caller = requireShareCaller(ctx);
      const list = await addShareListItem({ listId: input.listId, email: caller.identity, text: input.text, amount: input.amount ?? null });
      if (!list) throw new TRPCError4({ code: "FORBIDDEN", message: "Only a member of the list can add items." });
      return list;
    }),
    toggleListItem: publicProcedure.input(z3.object({ listId: z3.string().min(4).max(64), itemId: z3.string().min(4).max(64) })).mutation(async ({ ctx, input }) => {
      const caller = requireShareCaller(ctx);
      const list = await toggleShareListItem({ listId: input.listId, email: caller.identity, itemId: input.itemId });
      if (!list) throw new TRPCError4({ code: "FORBIDDEN", message: "Only a member of the list can change it." });
      return list;
    }),
    revoke: publicProcedure.input(z3.object({ shareId: z3.string().min(4).max(64) })).mutation(async ({ ctx, input }) => {
      const caller = requireShareCaller(ctx);
      const ok = await revokeShareInvite({ shareId: input.shareId, requesterEmail: caller.identity });
      if (!ok) throw new TRPCError4({ code: "FORBIDDEN", message: "Only the sender can revoke a pending invite." });
      return { ok: true };
    })
  }),
  manualAuth: router({
    // The public registration contract currently has no request-IP field and
    // intentionally relies on Supabase Auth/profile validation. The optional
    // IP-ledger helpers are reserved for future/admin flows and are non-blocking.
    register: publicProcedure.input(manualRegistrationSchema).mutation(async ({ input }) => {
      try {
        return await registerSupabaseManualProfile(input);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to create the account.";
        const isConflict = /already exists|already registered|duplicate|email_exists/i.test(message);
        const isInfrastructure = /supabase server credentials|unable to create the supabase account|unable to retrieve the supabase profile|database|connection|connect|timeout|fetch failed|network/i.test(message);
        throw new TRPCError4({ code: isConflict ? "CONFLICT" : isInfrastructure ? "INTERNAL_SERVER_ERROR" : "BAD_REQUEST", message });
      }
    }),
    login: publicProcedure.input(manualLoginSchema).mutation(async ({ input }) => {
      try {
        return await loginSupabaseManualProfile(input.email, input.pin);
      } catch (error) {
        const reason = error instanceof ManualSignInError ? error.reason : "service";
        if (reason === "credentials") {
          if (!isAuthorizedOmniAdmin(input.email)) {
            try {
              const migrated = await migrateVerifiedLegacyManualProfile(input.email, input.pin);
              if (migrated) return migrated;
            } catch {
              throw new TRPCError4({ code: "SERVICE_UNAVAILABLE", message: "The account service is temporarily unavailable." });
            }
          }
          throw new TRPCError4({ code: "UNAUTHORIZED", message: "Invalid email or password." });
        }
        if (reason === "verification" || reason === "restricted") throw new TRPCError4({ code: "FORBIDDEN", message: reason === "verification" ? "Confirm your account email before signing in." : "This account is currently restricted by the administrator." });
        if (reason === "profile") throw new TRPCError4({ code: "PRECONDITION_FAILED", message: "Your password was accepted, but the account profile is not ready. Contact support." });
        throw new TRPCError4({ code: "SERVICE_UNAVAILABLE", message: "The account service is temporarily unavailable." });
      }
    }),
    deleteAccount: publicProcedure.input(manualAccountDeletionSchema).mutation(async ({ input }) => {
      try {
        const result = await deleteSupabaseManualAccount(input.email, input.pin);
        await deleteManualAccountData(result.email);
        return { deleted: true };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to reset the account.";
        throw new TRPCError4({ code: message.includes("administrator") ? "FORBIDDEN" : "UNAUTHORIZED", message });
      }
    }),
    /**
     * حذف الحساب من جوه التطبيق للحسابات اللي مالهاش كلمة سر (جوجل/تليجرام).
     * بيعتمد على هوية الجلسة نفسها، والتأكيد (كتابة DELETE) إجباري في العميل.
     */
    deleteMyAccount: protectedProcedure.input(z3.object({ confirmation: z3.literal("DELETE") })).mutation(async ({ ctx }) => {
      const { email } = requireSignedInIdentity(ctx);
      if (email === OMNI_ADMIN_EMAIL) throw new TRPCError4({ code: "FORBIDDEN", message: "The administrator account cannot be deleted here." });
      try {
        await deleteSupabaseManualAccountByAdmin(email);
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (!/not found/i.test(message)) throw new TRPCError4({ code: "INTERNAL_SERVER_ERROR", message: "Unable to delete the account." });
      }
      await deleteManualAccountData(email);
      return { deleted: true };
    }),
    exportData: publicProcedure.input(manualLoginSchema).mutation(async ({ input }) => {
      try {
        const profile = await loginSupabaseManualProfile(input.email, input.pin);
        if (profile.email === OMNI_ADMIN_EMAIL) throw new Error("The administrator account cannot be exported here.");
        return await getManualAccountDataExport(profile.email);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to export the account.";
        throw new TRPCError4({ code: message.includes("administrator") ? "FORBIDDEN" : "UNAUTHORIZED", message });
      }
    }),
    beginTelegramLink: publicProcedure.input(manualLoginSchema).mutation(async ({ input }) => {
      try {
        return await createTelegramLinkChallenge(input.email, input.pin);
      } catch {
        throw new TRPCError4({ code: "UNAUTHORIZED", message: "Unable to start Telegram linking." });
      }
    }),
    requestTelegramPasswordReset: publicProcedure.input(telegramPasswordResetRequestSchema).mutation(async ({ input }) => {
      try {
        await requestTelegramPasswordResetByEmail(input.email);
      } catch (error) {
        console.error("[ManualAuth] Telegram reset request failed", error);
      }
      return { accepted: true };
    }),
    confirmTelegramPasswordReset: publicProcedure.input(telegramPasswordResetConfirmationSchema).mutation(async ({ input }) => {
      try {
        return await confirmTelegramPasswordReset(input);
      } catch {
        throw new TRPCError4({ code: "UNAUTHORIZED", message: "The recovery code is invalid or expired." });
      }
    })
  }),
  notifications: router({
    registerDevice: publicProcedure.input(z3.object({
      expoPushToken: z3.string().regex(/^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/, "Invalid Expo push token."),
      platform: z3.enum(["ios", "android"]),
      optedIn: z3.boolean(),
      mutedSections: z3.array(campaignSectionSchema).max(4).optional()
    })).mutation(async ({ ctx, input }) => {
      if (!ctx.user?.id && !ctx.manualUserEmail) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Sign in before registering this device." });
      return upsertNotificationDevice({
        userId: ctx.user?.id ?? ctx.manualUserId ?? null,
        manualEmail: ctx.manualUserEmail ?? ctx.user?.email ?? null,
        expoPushToken: input.expoPushToken,
        platform: input.platform,
        optedIn: input.optedIn,
        mutedSections: serializeMutedSections(input.mutedSections ?? []),
        active: input.optedIn
      });
    }),
    setMutedSections: publicProcedure.input(z3.object({ expoPushToken: z3.string().min(20), mutedSections: z3.array(campaignSectionSchema).max(4) })).mutation(async ({ ctx, input }) => {
      if (!ctx.user?.id && !ctx.manualUserEmail) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Sign in before updating notification preferences." });
      await setNotificationDeviceMutedSections(input.expoPushToken, serializeMutedSections(input.mutedSections));
      return { success: true };
    }),
    setDeviceOptIn: publicProcedure.input(z3.object({ expoPushToken: z3.string().min(20), optedIn: z3.boolean() })).mutation(async ({ ctx, input }) => {
      if (!ctx.user?.id && !ctx.manualUserEmail) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Sign in before updating notification preferences." });
      await setNotificationDeviceOptIn(input.expoPushToken, input.optedIn);
      return { success: true };
    }),
    /** The same campaigns the phone receives, so a missed push still shows inside the app. */
    inbox: publicProcedure.query(async () => {
      const campaigns = await listRecentSentNotificationCampaigns(5);
      return campaigns.map((campaign) => ({
        campaignId: campaign.id,
        title: campaign.title,
        body: campaign.body,
        section: campaign.section,
        externalUrl: campaign.destinationUrl ?? null,
        screen: campaign.targetScreen || null,
        receivedAt: (campaign.sentAt ?? campaign.createdAt)?.toISOString() ?? null
      }));
    }),
    recordCampaignLinkClick: publicProcedure.input(z3.object({ campaignId: z3.number().int().positive(), linkClickToken: z3.string().uuid() })).mutation(({ input }) => recordNotificationCampaignLinkClick(input.campaignId, input.linkClickToken))
  }),
  feedback: router({
    listSupportLinks: publicProcedure.query(() => listActiveSupportLinks()),
    submit: publicProcedure.input(feedbackInputSchema).mutation(async ({ ctx, input }) => {
      const identity = requireSignedInIdentity(ctx);
      const submission = await createFeedbackSubmission({ userId: identity.userId, manualEmail: identity.email, userName: input.userName, type: input.type, message: input.message });
      await recordFeatureUsage({ userId: identity.userId, manualEmail: identity.email, feature: "feedback" });
      return submission;
    })
  }),
  reports: router({
    submit: publicProcedure.input(z3.object({
      kind: z3.enum(["bug", "suggestion"]),
      message: z3.string().trim().min(10).max(2e3),
      screen: z3.string().trim().max(120).optional(),
      appVersion: z3.string().trim().max(40).optional(),
      appBuild: z3.string().trim().max(40).optional(),
      platform: z3.string().trim().max(24).optional(),
      deviceModel: z3.string().trim().max(120).optional()
    })).mutation(async ({ ctx, input }) => {
      const identity = requireSignedInIdentity(ctx);
      const report = await createBugReport({ ...input, userId: identity.userId, email: identity.email });
      await recordFeatureUsage({ userId: identity.userId, manualEmail: identity.email, feature: "report" });
      return report;
    }),
    mine: publicProcedure.query(({ ctx }) => listBugReportsForEmail(requireSignedInIdentity(ctx).email))
  }),
  advertisements: router({
    active: publicProcedure.input(z3.object({ placement: z3.enum(["home", "tasks", "habits", "finance"]) })).query(({ input }) => listActiveInAppAdvertisements(input.placement))
  }),
  subscriptions: router({
    mine: publicProcedure.query(async ({ ctx }) => listSubscriptionsForEmail(requireSignedInIdentity(ctx).email)),
    entitlement: publicProcedure.query(async ({ ctx }) => {
      const identity = requireSignedInIdentity(ctx);
      const [comped, subscription, grant] = await Promise.all([
        getManualProfileCompedAccess(identity.email).catch(() => false),
        getEffectiveSubscriptionForEmail(identity.email),
        getActiveSubscriptionGrant(identity.email).catch(() => void 0)
      ]);
      if (comped) return { tier: "comped", isCompedFree: true, expiresAt: null };
      if (grant) return { tier: grantEntitlementTier(grant.tier), isCompedFree: false, expiresAt: grant.expiresAt ? grant.expiresAt.toISOString() : null };
      return { tier: subscription.tier, isCompedFree: false, expiresAt: subscription.expiresAt };
    }),
    submit: publicProcedure.input(subscriptionInputSchema).mutation(async ({ ctx, input }) => {
      const identity = requireSignedInIdentity(ctx);
      const planPriceEgp = input.plan === "pro_monthly" ? 99 : input.plan === "pro_annual" ? 799 : 1999;
      const requestedCode = input.promoCode ? normalizePromoCode(input.promoCode) : "";
      let amountEgp = planPriceEgp;
      let promoDiscount = { promoCodeId: 0, discountEgp: 0 };
      if (requestedCode) {
        const promo = await findPromoCodeByCode(requestedCode);
        if (!promo) throw new TRPCError4({ code: "BAD_REQUEST", message: "\u0627\u0644\u0643\u0648\u062F \u0645\u0634 \u0645\u0648\u062C\u0648\u062F. \u0631\u0627\u062C\u0639 \u0627\u0644\u0643\u0648\u062F \u0648\u062D\u0627\u0648\u0644 \u062A\u0627\u0646\u064A." });
        const rejection = promoRejectionReason(promo, await countPromoRedemptions(promo.id));
        if (rejection) throw new TRPCError4({ code: "BAD_REQUEST", message: rejection });
        const applied = applyPromoToPrice(planPriceEgp, promo);
        amountEgp = applied.finalEgp;
        promoDiscount = { promoCodeId: promo.id, discountEgp: applied.discountEgp };
      }
      if (input.amountEgp !== amountEgp) throw new TRPCError4({ code: "BAD_REQUEST", message: requestedCode ? "\u0627\u0644\u0645\u0628\u0644\u063A \u0628\u0639\u062F \u0627\u0644\u062E\u0635\u0645 \u0645\u0634 \u0645\u0637\u0627\u0628\u0642. \u062D\u062F\u0651\u062B \u0627\u0644\u0633\u0639\u0631 \u0648\u062D\u0627\u0648\u0644 \u062A\u0627\u0646\u064A." : "The entered amount does not match the selected plan." });
      const imageBytes = Buffer.from(input.receiptBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, ""), "base64");
      if (imageBytes.length < 512 || imageBytes.length > 5 * 1024 * 1024) throw new TRPCError4({ code: "BAD_REQUEST", message: "Receipt image must be between 512 bytes and 5 MB." });
      const receipt = await storagePut(`subscription-receipts/${identity.email.replace(/[^a-z0-9]/gi, "_")}/${Date.now()}.${receiptExtension(input.receiptContentType)}`, imageBytes, input.receiptContentType);
      const request = await createSubscriptionRequest({ userId: identity.userId, manualEmail: identity.email, userName: input.userName, plan: input.plan, amountEgp, paymentMethod: input.paymentMethod, senderPhone: input.senderPhone, receiptKey: receipt.key, receiptUrl: receipt.url });
      if (promoDiscount.promoCodeId) await recordPromoRedemption({ promoCodeId: promoDiscount.promoCodeId, email: identity.email, subscriptionRequestId: request.id, discountEgp: promoDiscount.discountEgp }).catch((error) => console.error("[Subscription] Promo redemption was not recorded", error));
      await recordFeatureUsage({ userId: identity.userId, manualEmail: identity.email, feature: "subscription_request" });
      try {
        await notifyTelegramAdministratorOfSubscription({ id: request.id, userName: request.userName, email: request.manualEmail, plan: request.plan, amountEgp: request.amountEgp, paymentMethod: request.paymentMethod, senderPhone: request.senderPhone, receiptUrl: await storageGetSignedUrl(receipt.key) });
      } catch (error) {
        console.error("[Subscription] Telegram review notification deferred", error);
      }
      return request;
    })
  }),
  admin: router({
    audit: router({
      list: omniAdminProcedure.input(z3.object({ limit: z3.number().int().min(1).max(100).optional() }).optional()).query(({ input }) => listAdminAuditLogs(input?.limit ?? 30)),
      record: omniAdminProcedure.input(z3.object({ action: z3.string().min(1).max(120), targetType: z3.string().min(1).max(64), targetId: z3.string().max(128).optional(), details: z3.string().max(2e3).optional() })).mutation(({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Administrator audit identity is unavailable." });
        return createAdminAuditLog({ actorUserId, ...input });
      })
    }),
    campaigns: router({
      list: omniAdminProcedure.input(z3.object({ limit: z3.number().int().min(1).max(50).optional() }).optional()).query(({ input }) => listNotificationCampaigns(input?.limit ?? 20)),
      create: omniAdminProcedure.input(campaignInputSchema).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Administrator campaign identity is unavailable." });
        if (input.delivery === "schedule" && (!input.scheduledAt || input.scheduledAt.getTime() <= Date.now())) throw new TRPCError4({ code: "BAD_REQUEST", message: "A future schedule time is required." });
        const campaign = await createNotificationCampaign({
          createdByUserId: actorUserId,
          title: input.title,
          body: input.body,
          destinationUrl: input.destinationUrl,
          category: input.category,
          section: input.section ?? sectionForCategory(input.category),
          targetScreen: input.targetScreen && isNotificationScreen(input.targetScreen) ? input.targetScreen : "",
          audience: input.audience,
          status: input.delivery === "schedule" ? "scheduled" : "draft",
          scheduledAt: input.delivery === "schedule" ? input.scheduledAt : null
        });
        if (input.delivery === "schedule") {
          const session = parseCookie(ctx.req.headers.cookie ?? "")[COOKIE_NAME] ?? "";
          const job = await createHeartbeatJob({ name: `omni-campaign-${campaign.id}`, cron: campaignCron(input.scheduledAt), path: "/api/scheduled/notification-campaign", payload: { campaignId: campaign.id }, description: `OMNI LIFE campaign ${campaign.id}` }, session);
          await updateNotificationCampaign(campaign.id, { scheduleCronTaskUid: job.taskUid });
          await createAdminAuditLog({ actorUserId, action: "schedule_notification_campaign", targetType: "campaign", targetId: String(campaign.id), details: `${input.category}:${input.audience}` });
          return { ...campaign, scheduleCronTaskUid: job.taskUid };
        }
        const delivery = await dispatchNotificationCampaign(campaign.id);
        await createAdminAuditLog({ actorUserId, action: "send_notification_campaign", targetType: "campaign", targetId: String(campaign.id), details: `${input.category}:${input.audience}:${delivery.accepted}` });
        return { ...campaign, delivery };
      })
    }),
    advertisements: router({
      list: omniAdminProcedure.input(z3.object({ limit: z3.number().int().min(1).max(50).optional() }).optional()).query(({ input }) => listInAppAdvertisements(input?.limit ?? 30)),
      create: omniAdminProcedure.input(inAppAdInputSchema).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        if (input.endsAt && input.startsAt && input.endsAt.getTime() <= input.startsAt.getTime()) throw new TRPCError4({ code: "BAD_REQUEST", message: "Advertisement end time must be later than its start time." });
        const ad = await createInAppAdvertisement({ ...input, destinationUrl: input.destinationUrl ?? null, startsAt: input.startsAt ?? null, endsAt: input.endsAt ?? null, active: true, createdByUserId: actorUserId });
        await createAdminAuditLog({ actorUserId, action: "create_in_app_ad", targetType: "advertisement", targetId: String(ad.id), details: `${input.placement}:${input.destinationUrl ?? "no-link"}` });
        return ad;
      }),
      setActive: omniAdminProcedure.input(z3.object({ id: z3.number().int().positive(), active: z3.boolean() })).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        await setInAppAdvertisementActive(input.id, input.active);
        await createAdminAuditLog({ actorUserId, action: input.active ? "activate_in_app_ad" : "deactivate_in_app_ad", targetType: "advertisement", targetId: String(input.id), details: input.active ? "active" : "inactive" });
        return { success: true };
      })
    }),
    dashboard: router({
      metrics: omniAdminProcedure.query(() => getAdministratorDashboardMetrics()),
      feedback: omniAdminProcedure.query(() => listFeedbackSubmissions()),
      bugReports: omniAdminProcedure.query(() => listBugReports()),
      setBugReportStatus: omniAdminProcedure.input(z3.object({ id: z3.number().int().positive(), status: z3.enum(["new", "in_review", "fixed", "closed"]), adminNote: z3.string().trim().max(500).optional() })).mutation(async ({ ctx, input }) => {
        await updateBugReportStatus(input.id, input.status, input.adminNote ?? null);
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (actorUserId) await createAdminAuditLog({ actorUserId, action: "review_bug_report", targetType: "bug_report", targetId: String(input.id), details: input.status });
        return { success: true };
      }),
      backupOverview: omniAdminProcedure.query(() => getBackupOverview()),
      setFeedbackStatus: omniAdminProcedure.input(z3.object({ id: z3.number().int().positive(), status: z3.enum(["new", "read", "resolved"]) })).mutation(async ({ ctx, input }) => {
        await updateFeedbackStatus(input.id, input.status);
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (actorUserId) await createAdminAuditLog({ actorUserId, action: "review_feedback", targetType: "feedback", targetId: String(input.id), details: input.status });
        return { success: true };
      }),
      supportLinks: omniAdminProcedure.query(() => listSupportLinksForAdmin()),
      addSupportLink: omniAdminProcedure.input(supportLinkInputSchema).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        const link = await createSupportLink({ ...input, createdByUserId: actorUserId });
        await createAdminAuditLog({ actorUserId, action: "add_support_link", targetType: "support_link", targetId: String(link.id), details: input.type });
        return link;
      }),
      updateSupportLink: omniAdminProcedure.input(supportLinkUpdateSchema).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        const link = await updateSupportLink(input.id, { label: input.label, url: input.url, type: input.type });
        await createAdminAuditLog({ actorUserId, action: "update_support_link", targetType: "support_link", targetId: String(link.id), details: input.type });
        return link;
      }),
      deleteSupportLink: omniAdminProcedure.input(z3.object({ id: z3.number().int().positive() })).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        const link = await deleteSupportLink(input.id);
        await createAdminAuditLog({ actorUserId, action: "delete_support_link", targetType: "support_link", targetId: String(link.id), details: link.type });
        return { success: true };
      }),
      setAccountBlocked: omniAdminProcedure.input(z3.object({ email: z3.string().trim().email().max(320), blocked: z3.boolean(), reason: z3.string().trim().max(255).optional() })).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        const email = input.email.toLowerCase();
        if (email === OMNI_ADMIN_EMAIL.toLowerCase()) throw new TRPCError4({ code: "FORBIDDEN", message: "The administrator account cannot be suspended." });
        const result = await setAccountRestriction({ email, blocked: input.blocked, reason: input.reason ?? null, updatedBy: ctx.user?.email ?? null });
        await createAdminAuditLog({ actorUserId, action: input.blocked ? "suspend_manual_account" : "restore_manual_account", targetType: "user", targetId: email, details: input.reason ?? null });
        return result;
      }),
      accessControl: omniAdminProcedure.input(z3.object({ email: z3.string().trim().email().max(320) })).query(({ input }) => getUserAccessControl(input.email)),
      accountRestrictions: omniAdminProcedure.query(() => listAccountRestrictions()),
      users: omniAdminProcedure.input(z3.object({ limit: z3.number().int().min(1).max(250).optional() }).optional()).query(({ input }) => listManualProfilesForAdministrator(input?.limit ?? 250)),
      deleteAccounts: omniAdminProcedure.input(z3.object({ emails: z3.array(z3.string().trim().email().max(320)).min(1).max(50) })).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        const emails = [...new Set(input.emails.map((email) => email.toLowerCase()))];
        const results = [];
        for (const email of emails) {
          try {
            const deleted = await deleteSupabaseManualAccountByAdmin(email);
            try {
              await deleteManualAccountData(email);
            } catch (cleanupError) {
              console.warn("[Admin] Optional legacy data cleanup deferred", cleanupError);
            }
            await createAdminAuditLog({ actorUserId, action: "delete_manual_account", targetType: "user", targetId: email, details: "admin account deletion" });
            results.push(deleted);
          } catch (error) {
            results.push({ email, deleted: false, error: error instanceof Error ? error.message : "Unable to delete account." });
          }
        }
        return { requested: emails.length, deleted: results.filter((item) => item.deleted).length, results };
      }),
      subscriptions: omniAdminProcedure.query(() => listSubscriptionRequests()),
      reviewSubscription: omniAdminProcedure.input(z3.object({ id: z3.number().int().positive(), decision: z3.enum(["approved", "rejected"]), note: z3.string().trim().max(500).optional() })).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        const request = await reviewSubscriptionRequest(input.id, input.decision, actorUserId, input.note);
        await createAdminAuditLog({ actorUserId, action: `${input.decision}_subscription`, targetType: "subscription", targetId: String(input.id), details: `${request.plan}:${request.manualEmail}` });
        try {
          await sendSubscriptionStatusPush({ email: request.manualEmail, plan: request.plan, decision: input.decision });
        } catch (error) {
          console.error("[Subscription] User push notification deferred", error);
        }
        if (input.decision === "approved") {
          try {
            await notifyTelegramSubscriptionApproved(request.userName);
          } catch (error) {
            console.error("[Subscription] Telegram approval notification deferred", error);
          }
        }
        return request;
      }),
      promoCodes: router({
        list: omniAdminProcedure.query(() => listPromoCodes()),
        redemptions: omniAdminProcedure.input(z3.object({ limit: z3.number().int().min(1).max(100).optional() }).optional()).query(({ input }) => listPromoRedemptions(input?.limit ?? 50)),
        create: omniAdminProcedure.input(z3.object({ code: z3.string().trim().min(3).max(24), discountType: z3.enum(["percent", "fixed"]), discountValue: z3.number().int().min(1).max(1e5), maxUses: z3.number().int().min(1).max(1e5).nullable().optional(), expiresAt: z3.string().trim().max(40).nullable().optional() })).mutation(async ({ ctx, input }) => {
          const actorUserId = ctx.user?.id ?? ctx.manualUserId;
          if (!actorUserId) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
          const checked = validatePromoCodeInput(input);
          if (!checked.ok) throw new TRPCError4({ code: "BAD_REQUEST", message: checked.error });
          const created = await createPromoCode({ ...checked.value, expiresAt: checked.value.expiresAt ? new Date(checked.value.expiresAt) : null, createdByUserId: actorUserId });
          await createAdminAuditLog({ actorUserId, action: "create_promo_code", targetType: "promo_code", targetId: String(created.id), details: `${created.code}:${created.discountType}:${created.discountValue}` });
          return created;
        }),
        setActive: omniAdminProcedure.input(z3.object({ id: z3.number().int().positive(), active: z3.boolean() })).mutation(async ({ ctx, input }) => {
          const actorUserId = ctx.user?.id ?? ctx.manualUserId;
          if (!actorUserId) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
          const updated = await setPromoCodeActive(input.id, input.active);
          await createAdminAuditLog({ actorUserId, action: input.active ? "enable_promo_code" : "disable_promo_code", targetType: "promo_code", targetId: String(updated.id), details: updated.code });
          return updated;
        })
      }),
      grants: router({
        list: omniAdminProcedure.query(() => listSubscriptionGrants()),
        candidates: omniAdminProcedure.query(async () => {
          const [profiles, known] = await Promise.all([
            listManualProfilesForAdministrator(400).catch(() => []),
            listKnownMembers()
          ]);
          const names = /* @__PURE__ */ new Map();
          for (const member of known) names.set(member.email.toLowerCase(), member.name);
          for (const profile of profiles) names.set(profile.email.toLowerCase(), profile.fullName);
          names.delete(OMNI_ADMIN_EMAIL.toLowerCase());
          return [...names.entries()].map(([email, name]) => ({ email, name })).sort((a, b) => a.name.localeCompare(b.name, "ar"));
        }),
        createMany: omniAdminProcedure.input(z3.object({ emails: z3.array(z3.string().trim().email().max(320)).min(1).max(50), tier: z3.enum(["pro", "elite"]), durationDays: z3.number().int().min(1).max(3650).nullable().optional(), reason: z3.string().trim().max(300).optional() })).mutation(async ({ ctx, input }) => {
          const actorUserId = ctx.user?.id ?? ctx.manualUserId;
          if (!actorUserId) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
          const checked = validateGrantInput({ tier: input.tier, durationDays: input.durationDays ?? null, reason: input.reason ?? null });
          if (!checked.ok) throw new TRPCError4({ code: "BAD_REQUEST", message: checked.error });
          const created = [];
          const skipped = [];
          for (const raw of input.emails) {
            const email = raw.trim().toLowerCase();
            try {
              const grant = await createSubscriptionGrant({ email, tier: checked.value.tier, durationDays: checked.value.durationDays, expiresAt: checked.value.expiresAt ? new Date(checked.value.expiresAt) : null, reason: checked.value.reason, grantedByUserId: actorUserId });
              created.push({ email, id: grant.id });
              await createAdminAuditLog({ actorUserId, action: "grant_subscription", targetType: "subscription_grant", targetId: String(grant.id), details: `${email}:${grant.tier}:${grant.durationDays ?? "open"}` });
              try {
                await sendSubscriptionGrantPush({ email, tier: grant.tier, durationDays: grant.durationDays ?? null });
              } catch (error) {
                console.error("[Grant] Push notification deferred", error);
              }
            } catch (error) {
              skipped.push({ email, reason: error instanceof Error && error.message ? error.message : "\u062A\u0639\u0630\u0631 \u0645\u0646\u062D \u0627\u0644\u0627\u0634\u062A\u0631\u0627\u0643." });
            }
          }
          return { created, skipped };
        }),
        create: omniAdminProcedure.input(z3.object({ email: z3.string().trim().email().max(320), tier: z3.enum(["pro", "elite"]), durationDays: z3.number().int().min(1).max(3650).nullable().optional(), reason: z3.string().trim().max(300).optional() })).mutation(async ({ ctx, input }) => {
          const actorUserId = ctx.user?.id ?? ctx.manualUserId;
          if (!actorUserId) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
          const checked = validateGrantInput({ tier: input.tier, durationDays: input.durationDays ?? null, reason: input.reason ?? null });
          if (!checked.ok) throw new TRPCError4({ code: "BAD_REQUEST", message: checked.error });
          const created = await createSubscriptionGrant({ email: input.email, tier: checked.value.tier, durationDays: checked.value.durationDays, expiresAt: checked.value.expiresAt ? new Date(checked.value.expiresAt) : null, reason: checked.value.reason, grantedByUserId: actorUserId });
          await createAdminAuditLog({ actorUserId, action: "grant_subscription", targetType: "subscription_grant", targetId: String(created.id), details: `${created.email}:${created.tier}:${created.durationDays ?? "open"}` });
          return created;
        }),
        revoke: omniAdminProcedure.input(z3.object({ id: z3.number().int().positive() })).mutation(async ({ ctx, input }) => {
          const actorUserId = ctx.user?.id ?? ctx.manualUserId;
          if (!actorUserId) throw new TRPCError4({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
          const revoked = await revokeSubscriptionGrant(input.id, actorUserId);
          await createAdminAuditLog({ actorUserId, action: "revoke_subscription_grant", targetType: "subscription_grant", targetId: String(input.id), details: revoked.email });
          return revoked;
        })
      })
    })
  })
  // TODO: add feature routers here, e.g.
  // todo: router({
  //   list: protectedProcedure.query(({ ctx }) =>
  //     db.getUserTodos(ctx.user.id)
  //   ),
  // }),
});

// server/_core/context.ts
async function createContext(opts) {
  let user = null;
  let manualUserEmail = null;
  let manualUserId = null;
  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch (error) {
    user = null;
  }
  try {
    manualUserEmail = await getSupabaseManualUserEmail(opts.req.header("x-omni-manual-token"));
    if (manualUserEmail) {
      const openId = `supabase:${manualUserEmail}`;
      await upsertUser({
        openId,
        email: manualUserEmail,
        name: manualUserEmail === "mohamedseo2002@gmail.com" ? "OMNI LIFE Administrator" : null,
        loginMethod: "supabase",
        role: manualUserEmail === "mohamedseo2002@gmail.com" ? "admin" : "user",
        lastSignedIn: /* @__PURE__ */ new Date()
      });
      manualUserId = (await getUserByOpenId(openId))?.id ?? null;
    }
  } catch {
    manualUserEmail = null;
    manualUserId = null;
  }
  return {
    req: opts.req,
    res: opts.res,
    user,
    manualUserEmail,
    manualUserId
  };
}

// server/telegram-webhook.ts
import { randomUUID as randomUUID2 } from "crypto";
function isValidWebhookSecret(value) {
  return Boolean(value) && value === getTelegramWebhookSecret();
}
function registerTelegramWebhookRoutes(app) {
  app.post("/api/telegram/webhook", async (req, res) => {
    const providedSecret = req.header("x-telegram-bot-api-secret-token");
    if (!isValidWebhookSecret(providedSecret)) {
      res.sendStatus(401);
      return;
    }
    try {
      await handleTelegramUpdate(req.body);
      res.sendStatus(200);
    } catch {
      const requestId = randomUUID2();
      console.error(`[Telegram] webhook processing failed request=${requestId}`);
      res.status(500).json({ ok: false, code: "TELEGRAM_WEBHOOK_PROCESSING_FAILED", requestId });
    }
  });
}

// server/notification-campaign-scheduled.ts
function registerNotificationCampaignScheduledRoute(app) {
  app.post("/api/scheduled/notification-campaign", async (req, res) => {
    try {
      const user = await sdk.authenticateRequest(req);
      if (!user.isCron || !user.taskUid) return res.status(403).json({ error: "cron-only" });
      const campaign = await getNotificationCampaignByTaskUid(user.taskUid);
      if (!campaign) return res.json({ ok: true, skipped: "orphan" });
      const result = await dispatchNotificationCampaign(campaign.id);
      return res.json({ ok: true, campaignId: campaign.id, result });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("[NotificationCampaign] Scheduled delivery failed", error);
      return res.status(500).json({ error: message, context: { path: req.path }, timestamp: (/* @__PURE__ */ new Date()).toISOString() });
    }
  });
}

// server/weekly-retrospective-scheduled.ts
function registerWeeklyRetrospectiveScheduledRoute(app) {
  app.post("/api/scheduled/weekly-retrospective", async (req, res) => {
    try {
      const actor = await sdk.authenticateRequest(req);
      if (!actor.isCron) return res.status(403).json({ error: "cron-only" });
      const generated = await generateWeeklyRetrospectives();
      return res.json({ ok: true, generated: generated.length });
    } catch (error) {
      console.error("[WeeklyRetrospective] Scheduled execution failed", error);
      return res.status(500).json({ error: "weekly-retrospective-failed" });
    }
  });
}

// server/_core/app.ts
function createApp() {
  const app = express();
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.header("Access-Control-Allow-Origin", origin);
    }
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.header(
      "Access-Control-Allow-Headers",
      "Origin, X-Requested-With, Content-Type, Accept, Authorization"
    );
    res.header("Access-Control-Allow-Credentials", "true");
    if (req.method === "OPTIONS") {
      res.sendStatus(200);
      return;
    }
    next();
  });
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  registerTelegramWebhookRoutes(app);
  registerNotificationCampaignScheduledRoute(app);
  registerWeeklyRetrospectiveScheduledRoute(app);
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext
    })
  );
  return app;
}
export {
  createApp
};

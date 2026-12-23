import { COOKIE_NAME } from "../shared/const.js";
import { isAuthorizedOmniAdmin, OMNI_ADMIN_EMAIL } from "../shared/admin-access.js";
import { getSessionCookieOptions } from "./_core/cookies";
import { parse as parseCookie } from "cookie";
import { createHeartbeatJob, listHeartbeatJobs } from "./_core/heartbeat";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { scryptSync, timingSafeEqual } from "crypto";
import * as db from "./db";
import { addShareListItem, createShareInvite, createShareList, ensureSharedListTables, joinShareList, listShareInvitesFor, listShareLists, respondToShareCode, respondToShareInvite, revokeShareInvite, setShareSettled, toggleShareListItem } from "./share-store";
import { verifyShareCaller, type ShareCaller } from "./share-service";
import { dispatchNotificationCampaign, sendSubscriptionGrantPush, sendSubscriptionStatusPush } from "./notification-campaign-service";
import { sectionForCategory, serializeMutedSections } from "../shared/notification-sections.js";
import { isNotificationScreen } from "../shared/notification-screens.js";
import { storageGetSignedUrl, storagePut } from "./storage";
import { generateGeminiJson, generateGeminiText } from "./gemini-service";
import { askAdvisor, consumeAdvisorQuota } from "./advisor";
import { goalCoachStatus, runGoalCoach } from "./goal-coach";
import { transcribeAudio } from "./_core/voiceTranscription";
import { manualLoginSchema, manualRegistrationSchema, telegramPasswordResetConfirmationSchema, telegramPasswordResetRequestSchema } from "../shared/manual-profile-validation.js";
import * as supabase from "./supabase";
import { parseVoiceQuickIntent } from "../lib/voice-intent";
import { generateWeeklyRetrospectives } from "./weekly-retrospective-service";
import { areTaskSpecificFrictionSteps } from "./friction-step-validation";
import { isSupportedSupportLinkUrl, normalizeSupportLinkUrl } from "../lib/support-link-url";
import { applyPromoToPrice, grantEntitlementTier, normalizePromoCode, promoRejectionReason, validateGrantInput, validatePromoCodeInput } from "../shared/promo-codes";

const omniAdminProcedure = publicProcedure.use(({ ctx, next }) => {
  if (!isAuthorizedOmniAdmin(ctx.user?.email ?? ctx.manualUserEmail)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Administrator access is restricted." });
  }
  return next();
});

const campaignSectionSchema = z.enum(["tasks", "habits", "relationships", "other"]);

const campaignInputSchema = z.object({
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(3).max(500),
  destinationUrl: z.string().trim().url().max(1024).refine((value) => /^https?:\/\//i.test(value), "Only HTTP(S) links are supported.").optional(),
  category: z.enum(["announcement", "promotion", "usage_tip", "rating_reminder", "habit_tip", "task_tip"]),
  section: campaignSectionSchema.optional(),
  targetScreen: z.string().trim().max(32).optional(),
  audience: z.enum(["all_opted_in", "manual_users", "oauth_users"]),
  delivery: z.enum(["send_now", "schedule"]),
  scheduledAt: z.date().optional(),
});

const inAppAdInputSchema = z.object({
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(3).max(500),
  ctaLabel: z.string().trim().min(2).max(80),
  placement: z.enum(["home", "tasks", "habits", "finance"]),
  destinationUrl: z.string().url().max(1024).optional(),
  startsAt: z.date().optional(),
  endsAt: z.date().optional(),
});

function campaignCron(scheduledAt: Date) {
  return `0 ${scheduledAt.getUTCMinutes()} ${scheduledAt.getUTCHours()} ${scheduledAt.getUTCDate()} ${scheduledAt.getUTCMonth() + 1} *`;
}

const feedbackInputSchema = z.object({ userName: z.string().trim().min(2).max(160), type: z.enum(["suggestion", "question"]), message: z.string().trim().min(5).max(2000) });
const supportLinkFieldsSchema = z.object({ label: z.string().trim().min(2).max(120), url: z.string().trim().min(3).max(1024), type: z.enum(["support", "faq"]) });
const normalizeSupportLinkInput = <T extends { url: string }>(input: T) => ({ ...input, url: normalizeSupportLinkUrl(input.url) });
const supportLinkInputSchema = supportLinkFieldsSchema.transform(normalizeSupportLinkInput).refine((input) => isSupportedSupportLinkUrl(input.url), { message: "A valid HTTP(S) support link is required.", path: ["url"] });
const supportLinkUpdateSchema = supportLinkFieldsSchema.extend({ id: z.number().int().positive() }).transform(normalizeSupportLinkInput).refine((input) => isSupportedSupportLinkUrl(input.url), { message: "A valid HTTP(S) support link is required.", path: ["url"] });
const subscriptionInputSchema = z.object({ userName: z.string().trim().min(2).max(160), plan: z.enum(["pro_monthly", "pro_annual", "lifetime"]), amountEgp: z.number().int().positive().max(10_000), paymentMethod: z.enum(["instapay", "vodafone_cash"]), senderPhone: z.string().trim().min(7).max(32), receiptBase64: z.string().min(64).max(7_000_000), receiptContentType: z.enum(["image/jpeg", "image/png", "image/webp"]), promoCode: z.string().trim().max(24).optional() });
const manualAccountDeletionSchema = manualLoginSchema.extend({ confirmation: z.literal("DELETE") });


/**
 * خدمة المشاركة المستقلة: بتتحقق من هوية المتصل من هيدرز التطبيق (userId + توكن HMAC)،
 * مش من جلسة التطبيق الأساسية. أي متصل من غير توكن سليم بياخد UNAUTHORIZED فورًا.
 */
function requireShareCaller(ctx: { req: { headers: Record<string, string | string[] | undefined> } }): ShareCaller {
  const headerValue = (name: string) => {
    const raw = ctx.req.headers[name];
    return Array.isArray(raw) ? raw[0] ?? null : raw ?? null;
  };
  const caller = verifyShareCaller({
    userId: headerValue("x-omni-user-id"),
    token: headerValue("x-omni-share-token"),
    key: process.env.SHARE_TOKEN_KEY ?? "",
  });
  if (!caller) throw new TRPCError({ code: "UNAUTHORIZED", message: "A valid share token is required." });
  return caller;
}

function requireSignedInIdentity(ctx: { user?: { id: number; email: string | null; name: string | null } | null; manualUserId?: number | null; manualUserEmail?: string | null }) {
  const email = ctx.manualUserEmail ?? ctx.user?.email;
  if (!email) throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in before submitting this request." });
  return { userId: ctx.user?.id ?? ctx.manualUserId ?? null, email: email.toLowerCase() };
}

function receiptExtension(contentType: "image/jpeg" | "image/png" | "image/webp") { return contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg"; }

function matchesLegacyManualPassword(pin: string, pinSalt: string, pinHash: string) {
  const expected = Buffer.from(pinHash, "hex");
  const actual = Buffer.from(scryptSync(pin, pinSalt, 64).toString("hex"), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

async function migrateVerifiedLegacyManualProfile(email: string, pin: string) {
  const legacy = await db.getManualProfileByEmail(email.toLowerCase());
  if (!legacy || !matchesLegacyManualPassword(pin, legacy.pinSalt, legacy.pinHash)) return null;
  return supabase.registerSupabaseManualProfile({
    fullName: legacy.fullName,
    birthDate: new Date(legacy.birthDate).toISOString().slice(0, 10),
    email: legacy.email,
    phone: legacy.phone,
    secondaryContact: legacy.secondaryContact ?? undefined,
    pin,
  });
}

export const appRouter = router({
  // مساعد الأهداف: Groq → OpenRouter → Gemini، والمفاتيح على السيرفر بس.
  goalCoach: router({
    status: publicProcedure.query(() => goalCoachStatus()),
    run: publicProcedure
      .input(z.object({
        action: z.enum(["draft_goal", "split_steps", "suggest_habits", "improve_habit"]),
        title: z.string().trim().max(200).optional(),
        outcome: z.string().trim().max(300).optional(),
        steps: z.array(z.string().trim().max(160)).max(12).optional(),
        habits: z.array(z.string().trim().max(160)).max(8).optional(),
        year: z.number().int().min(2000).max(2100).nullable().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const identity = ctx.user?.email ?? ctx.manualUserEmail ?? null;
        return runGoalCoach({ ...input, identity });
      }),
  }),
  // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  voiceQuickCapture: router({
    process: publicProcedure
      .input(z.object({ audioBase64: z.string().min(64).max(16_000_000), contentType: z.enum(["audio/m4a", "audio/mp4", "audio/webm", "audio/wav", "audio/ogg"]) }))
      .mutation(async ({ ctx, input }) => {
        requireSignedInIdentity(ctx);
        const transcription = await transcribeAudio({
          audioUrl: `data:${input.contentType};base64,${input.audioBase64}`,
          language: "ar",
          prompt: "Arabic OMNI LIFE voice capture. Preserve amounts, dates, task titles, and merchant names exactly.",
        });
        if ("error" in transcription) throw new TRPCError({ code: "BAD_REQUEST", message: transcription.error });
        const text = transcription.text.trim();
        if (!text) throw new TRPCError({ code: "BAD_REQUEST", message: "No speech was detected." });
        return { text, intent: parseVoiceQuickIntent(text) };
      }),
  }),
  weeklyRetrospective: router({
    syncSnapshot: publicProcedure
      .input(z.object({ persona: z.enum(["gentle", "strict"]), completedTasks: z.number().int().min(0), delayedTasks: z.number().int().min(0), habitsCompleted: z.number().int().min(0), habitsPlanned: z.number().int().min(0), expensesEgp: z.number().min(0), budgetOverages: z.number().int().min(0), xpEarned: z.number().int().min(0), energyRecharge: z.number().int().min(0).default(0), energyBalanced: z.number().int().min(0).default(0), energyDrain: z.number().int().min(0).default(0) }))
      .mutation(async ({ ctx, input }) => {
        const identity = requireSignedInIdentity(ctx);
        await db.upsertWeeklyAnalyticsSnapshot({ email: identity.email, persona: input.persona, payload: JSON.stringify(input) });
        return { ok: true };
      }),
    latest: publicProcedure.query(async ({ ctx }) => {
      const identity = requireSignedInIdentity(ctx);
      return db.getLatestWeeklyReport(identity.email);
    }),
    enableFridaySchedule: omniAdminProcedure.mutation(async ({ ctx }) => {
      const session = parseCookie(ctx.req.headers.cookie ?? "")[COOKIE_NAME] ?? "";
      const existing = await listHeartbeatJobs(session, { pageSize: 100 });
      const job = existing.jobs.find((item) => item.name === "omni-weekly-retrospective");
      if (job) return { taskUid: job.taskUid, reused: true, nextExecutionAt: job.nextExecutionAt ?? null };
      const created = await createHeartbeatJob({ name: "omni-weekly-retrospective", cron: "0 0 18 * * 5", path: "/api/scheduled/weekly-retrospective", description: "OMNI LIFE Friday 21:00 GMT+3 weekly retrospective" }, session);
      return { ...created, reused: false };
    }),
    runNowForAdmin: omniAdminProcedure.mutation(async () => ({ generated: await generateWeeklyRetrospectives() })),
  }),
  gamification: router({
    current: publicProcedure.query(async ({ ctx }) => {
      const identity = requireSignedInIdentity(ctx);
      return db.getGamification(identity.email);
    }),
    save: publicProcedure
      .input(z.object({ xp: z.number().int().min(0), level: z.number().int().min(1), completedTasks: z.number().int().min(0), habitDays: z.number().int().min(0), financeDays: z.number().int().min(0), badges: z.array(z.string().min(1).max(80)).max(10) }))
      .mutation(async ({ ctx, input }) => {
        const identity = requireSignedInIdentity(ctx);
        await db.upsertGamification({ email: identity.email, xpPoints: input.xp, level: input.level, completedTasks: input.completedTasks, habitDays: input.habitDays, financeDays: input.financeDays, badges: input.badges });
        return { ok: true };
      }),
  }),
  behavioralState: router({
    current: publicProcedure.query(async ({ ctx }) => db.getBehavioralState(requireSignedInIdentity(ctx).email)),
    focusTimeSummary: publicProcedure.query(async ({ ctx }) => db.getFocusTimeSummary(requireSignedInIdentity(ctx).email)),
    save: publicProcedure
      .input(z.object({
        tasks: z.array(z.object({ id: z.string().min(1).max(128), title: z.string().trim().min(1).max(160), detail: z.string().max(1000), energy: z.enum(["high", "medium", "low"]), priority: z.enum(["high", "medium"]), done: z.boolean(), reschedules: z.number().int().min(0), scheduledAt: z.string().datetime().optional(), ifThenPlan: z.object({ ifCondition: z.string().trim().min(1).max(180), thenAction: z.string().trim().min(1).max(220) }).optional(), energyImpact: z.enum(["recharge", "balanced", "drain"]).optional(), isMicroGoal: z.boolean().optional(), estimatedPomodoros: z.number().int().min(1).max(99).optional(), completedPomodoros: z.number().int().min(0).max(999).optional(), project: z.string().trim().min(1).max(120).optional(), tags: z.array(z.string().trim().min(1).max(40)).max(10).optional() })).max(200),
        habits: z.array(z.object({ id: z.string().min(1).max(128), title: z.string().trim().min(1).max(160), detail: z.string().max(1000), frequency: z.enum(["daily", "weekly", "monthly", "yearly"]), reminderTimes: z.array(z.string().datetime()).max(8), streak: z.number().int().min(0), ifThenPlan: z.object({ ifCondition: z.string().trim().min(1).max(180), thenAction: z.string().trim().min(1).max(220) }).optional(), isMicroGoal: z.boolean().optional() })).max(100),
      }))
      .mutation(async ({ ctx, input }) => {
        const identity = requireSignedInIdentity(ctx);
        await db.upsertBehavioralState({ email: identity.email, ...input });
        return { ok: true };
      }),
    recordFocusSession: publicProcedure.input(z.object({ taskId: z.string().min(1).max(128), sessionIndex: z.number().int().min(1).max(999), durationMinutes: z.number().int().min(1).max(120).default(25), project: z.string().trim().min(1).max(120).optional(), tags: z.array(z.string().trim().min(1).max(40)).max(10).optional() })).mutation(async ({ ctx, input }) => {
      const identity = requireSignedInIdentity(ctx);
      await db.recordFocusSession({ email: identity.email, ...input });
      return { ok: true };
    }),
  }),
  userData: router({
    get: publicProcedure.query(async ({ ctx }) => {
      const identity = requireSignedInIdentity(ctx);
      const snapshot = await db.getUserDataSnapshot(identity.email);
      return snapshot;
    }),
    // Older app builds don't send a revision and cannot overwrite an account snapshot.
    put: publicProcedure.input(z.object({ payload: z.string().min(2).max(4_000_000), expectedRevision: z.number().int().nonnegative(), account: z.string().email(), checkpoint: z.boolean().optional() }))
      .mutation(({ ctx, input }) => {
        const { email } = requireSignedInIdentity(ctx);
        if (email !== input.account) throw new TRPCError({ code: "FORBIDDEN" });
        return db.putUserDataSnapshot({ email, ...input });
      }),
    backups: publicProcedure.query(({ ctx }) => db.listUserDataBackups(requireSignedInIdentity(ctx).email)),
    restore: publicProcedure.input(z.object({ id: z.number().int().positive(), expectedRevision: z.number().int().positive(), account: z.string().email() }))
      .mutation(({ ctx, input }) => {
        const { email } = requireSignedInIdentity(ctx);
        if (email !== input.account) throw new TRPCError({ code: "FORBIDDEN" });
        return db.putUserDataSnapshot({ email, expectedRevision: input.expectedRevision, restoreId: input.id });
      }),
  }),
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),
  productivityCoach: router({
    advise: publicProcedure.input(z.object({
      message: z.string().trim().min(1).max(800),
      isArabic: z.boolean(),
      energy: z.enum(["high", "low"]),
      mood: z.enum(["good", "low"]),
      tasks: z.array(z.object({ title: z.string().max(160), detail: z.string().max(500), energy: z.enum(["high", "medium", "low"]), priority: z.enum(["high", "medium"]), done: z.boolean() })).max(12),
      identity: z.string().trim().max(120).optional(),
      context: z.object({
        openTasks: z.number().int().nonnegative().max(2000).optional(),
        doneToday: z.number().int().nonnegative().max(2000).optional(),
        todaySpendEgp: z.number().nonnegative().max(10_000_000).optional(),
        monthSpendEgp: z.number().nonnegative().max(100_000_000).optional(),
        topCategory: z.string().trim().max(80).optional(),
        habitsDone: z.number().int().nonnegative().max(2000).optional(),
        habitsPlanned: z.number().int().nonnegative().max(2000).optional(),
        nextPrayer: z.string().trim().max(60).optional(),
        waterMl: z.number().nonnegative().max(20_000).optional(),
        balanceEgp: z.number().nonnegative().max(100_000_000).optional(),
      }).optional(),
    })).mutation(async ({ input }) => {
      const quota = consumeAdvisorQuota(input.identity ?? "anonymous");
      if (!quota.allowed) {
        return {
          message: input.isArabic
            ? `وصلت للحد اليومي (${quota.limit} رسالة). نكمل بكرة، وأقدر أساعدك دلوقتي بالملخصات الجاهزة في التطبيق.`
            : `You reached today's limit (${quota.limit} messages). We can continue tomorrow, and the built-in summaries are here meanwhile.`,
          remaining: 0,
          limit: quota.limit,
        };
      }
      const context = Object.fromEntries(Object.entries(input.context ?? {}).filter(([, value]) => value !== undefined && value !== null));
      const message = await generateGeminiText({
        system: `You are the OMNI LIFE advisor inside a personal life app. Reply only in ${input.isArabic ? "Egyptian Arabic" : "English"}. Be brief and concrete: one observation, then one immediate next action (5–15 minutes), then at most two short steps. You may answer any question about the app or the user's own numbers in the context — use their real numbers when given and never invent one. Respect reported energy and mood. Refuse risky financial advice (investing, loans, speculation) and suggest a professional. Never diagnose mental health. Never mention being a model or a server. At most 500 characters.`,
        prompt: JSON.stringify({ userMessage: input.message, energy: input.energy, mood: input.mood, openTasks: input.tasks.filter((task) => !task.done), context }),
        maxOutputTokens: 420,
      });
      return { message, remaining: quota.remaining, limit: quota.limit };
    }),
  }),
  aiAssistance: router({
    frictionSteps: publicProcedure.input(z.object({ title: z.string().trim().min(1).max(160), detail: z.string().trim().max(500).optional(), isArabic: z.boolean() })).mutation(async ({ input }) => {
      const title = input.title.trim();
      const detail = input.detail?.trim() ?? "";
      const system = `You create three very small, concrete anti-procrastination actions. Reply only as JSON: {"steps":["string","string","string"]}. Use only ${input.isArabic ? "Arabic" : "English"}. The three actions must be different and immediately practical. If task detail exists, at least two actions must use a concrete word or constraint from it. Do not repeat the task title; the app adds it automatically. Do not use generic actions that could fit another task. Do not add medical advice, explanations, markdown, or more than three actions.`;
      const readSteps = (payload: { steps?: string[] }) => (payload.steps ?? []).map((step) => step.trim()).filter((step) => step.length >= 3 && step.length <= 180).slice(0, 3);
      const generate = (correction = "") => generateGeminiJson<{ steps?: string[] }>({ system, prompt: JSON.stringify({ taskTitle: title, taskDetail: detail, correction }), maxOutputTokens: 900 });
      let steps = readSteps(await generate());
      if (!areTaskSpecificFrictionSteps(steps, title, detail)) {
        steps = readSteps(await generate("The previous answer was too generic or repeated. Return three different short actions, and use task-detail words in at least two actions."));
      }
      if (!areTaskSpecificFrictionSteps(steps, title, detail)) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Gemini did not return task-specific steps." });
      return { steps: steps.map((step) => `«${title}»: ${step}`) };
    }),
    notificationCopy: publicProcedure.input(z.object({ userName: z.string().trim().min(1).max(80).optional(), isArabic: z.boolean(), taskTitles: z.array(z.string().trim().min(1).max(160)).max(8), habitTitles: z.array(z.string().trim().min(1).max(160)).max(8), staleIdeaTitles: z.array(z.string().trim().min(1).max(160)).max(6).default([]) })).mutation(async ({ input }) => {
      const payload = await generateGeminiJson<{ morning?: string[]; task?: string[]; finance?: string[]; ideas?: string[]; evening?: string[]; habit?: string[] }>({
        system: `Create short, practical OMNI LIFE local-notification bodies. Reply only as JSON with six arrays named morning, task, finance, ideas, evening, habit. Each array must have exactly three distinct strings in ${input.isArabic ? "Arabic" : "English"}, each 25–150 characters. Be encouraging, non-medical, and avoid urgency or guilt. If a user name is supplied, include it naturally in every morning and evening option. Refer to supplied task, habit, or stale-idea names only when useful.`,
        prompt: JSON.stringify({ userName: input.userName ?? "", openTaskTitles: input.taskTitles, habitTitles: input.habitTitles, staleIdeaTitles: input.staleIdeaTitles }),
        maxOutputTokens: 700,
      });
      const normalize = (items: string[] | undefined) => (items ?? []).map((item) => item.trim()).filter((item) => item.length >= 8 && item.length <= 180).slice(0, 3);
      const copy = { morning: normalize(payload.morning), task: normalize(payload.task), finance: normalize(payload.finance), ideas: normalize(payload.ideas), evening: normalize(payload.evening), habit: normalize(payload.habit) };
      if (Object.values(copy).some((items) => items.length !== 3)) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Gemini did not return usable notification copy." });
      return copy;
    }),
    advisor: publicProcedure.input(z.object({
      message: z.string().trim().min(1).max(600),
      isArabic: z.boolean(),
      userName: z.string().trim().max(80).optional(),
      identity: z.string().trim().max(120).optional(),
      context: z.object({
        openTasks: z.number().int().nonnegative().max(2000).optional(),
        doneToday: z.number().int().nonnegative().max(2000).optional(),
        todaySpendEgp: z.number().nonnegative().max(10_000_000).optional(),
        monthSpendEgp: z.number().nonnegative().max(100_000_000).optional(),
        topCategory: z.string().trim().max(80).optional(),
        habitsDone: z.number().int().nonnegative().max(2000).optional(),
        habitsPlanned: z.number().int().nonnegative().max(2000).optional(),
        nextPrayer: z.string().trim().max(60).optional(),
        waterMl: z.number().nonnegative().max(20_000).optional(),
        balanceEgp: z.number().nonnegative().max(100_000_000).optional(),
      }).optional(),
    })).mutation(async ({ input }) => askAdvisor(input)),
    contextualAlert: publicProcedure.input(z.object({ kind: z.enum(["spending", "relationship", "stale_idea"]), isArabic: z.boolean(), userName: z.string().trim().min(1).max(80).optional(), context: z.object({ contactName: z.string().trim().max(160).optional(), purpose: z.string().trim().max(300).optional(), ideaTitle: z.string().trim().max(160).optional(), expenseTotalEgp: z.number().nonnegative().max(1_000_000).optional(), dailyLimitEgp: z.number().positive().max(1_000_000).optional(), reason: z.enum(["daily_limit", "rapid_withdrawals"]).optional() }) })).mutation(async ({ input }) => {
      const promptByKind = input.kind === "spending"
        ? "Write one playful but respectful spending warning. Mention the EGP amount and that the user can pause before the next expense. Never shame, diagnose, or encourage risky financial actions."
        : input.kind === "relationship"
          ? "Write one warm reminder to contact the named person about the stated purpose. Include both the name and purpose."
          : "Write one gentle decision prompt for the named old idea: turn it into a task or archive/delete it without guilt. Include the idea title.";
      const message = await generateGeminiText({
        system: `You write one local OMNI LIFE phone-notification body in ${input.isArabic ? "Arabic" : "English"}, 25–180 characters. ${promptByKind} Use the user name naturally if supplied. Return body text only, with no title, markdown, or emoji spam.`,
        prompt: JSON.stringify({ userName: input.userName ?? "", ...input.context }),
        maxOutputTokens: 180,
      });
      return { message: message.replace(/\s+/g, " ").trim().slice(0, 180) };
    }),
  }),
  /**
   * المشاركة بين اتنين: مصروف يتقسم أو مهمة تتبعت لحد.
   * مفيش أي مشاركة قبل ما الدعوة تتحول accepted — والدعوة بتوصل بكود/لينك للإيميل أو الموبايل.
   */
  sharing: router({
    create: publicProcedure
      .input(z.object({
        kind: z.enum(["expense", "task"]),
        target: z.string().trim().min(3).max(320),
        payload: z.record(z.string(), z.unknown()),
      }))
      .mutation(async ({ ctx, input }) => {
        const { email } = requireSignedInIdentity(ctx);
        const invite = await createShareInvite({ ownerEmail: email, kind: input.kind, payload: input.payload, target: input.target });
        if (!invite) throw new TRPCError({ code: "BAD_REQUEST", message: "Enter a valid email or mobile number." });
        return invite;
      }),
    list: publicProcedure.query(async ({ ctx }) => {
      const { email } = requireSignedInIdentity(ctx);
      const profile = await db.getManualProfileByEmail(email).catch(() => null);
      return listShareInvitesFor({ email, phone: profile?.phone ?? null });
    }),
    respond: publicProcedure
      .input(z.object({ code: z.string().trim().min(4).max(16), accept: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        const { email } = requireSignedInIdentity(ctx);
        const profile = await db.getManualProfileByEmail(email).catch(() => null);
        const invite = await respondToShareInvite({ code: input.code, email, phone: profile?.phone ?? null, accept: input.accept });
        if (!invite) throw new TRPCError({ code: "NOT_FOUND", message: "This invite is not yours or no longer exists." });
        return invite;
      }),
    settle: publicProcedure
      .input(z.object({ shareId: z.string().min(4).max(64), email: z.string().email(), settled: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        const requester = requireSignedInIdentity(ctx);
        const ok = await setShareSettled({ shareId: input.shareId, email: input.email, settled: input.settled, requesterEmail: requester.email });
        if (!ok) throw new TRPCError({ code: "FORBIDDEN", message: "Only a participant of an accepted share can settle it." });
        return { ok: true } as const;
      }),
  }),
  sharingService: router({
    create: publicProcedure
      .input(z.object({
        kind: z.enum(["expense", "task"]),
        target: z.string().trim().min(3).max(320),
        payload: z.record(z.string(), z.unknown()),
      }))
      .mutation(async ({ ctx, input }) => {
        const caller = requireShareCaller(ctx);
        const invite = await createShareInvite({ ownerEmail: caller.identity, kind: input.kind, payload: input.payload, target: input.target });
        if (!invite) throw new TRPCError({ code: "BAD_REQUEST", message: "Enter a valid email or mobile number." });
        return invite;
      }),
    list: publicProcedure.query(async ({ ctx }) => {
      const caller = requireShareCaller(ctx);
      return listShareInvitesFor({ email: caller.identity });
    }),
    respond: publicProcedure
      .input(z.object({ code: z.string().trim().min(4).max(16), accept: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        const caller = requireShareCaller(ctx);
        const invite = await respondToShareCode({ code: input.code, identity: caller.identity, accept: input.accept });
        if (!invite) throw new TRPCError({ code: "NOT_FOUND", message: "This invite is not yours or no longer exists." });
        return invite;
      }),
    settle: publicProcedure
      .input(z.object({ shareId: z.string().min(4).max(64), email: z.string().min(3).max(320), settled: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        const caller = requireShareCaller(ctx);
        const ok = await setShareSettled({ shareId: input.shareId, email: input.email, settled: input.settled, requesterEmail: caller.identity });
        if (!ok) throw new TRPCError({ code: "FORBIDDEN", message: "Only a participant of an accepted share can settle it." });
        return { ok: true } as const;
      }),
    /**
     * خطوة نشر لمرة واحدة: إنشاء جداول القوايم المشتركة.
     * إضافة بس (CREATE TABLE IF NOT EXISTS) — مفيش أي ALTER أو DROP.
     * محمي بمفتاح في البيئة، وبعد ما يتنفذ مرة واحدة بيتشال من الكود.
     */
    migrateLists: publicProcedure
      .input(z.object({ key: z.string().min(8).max(200) }))
      .mutation(async ({ input }) => {
        const expected = (process.env.OMNI_MIGRATE_KEY ?? "").trim();
        if (!expected || input.key !== expected) throw new TRPCError({ code: "UNAUTHORIZED", message: "Not allowed." });
        const created = await ensureSharedListTables();
        if (!created.ok) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: created.error });
        return created;
      }),
    createList: publicProcedure
      .input(z.object({ name: z.string().trim().min(2).max(120) }))
      .mutation(async ({ ctx, input }) => {
        const caller = requireShareCaller(ctx);
        const list = await createShareList({ ownerEmail: caller.identity, name: input.name });
        if (!list) throw new TRPCError({ code: "BAD_REQUEST", message: "Give the list a name first." });
        return list;
      }),
    listLists: publicProcedure.query(async ({ ctx }) => {
      const caller = requireShareCaller(ctx);
      return listShareLists(caller.identity);
    }),
    joinList: publicProcedure
      .input(z.object({ code: z.string().trim().min(4).max(16) }))
      .mutation(async ({ ctx, input }) => {
        const caller = requireShareCaller(ctx);
        const list = await joinShareList({ email: caller.identity, code: input.code });
        if (!list) throw new TRPCError({ code: "NOT_FOUND", message: "No list with that code." });
        return list;
      }),
    addListItem: publicProcedure
      .input(z.object({ listId: z.string().min(4).max(64), text: z.string().trim().min(1).max(240), amount: z.number().positive().max(1_000_000).nullable().optional() }))
      .mutation(async ({ ctx, input }) => {
        const caller = requireShareCaller(ctx);
        const list = await addShareListItem({ listId: input.listId, email: caller.identity, text: input.text, amount: input.amount ?? null });
        if (!list) throw new TRPCError({ code: "FORBIDDEN", message: "Only a member of the list can add items." });
        return list;
      }),
    toggleListItem: publicProcedure
      .input(z.object({ listId: z.string().min(4).max(64), itemId: z.string().min(4).max(64) }))
      .mutation(async ({ ctx, input }) => {
        const caller = requireShareCaller(ctx);
        const list = await toggleShareListItem({ listId: input.listId, email: caller.identity, itemId: input.itemId });
        if (!list) throw new TRPCError({ code: "FORBIDDEN", message: "Only a member of the list can change it." });
        return list;
      }),
    revoke: publicProcedure
      .input(z.object({ shareId: z.string().min(4).max(64) }))
      .mutation(async ({ ctx, input }) => {
        const caller = requireShareCaller(ctx);
        const ok = await revokeShareInvite({ shareId: input.shareId, requesterEmail: caller.identity });
        if (!ok) throw new TRPCError({ code: "FORBIDDEN", message: "Only the sender can revoke a pending invite." });
        return { ok: true } as const;
      }),
  }),
  manualAuth: router({
    // The public registration contract currently has no request-IP field and
    // intentionally relies on Supabase Auth/profile validation. The optional
    // IP-ledger helpers are reserved for future/admin flows and are non-blocking.
    register: publicProcedure.input(manualRegistrationSchema).mutation(async ({ input }) => {
      try {
        return await supabase.registerSupabaseManualProfile(input);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to create the account.";
        const isConflict = /already exists|already registered|duplicate|email_exists/i.test(message);
        const isInfrastructure = /supabase server credentials|unable to create the supabase account|unable to retrieve the supabase profile|database|connection|connect|timeout|fetch failed|network/i.test(message);
        throw new TRPCError({ code: isConflict ? "CONFLICT" : isInfrastructure ? "INTERNAL_SERVER_ERROR" : "BAD_REQUEST", message });
      }
    }),
    login: publicProcedure.input(manualLoginSchema).mutation(async ({ input }) => {
      try {
        return await supabase.loginSupabaseManualProfile(input.email, input.pin);
      } catch (error) {
        const reason = error instanceof supabase.ManualSignInError ? error.reason : "service";
        if (reason === "credentials") {
          if (!isAuthorizedOmniAdmin(input.email)) {
            try {
              const migrated = await migrateVerifiedLegacyManualProfile(input.email, input.pin);
              if (migrated) return migrated;
            } catch {
              throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "The account service is temporarily unavailable." });
            }
          }
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid email or password." });
        }
        if (reason === "verification" || reason === "restricted") throw new TRPCError({ code: "FORBIDDEN", message: reason === "verification" ? "Confirm your account email before signing in." : "This account is currently restricted by the administrator." });
        if (reason === "profile") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Your password was accepted, but the account profile is not ready. Contact support." });
        throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "The account service is temporarily unavailable." });
      }
    }),
    deleteAccount: publicProcedure.input(manualAccountDeletionSchema).mutation(async ({ input }) => {
      try {
        const result = await supabase.deleteSupabaseManualAccount(input.email, input.pin);
        await db.deleteManualAccountData(result.email);
        return { deleted: true } as const;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to reset the account.";
        throw new TRPCError({ code: message.includes("administrator") ? "FORBIDDEN" : "UNAUTHORIZED", message });
      }
    }),
    /**
     * حذف الحساب من جوه التطبيق للحسابات اللي مالهاش كلمة سر (جوجل/تليجرام).
     * بيعتمد على هوية الجلسة نفسها، والتأكيد (كتابة DELETE) إجباري في العميل.
     */
    deleteMyAccount: protectedProcedure.input(z.object({ confirmation: z.literal("DELETE") })).mutation(async ({ ctx }) => {
      const { email } = requireSignedInIdentity(ctx);
      if (email === OMNI_ADMIN_EMAIL) throw new TRPCError({ code: "FORBIDDEN", message: "The administrator account cannot be deleted here." });
      try {
        await supabase.deleteSupabaseManualAccountByAdmin(email);
      } catch (error) {
        // حساب محلي على الجهاز بس (مفيش صف في Supabase) — بنكمل بمسح بياناته.
        const message = error instanceof Error ? error.message : "";
        if (!/not found/i.test(message)) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Unable to delete the account." });
      }
      await db.deleteManualAccountData(email);
      return { deleted: true } as const;
    }),
    exportData: publicProcedure.input(manualLoginSchema).mutation(async ({ input }) => {
      try {
        const profile = await supabase.loginSupabaseManualProfile(input.email, input.pin);
        if (profile.email === OMNI_ADMIN_EMAIL) throw new Error("The administrator account cannot be exported here.");
        return await db.getManualAccountDataExport(profile.email);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unable to export the account.";
        throw new TRPCError({ code: message.includes("administrator") ? "FORBIDDEN" : "UNAUTHORIZED", message });
      }
    }),
    beginTelegramLink: publicProcedure.input(manualLoginSchema).mutation(async ({ input }) => {
      try {
        return await supabase.createTelegramLinkChallenge(input.email, input.pin);
      } catch {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Unable to start Telegram linking." });
      }
    }),
    requestTelegramPasswordReset: publicProcedure.input(telegramPasswordResetRequestSchema).mutation(async ({ input }) => {
      try {
        await supabase.requestTelegramPasswordResetByEmail(input.email);
      } catch (error) {
        console.error("[ManualAuth] Telegram reset request failed", error);
      }
      return { accepted: true } as const;
    }),
    confirmTelegramPasswordReset: publicProcedure.input(telegramPasswordResetConfirmationSchema).mutation(async ({ input }) => {
      try {
        return await supabase.confirmTelegramPasswordReset(input);
      } catch {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "The recovery code is invalid or expired." });
      }
    }),
  }),
  notifications: router({
    registerDevice: publicProcedure.input(z.object({
      expoPushToken: z.string().regex(/^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/, "Invalid Expo push token."),
      platform: z.enum(["ios", "android"]),
      optedIn: z.boolean(),
      mutedSections: z.array(campaignSectionSchema).max(4).optional(),
    })).mutation(async ({ ctx, input }) => {
      if (!ctx.user?.id && !ctx.manualUserEmail) throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in before registering this device." });
      return db.upsertNotificationDevice({
        userId: ctx.user?.id ?? ctx.manualUserId ?? null,
        manualEmail: ctx.manualUserEmail ?? ctx.user?.email ?? null,
        expoPushToken: input.expoPushToken,
        platform: input.platform,
        optedIn: input.optedIn,
        mutedSections: serializeMutedSections(input.mutedSections ?? []),
        active: input.optedIn,
      });
    }),
    setMutedSections: publicProcedure.input(z.object({ expoPushToken: z.string().min(20), mutedSections: z.array(campaignSectionSchema).max(4) })).mutation(async ({ ctx, input }) => {
      if (!ctx.user?.id && !ctx.manualUserEmail) throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in before updating notification preferences." });
      await db.setNotificationDeviceMutedSections(input.expoPushToken, serializeMutedSections(input.mutedSections));
      return { success: true } as const;
    }),
    setDeviceOptIn: publicProcedure.input(z.object({ expoPushToken: z.string().min(20), optedIn: z.boolean() })).mutation(async ({ ctx, input }) => {
      if (!ctx.user?.id && !ctx.manualUserEmail) throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in before updating notification preferences." });
      await db.setNotificationDeviceOptIn(input.expoPushToken, input.optedIn);
      return { success: true } as const;
    }),
    /** The same campaigns the phone receives, so a missed push still shows inside the app. */
    inbox: publicProcedure.query(async () => {
      const campaigns = await db.listRecentSentNotificationCampaigns(5);
      return campaigns.map((campaign) => ({
        campaignId: campaign.id,
        title: campaign.title,
        body: campaign.body,
        section: campaign.section,
        externalUrl: campaign.destinationUrl ?? null,
        screen: campaign.targetScreen || null,
        receivedAt: (campaign.sentAt ?? campaign.createdAt)?.toISOString() ?? null,
      }));
    }),
    recordCampaignLinkClick: publicProcedure.input(z.object({ campaignId: z.number().int().positive(), linkClickToken: z.string().uuid() })).mutation(({ input }) => db.recordNotificationCampaignLinkClick(input.campaignId, input.linkClickToken)),
  }),
  feedback: router({
    listSupportLinks: publicProcedure.query(() => db.listActiveSupportLinks()),
    submit: publicProcedure.input(feedbackInputSchema).mutation(async ({ ctx, input }) => {
      const identity = requireSignedInIdentity(ctx);
      const submission = await db.createFeedbackSubmission({ userId: identity.userId, manualEmail: identity.email, userName: input.userName, type: input.type, message: input.message });
      await db.recordFeatureUsage({ userId: identity.userId, manualEmail: identity.email, feature: "feedback" });
      return submission;
    }),
  }),
  reports: router({
    submit: publicProcedure.input(z.object({
      kind: z.enum(["bug", "suggestion"]),
      message: z.string().trim().min(10).max(2000),
      screen: z.string().trim().max(120).optional(),
      appVersion: z.string().trim().max(40).optional(),
      appBuild: z.string().trim().max(40).optional(),
      platform: z.string().trim().max(24).optional(),
      deviceModel: z.string().trim().max(120).optional(),
    })).mutation(async ({ ctx, input }) => {
      const identity = requireSignedInIdentity(ctx);
      const report = await db.createBugReport({ ...input, userId: identity.userId, email: identity.email });
      await db.recordFeatureUsage({ userId: identity.userId, manualEmail: identity.email, feature: "report" });
      return report;
    }),
    mine: publicProcedure.query(({ ctx }) => db.listBugReportsForEmail(requireSignedInIdentity(ctx).email)),
  }),
  advertisements: router({
    active: publicProcedure.input(z.object({ placement: z.enum(["home", "tasks", "habits", "finance"]) })).query(({ input }) => db.listActiveInAppAdvertisements(input.placement)),
  }),
  subscriptions: router({
    mine: publicProcedure.query(async ({ ctx }) => db.listSubscriptionsForEmail(requireSignedInIdentity(ctx).email)),
    entitlement: publicProcedure.query(async ({ ctx }) => {
      const identity = requireSignedInIdentity(ctx);
      const [comped, subscription, grant] = await Promise.all([
        supabase.getManualProfileCompedAccess(identity.email).catch(() => false),
        db.getEffectiveSubscriptionForEmail(identity.email),
        db.getActiveSubscriptionGrant(identity.email).catch(() => undefined),
      ]);
      if (comped) return { tier: "comped" as const, isCompedFree: true, expiresAt: null };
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
        const promo = await db.findPromoCodeByCode(requestedCode);
        if (!promo) throw new TRPCError({ code: "BAD_REQUEST", message: "الكود مش موجود. راجع الكود وحاول تاني." });
        const rejection = promoRejectionReason(promo, await db.countPromoRedemptions(promo.id));
        if (rejection) throw new TRPCError({ code: "BAD_REQUEST", message: rejection });
        const applied = applyPromoToPrice(planPriceEgp, promo);
        amountEgp = applied.finalEgp;
        promoDiscount = { promoCodeId: promo.id, discountEgp: applied.discountEgp };
      }
      if (input.amountEgp !== amountEgp) throw new TRPCError({ code: "BAD_REQUEST", message: requestedCode ? "المبلغ بعد الخصم مش مطابق. حدّث السعر وحاول تاني." : "The entered amount does not match the selected plan." });
      const imageBytes = Buffer.from(input.receiptBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, ""), "base64");
      if (imageBytes.length < 512 || imageBytes.length > 5 * 1024 * 1024) throw new TRPCError({ code: "BAD_REQUEST", message: "Receipt image must be between 512 bytes and 5 MB." });
      const receipt = await storagePut(`subscription-receipts/${identity.email.replace(/[^a-z0-9]/gi, "_")}/${Date.now()}.${receiptExtension(input.receiptContentType)}`, imageBytes, input.receiptContentType);
      const request = await db.createSubscriptionRequest({ userId: identity.userId, manualEmail: identity.email, userName: input.userName, plan: input.plan, amountEgp, paymentMethod: input.paymentMethod, senderPhone: input.senderPhone, receiptKey: receipt.key, receiptUrl: receipt.url });
      if (promoDiscount.promoCodeId) await db.recordPromoRedemption({ promoCodeId: promoDiscount.promoCodeId, email: identity.email, subscriptionRequestId: request.id, discountEgp: promoDiscount.discountEgp }).catch((error) => console.error("[Subscription] Promo redemption was not recorded", error));
      await db.recordFeatureUsage({ userId: identity.userId, manualEmail: identity.email, feature: "subscription_request" });
      try { await supabase.notifyTelegramAdministratorOfSubscription({ id: request.id, userName: request.userName, email: request.manualEmail, plan: request.plan, amountEgp: request.amountEgp, paymentMethod: request.paymentMethod, senderPhone: request.senderPhone, receiptUrl: await storageGetSignedUrl(receipt.key) }); } catch (error) { console.error("[Subscription] Telegram review notification deferred", error); }
      return request;
    }),
  }),
  admin: router({
    audit: router({
      list: omniAdminProcedure.input(z.object({ limit: z.number().int().min(1).max(100).optional() }).optional()).query(({ input }) => db.listAdminAuditLogs(input?.limit ?? 30)),
      record: omniAdminProcedure.input(z.object({ action: z.string().min(1).max(120), targetType: z.string().min(1).max(64), targetId: z.string().max(128).optional(), details: z.string().max(2000).optional() })).mutation(({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Administrator audit identity is unavailable." });
        return db.createAdminAuditLog({ actorUserId, ...input });
      }),
    }),
    campaigns: router({
      list: omniAdminProcedure.input(z.object({ limit: z.number().int().min(1).max(50).optional() }).optional()).query(({ input }) => db.listNotificationCampaigns(input?.limit ?? 20)),
      create: omniAdminProcedure.input(campaignInputSchema).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Administrator campaign identity is unavailable." });
        if (input.delivery === "schedule" && (!input.scheduledAt || input.scheduledAt.getTime() <= Date.now())) throw new TRPCError({ code: "BAD_REQUEST", message: "A future schedule time is required." });
        const campaign = await db.createNotificationCampaign({
          createdByUserId: actorUserId,
          title: input.title,
          body: input.body,
          destinationUrl: input.destinationUrl,
          category: input.category,
          section: input.section ?? sectionForCategory(input.category),
          targetScreen: input.targetScreen && isNotificationScreen(input.targetScreen) ? input.targetScreen : "",
          audience: input.audience,
          status: input.delivery === "schedule" ? "scheduled" : "draft",
          scheduledAt: input.delivery === "schedule" ? input.scheduledAt! : null,
        });
        if (input.delivery === "schedule") {
          const session = parseCookie(ctx.req.headers.cookie ?? "")[COOKIE_NAME] ?? "";
          const job = await createHeartbeatJob({ name: `omni-campaign-${campaign.id}`, cron: campaignCron(input.scheduledAt!), path: "/api/scheduled/notification-campaign", payload: { campaignId: campaign.id }, description: `OMNI LIFE campaign ${campaign.id}` }, session);
          await db.updateNotificationCampaign(campaign.id, { scheduleCronTaskUid: job.taskUid });
          await db.createAdminAuditLog({ actorUserId, action: "schedule_notification_campaign", targetType: "campaign", targetId: String(campaign.id), details: `${input.category}:${input.audience}` });
          return { ...campaign, scheduleCronTaskUid: job.taskUid };
        }
        const delivery = await dispatchNotificationCampaign(campaign.id);
        await db.createAdminAuditLog({ actorUserId, action: "send_notification_campaign", targetType: "campaign", targetId: String(campaign.id), details: `${input.category}:${input.audience}:${delivery.accepted}` });
        return { ...campaign, delivery };
      }),
    }),
    advertisements: router({
      list: omniAdminProcedure.input(z.object({ limit: z.number().int().min(1).max(50).optional() }).optional()).query(({ input }) => db.listInAppAdvertisements(input?.limit ?? 30)),
      create: omniAdminProcedure.input(inAppAdInputSchema).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        if (input.endsAt && input.startsAt && input.endsAt.getTime() <= input.startsAt.getTime()) throw new TRPCError({ code: "BAD_REQUEST", message: "Advertisement end time must be later than its start time." });
        const ad = await db.createInAppAdvertisement({ ...input, destinationUrl: input.destinationUrl ?? null, startsAt: input.startsAt ?? null, endsAt: input.endsAt ?? null, active: true, createdByUserId: actorUserId });
        await db.createAdminAuditLog({ actorUserId, action: "create_in_app_ad", targetType: "advertisement", targetId: String(ad.id), details: `${input.placement}:${input.destinationUrl ?? "no-link"}` });
        return ad;
      }),
      setActive: omniAdminProcedure.input(z.object({ id: z.number().int().positive(), active: z.boolean() })).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        await db.setInAppAdvertisementActive(input.id, input.active);
        await db.createAdminAuditLog({ actorUserId, action: input.active ? "activate_in_app_ad" : "deactivate_in_app_ad", targetType: "advertisement", targetId: String(input.id), details: input.active ? "active" : "inactive" });
        return { success: true } as const;
      }),
    }),
    dashboard: router({
      metrics: omniAdminProcedure.query(() => db.getAdministratorDashboardMetrics()),
      feedback: omniAdminProcedure.query(() => db.listFeedbackSubmissions()),
      bugReports: omniAdminProcedure.query(() => db.listBugReports()),
      setBugReportStatus: omniAdminProcedure.input(z.object({ id: z.number().int().positive(), status: z.enum(["new", "in_review", "fixed", "closed"]), adminNote: z.string().trim().max(500).optional() })).mutation(async ({ ctx, input }) => {
        await db.updateBugReportStatus(input.id, input.status, input.adminNote ?? null);
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (actorUserId) await db.createAdminAuditLog({ actorUserId, action: "review_bug_report", targetType: "bug_report", targetId: String(input.id), details: input.status });
        return { success: true } as const;
      }),
      backupOverview: omniAdminProcedure.query(() => db.getBackupOverview()),
      setFeedbackStatus: omniAdminProcedure.input(z.object({ id: z.number().int().positive(), status: z.enum(["new", "read", "resolved"]) })).mutation(async ({ ctx, input }) => {
        await db.updateFeedbackStatus(input.id, input.status);
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (actorUserId) await db.createAdminAuditLog({ actorUserId, action: "review_feedback", targetType: "feedback", targetId: String(input.id), details: input.status });
        return { success: true } as const;
      }),
      supportLinks: omniAdminProcedure.query(() => db.listSupportLinksForAdmin()),
      addSupportLink: omniAdminProcedure.input(supportLinkInputSchema).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        const link = await db.createSupportLink({ ...input, createdByUserId: actorUserId });
        await db.createAdminAuditLog({ actorUserId, action: "add_support_link", targetType: "support_link", targetId: String(link.id), details: input.type });
        return link;
      }),
      updateSupportLink: omniAdminProcedure.input(supportLinkUpdateSchema).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        const link = await db.updateSupportLink(input.id, { label: input.label, url: input.url, type: input.type });
        await db.createAdminAuditLog({ actorUserId, action: "update_support_link", targetType: "support_link", targetId: String(link.id), details: input.type });
        return link;
      }),
      deleteSupportLink: omniAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        const link = await db.deleteSupportLink(input.id);
        await db.createAdminAuditLog({ actorUserId, action: "delete_support_link", targetType: "support_link", targetId: String(link.id), details: link.type });
        return { success: true } as const;
      }),
      setAccountBlocked: omniAdminProcedure.input(z.object({ email: z.string().trim().email().max(320), blocked: z.boolean(), reason: z.string().trim().max(255).optional() })).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        const email = input.email.toLowerCase();
        if (email === OMNI_ADMIN_EMAIL.toLowerCase()) throw new TRPCError({ code: "FORBIDDEN", message: "The administrator account cannot be suspended." });
        const result = await db.setAccountRestriction({ email, blocked: input.blocked, reason: input.reason ?? null, updatedBy: ctx.user?.email ?? null });
        await db.createAdminAuditLog({ actorUserId, action: input.blocked ? "suspend_manual_account" : "restore_manual_account", targetType: "user", targetId: email, details: input.reason ?? null });
        return result;
      }),
      accessControl: omniAdminProcedure.input(z.object({ email: z.string().trim().email().max(320) })).query(({ input }) => db.getUserAccessControl(input.email)),
      accountRestrictions: omniAdminProcedure.query(() => db.listAccountRestrictions()),
      users: omniAdminProcedure.input(z.object({ limit: z.number().int().min(1).max(250).optional() }).optional()).query(({ input }) => supabase.listManualProfilesForAdministrator(input?.limit ?? 250)),
      deleteAccounts: omniAdminProcedure.input(z.object({ emails: z.array(z.string().trim().email().max(320)).min(1).max(50) })).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        const emails = [...new Set(input.emails.map((email) => email.toLowerCase()))];
        const results: Array<{ email: string; deleted: boolean; error?: string }> = [];
        for (const email of emails) {
          try {
            const deleted = await supabase.deleteSupabaseManualAccountByAdmin(email);
            try { await db.deleteManualAccountData(email); } catch (cleanupError) { console.warn("[Admin] Optional legacy data cleanup deferred", cleanupError); }
            await db.createAdminAuditLog({ actorUserId, action: "delete_manual_account", targetType: "user", targetId: email, details: "admin account deletion" });
            results.push(deleted);
          } catch (error) {
            results.push({ email, deleted: false, error: error instanceof Error ? error.message : "Unable to delete account." });
          }
        }
        return { requested: emails.length, deleted: results.filter((item) => item.deleted).length, results } as const;
      }),
      subscriptions: omniAdminProcedure.query(() => db.listSubscriptionRequests()),
      reviewSubscription: omniAdminProcedure.input(z.object({ id: z.number().int().positive(), decision: z.enum(["approved", "rejected"]), note: z.string().trim().max(500).optional() })).mutation(async ({ ctx, input }) => {
        const actorUserId = ctx.user?.id ?? ctx.manualUserId;
        if (!actorUserId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
        const request = await db.reviewSubscriptionRequest(input.id, input.decision, actorUserId, input.note);
        await db.createAdminAuditLog({ actorUserId, action: `${input.decision}_subscription`, targetType: "subscription", targetId: String(input.id), details: `${request.plan}:${request.manualEmail}` });
        try { await sendSubscriptionStatusPush({ email: request.manualEmail, plan: request.plan, decision: input.decision }); } catch (error) { console.error("[Subscription] User push notification deferred", error); }
        if (input.decision === "approved") {
          try { await supabase.notifyTelegramSubscriptionApproved(request.userName); } catch (error) { console.error("[Subscription] Telegram approval notification deferred", error); }
        }
        return request;
      }),
      promoCodes: router({
        list: omniAdminProcedure.query(() => db.listPromoCodes()),
        redemptions: omniAdminProcedure.input(z.object({ limit: z.number().int().min(1).max(100).optional() }).optional()).query(({ input }) => db.listPromoRedemptions(input?.limit ?? 50)),
        create: omniAdminProcedure.input(z.object({ code: z.string().trim().min(3).max(24), discountType: z.enum(["percent", "fixed"]), discountValue: z.number().int().min(1).max(100000), maxUses: z.number().int().min(1).max(100000).nullable().optional(), expiresAt: z.string().trim().max(40).nullable().optional() })).mutation(async ({ ctx, input }) => {
          const actorUserId = ctx.user?.id ?? ctx.manualUserId;
          if (!actorUserId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
          const checked = validatePromoCodeInput(input);
          if (!checked.ok) throw new TRPCError({ code: "BAD_REQUEST", message: checked.error });
          const created = await db.createPromoCode({ ...checked.value, expiresAt: checked.value.expiresAt ? new Date(checked.value.expiresAt) : null, createdByUserId: actorUserId });
          await db.createAdminAuditLog({ actorUserId, action: "create_promo_code", targetType: "promo_code", targetId: String(created.id), details: `${created.code}:${created.discountType}:${created.discountValue}` });
          return created;
        }),
        setActive: omniAdminProcedure.input(z.object({ id: z.number().int().positive(), active: z.boolean() })).mutation(async ({ ctx, input }) => {
          const actorUserId = ctx.user?.id ?? ctx.manualUserId;
          if (!actorUserId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
          const updated = await db.setPromoCodeActive(input.id, input.active);
          await db.createAdminAuditLog({ actorUserId, action: input.active ? "enable_promo_code" : "disable_promo_code", targetType: "promo_code", targetId: String(updated.id), details: updated.code });
          return updated;
        }),
      }),
      grants: router({
        list: omniAdminProcedure.query(() => db.listSubscriptionGrants()),
        candidates: omniAdminProcedure.query(async () => {
          const [profiles, known] = await Promise.all([
            supabase.listManualProfilesForAdministrator(400).catch(() => [] as Array<{ fullName: string; email: string }>),
            db.listKnownMembers(),
          ]);
          const names = new Map<string, string>();
          for (const member of known) names.set(member.email.toLowerCase(), member.name);
          for (const profile of profiles) names.set(profile.email.toLowerCase(), profile.fullName);
          names.delete(OMNI_ADMIN_EMAIL.toLowerCase());
          return [...names.entries()].map(([email, name]) => ({ email, name })).sort((a, b) => a.name.localeCompare(b.name, "ar"));
        }),
        createMany: omniAdminProcedure.input(z.object({ emails: z.array(z.string().trim().email().max(320)).min(1).max(50), tier: z.enum(["pro", "elite"]), durationDays: z.number().int().min(1).max(3650).nullable().optional(), reason: z.string().trim().max(300).optional() })).mutation(async ({ ctx, input }) => {
          const actorUserId = ctx.user?.id ?? ctx.manualUserId;
          if (!actorUserId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
          const checked = validateGrantInput({ tier: input.tier, durationDays: input.durationDays ?? null, reason: input.reason ?? null });
          if (!checked.ok) throw new TRPCError({ code: "BAD_REQUEST", message: checked.error });
          const created: Array<{ email: string; id: number }> = [];
          const skipped: Array<{ email: string; reason: string }> = [];
          for (const raw of input.emails) {
            const email = raw.trim().toLowerCase();
            try {
              const grant = await db.createSubscriptionGrant({ email, tier: checked.value.tier, durationDays: checked.value.durationDays, expiresAt: checked.value.expiresAt ? new Date(checked.value.expiresAt) : null, reason: checked.value.reason, grantedByUserId: actorUserId });
              created.push({ email, id: grant.id });
              await db.createAdminAuditLog({ actorUserId, action: "grant_subscription", targetType: "subscription_grant", targetId: String(grant.id), details: `${email}:${grant.tier}:${grant.durationDays ?? "open"}` });
              try { await sendSubscriptionGrantPush({ email, tier: grant.tier, durationDays: grant.durationDays ?? null }); } catch (error) { console.error("[Grant] Push notification deferred", error); }
            } catch (error) {
              skipped.push({ email, reason: error instanceof Error && error.message ? error.message : "تعذر منح الاشتراك." });
            }
          }
          return { created, skipped } as const;
        }),
        create: omniAdminProcedure.input(z.object({ email: z.string().trim().email().max(320), tier: z.enum(["pro", "elite"]), durationDays: z.number().int().min(1).max(3650).nullable().optional(), reason: z.string().trim().max(300).optional() })).mutation(async ({ ctx, input }) => {
          const actorUserId = ctx.user?.id ?? ctx.manualUserId;
          if (!actorUserId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
          const checked = validateGrantInput({ tier: input.tier, durationDays: input.durationDays ?? null, reason: input.reason ?? null });
          if (!checked.ok) throw new TRPCError({ code: "BAD_REQUEST", message: checked.error });
          const created = await db.createSubscriptionGrant({ email: input.email, tier: checked.value.tier, durationDays: checked.value.durationDays, expiresAt: checked.value.expiresAt ? new Date(checked.value.expiresAt) : null, reason: checked.value.reason, grantedByUserId: actorUserId });
          await db.createAdminAuditLog({ actorUserId, action: "grant_subscription", targetType: "subscription_grant", targetId: String(created.id), details: `${created.email}:${created.tier}:${created.durationDays ?? "open"}` });
          return created;
        }),
        revoke: omniAdminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
          const actorUserId = ctx.user?.id ?? ctx.manualUserId;
          if (!actorUserId) throw new TRPCError({ code: "UNAUTHORIZED", message: "Administrator identity is unavailable." });
          const revoked = await db.revokeSubscriptionGrant(input.id, actorUserId);
          await db.createAdminAuditLog({ actorUserId, action: "revoke_subscription_grant", targetType: "subscription_grant", targetId: String(input.id), details: revoked.email });
          return revoked;
        }),
      }),
    }),
  }),

  // TODO: add feature routers here, e.g.
  // todo: router({
  //   list: protectedProcedure.query(({ ctx }) =>
  //     db.getUserTodos(ctx.user.id)
  //   ),
  // }),
});

export type AppRouter = typeof appRouter;

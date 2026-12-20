import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { geminiText, hasGeminiKey } from "@/lib/gemini";
import { D } from "@/lib/design-tokens";

/**
 * Spend guardian: when a purchase is large, or the day/month crosses the user's limit, OMNI LIFE
 * sends a short Egyptian-Arabic nudge. The wording is generated when a Gemini key is configured
 * and otherwise rotates through local lines, so the feature never depends on the network.
 */
export type SpendGuardianSettings = {
  enabled: boolean;
  bigExpenseEgp: number;
  monthlyLimitEgp: number;
};

export const DEFAULT_SPEND_GUARDIAN: SpendGuardianSettings = {
  enabled: true,
  bigExpenseEgp: 500,
  monthlyLimitEgp: 6000,
};

const SETTINGS_KEY = "omni.spend-guardian.settings";
const HISTORY_KEY = "omni.spend-guardian.history";

export async function loadSpendGuardian(): Promise<SpendGuardianSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SPEND_GUARDIAN;
    const parsed = JSON.parse(raw) as Partial<SpendGuardianSettings>;
    return {
      enabled: parsed.enabled !== false,
      bigExpenseEgp: Number(parsed.bigExpenseEgp) > 0 ? Number(parsed.bigExpenseEgp) : DEFAULT_SPEND_GUARDIAN.bigExpenseEgp,
      monthlyLimitEgp: Number(parsed.monthlyLimitEgp) > 0 ? Number(parsed.monthlyLimitEgp) : DEFAULT_SPEND_GUARDIAN.monthlyLimitEgp,
    };
  } catch {
    return DEFAULT_SPEND_GUARDIAN;
  }
}

export async function saveSpendGuardian(settings: SpendGuardianSettings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)).catch(() => undefined);
}

export type SpendAlertInput = {
  amount: number;
  todayTotal: number;
  monthTotal: number;
  category?: string;
  settings: SpendGuardianSettings;
};

export type SpendAlertLevel = "none" | "big" | "over";

export function evaluateSpend(input: SpendAlertInput): { level: SpendAlertLevel; overBy: number } {
  const { amount, monthTotal, settings } = input;
  if (!settings.enabled || amount <= 0) return { level: "none", overBy: 0 };
  if (settings.monthlyLimitEgp > 0 && monthTotal > settings.monthlyLimitEgp) {
    return { level: "over", overBy: Math.round(monthTotal - settings.monthlyLimitEgp) };
  }
  if (settings.bigExpenseEgp > 0 && amount >= settings.bigExpenseEgp) {
    return { level: "big", overBy: 0 };
  }
  return { level: "none", overBy: 0 };
}

const LOCAL_LINES_AR = [
  "صرفت {amount} جنيه في {category}؟ يا عم أنت بتكسر الدنيا بجد. باقي الشهر محتاج هدوء.",
  "{amount} جنيه مرة واحدة! إحنا كنا متفقين إن الرقم الكبير يتفكر فيه قبل ما يتدفع.",
  "خلاص كده؟ {amount} جنيه في {category}… الميزانية مش ناقصة بطولات اليوم.",
  "الـ{amount} جنيه دول كانوا ممكن يبقوا بداية حاجة أحسن. اهدى شوية الأيام الجاية.",
  "{category} خد {amount} جنيه منك النهاردة. مش عايز أقولك إن إجمالي الشهر وصل {monthTotal}.",
  "أنت مش ملاحظ إن {amount} جنيه بقت رقم عادي عندك؟ خليها استثناء مش قاعدة.",
  "تمام، {amount} جنيه. بس خلي بالك إن الحد اللي انت حاطه {limit} جنيه، وإحنا تعديناه.",
  "المصروف ده كبير يا صاحبي. {amount} جنيه يستاهلوا وقفة صغيرة قبل اللي بعده.",
  "لسه فاضل كتير في الشهر وانت صرفت {amount} مرة واحدة. امسك نفسك شوية.",
  "أنا مش بمنعك، بس {amount} جنيه في {category} محتاجة سبب مقنع.",
  "النهاردة صرفت {todayTotal} جنيه إجمالي. الرقم بدأ يكبر يا بطل.",
  "خد نفس. {amount} جنيه مش هزار، والباقي من الشهر أهم.",
];

const LOCAL_LINES_EN = [
  "{amount} EGP on {category}? That is a bold move. The rest of the month needs calm.",
  "{amount} EGP in one go. Big numbers deserve a pause before they leave.",
  "That is {amount} EGP. The budget is not asking for a hero today.",
  "{category} just took {amount} EGP. Month total is now {monthTotal} EGP.",
  "Careful: {amount} EGP is a large single expense. Keep the next one small.",
  "You set a {limit} EGP monthly limit and we are past it. Slow down a little.",
];

function fill(template: string, values: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");
}

export function pickLocalSpendLine(input: { level: SpendAlertLevel; amount: number; todayTotal: number; monthTotal: number; limit: number; category: string; isArabic: boolean; seed: number }) {
  const pool = input.isArabic ? LOCAL_LINES_AR : LOCAL_LINES_EN;
  const template = pool[Math.abs(input.seed) % pool.length];
  return fill(template, {
    amount: String(Math.round(input.amount)),
    todayTotal: String(Math.round(input.todayTotal)),
    monthTotal: String(Math.round(input.monthTotal)),
    limit: String(Math.round(input.limit)),
    category: input.category || (input.isArabic ? "مصروف" : "spending"),
  });
}

function buildPrompt(input: { level: SpendAlertLevel; amount: number; todayTotal: number; monthTotal: number; limit: number; category: string; variant: number }) {
  return [
    "انت مساعد مالي مصري بيحب صاحبه وبيكلمه بالعامية المصرية.",
    "اكتب جملة واحدة قصيرة (أقل من 25 كلمة) بتلومه فيها بلطف ودم خفيف على مصروف كبير.",
    "ممنوع أي تهديد أو إهانة أو كلام عن الصحة. ممنوع رموز تعبيرية. اكتب عربي عامي مصري بس، من غير مقدمات.",
    `المصروف: ${Math.round(input.amount)} جنيه. فئة: ${input.category}.`,
    `إجمالي اليوم: ${Math.round(input.todayTotal)} جنيه. إجمالي الشهر: ${Math.round(input.monthTotal)} جنيه. الحد الشهري: ${Math.round(input.limit)} جنيه.`,
    input.level === "over" ? "الملاحظة: هو عدّى الحد الشهري." : "الملاحظة: ده مصروف كبير لوحده.",
    `نمرة الأسلوب المطلوبة النهاردة: ${input.variant}. خليك مختلف عن أي مرة قبل كده.`,
  ].join("\n");
}

export type SpendAlert = { title: string; body: string; source: "gemini" | "local"; level: SpendAlertLevel };

export async function buildSpendAlert(input: {
  amount: number;
  todayTotal: number;
  monthTotal: number;
  category: string;
  isArabic: boolean;
  level: SpendAlertLevel;
  overBy: number;
  settings: SpendGuardianSettings;
}): Promise<SpendAlert> {
  const seed = Math.floor(Date.now() / 1000) % 9973;
  let variant = 1;
  try {
    const raw = await AsyncStorage.getItem(HISTORY_KEY);
    const history = raw ? (JSON.parse(raw) as number[]) : [];
    variant = (history.length % 97) + 1;
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify([...history.slice(-40), variant]));
  } catch {
    variant = seed % 97;
  }

  const local = pickLocalSpendLine({
    level: input.level,
    amount: input.amount,
    todayTotal: input.todayTotal,
    monthTotal: input.monthTotal,
    limit: input.settings.monthlyLimitEgp,
    category: input.category,
    isArabic: input.isArabic,
    seed,
  });

  if (input.isArabic && (await hasGeminiKey())) {
    const generated = await geminiText(
      buildPrompt({
        level: input.level,
        amount: input.amount,
        todayTotal: input.todayTotal,
        monthTotal: input.monthTotal,
        limit: input.settings.monthlyLimitEgp,
        category: input.category,
        variant,
      }),
      120,
      1.15,
    );
    if (generated) {
      return {
        title: input.level === "over" ? "عدّيت الحد الشهري" : "مصروف كبير النهاردة",
        body: generated.replace(/^["'«»\s]+|["'«»\s]+$/g, ""),
        source: "gemini",
        level: input.level,
      };
    }
  }

  return {
    title: input.level === "over" ? (input.isArabic ? "عدّيت الحد الشهري" : "Monthly limit passed") : input.isArabic ? "مصروف كبير النهاردة" : "Large expense today",
    body: local,
    source: "local",
    level: input.level,
  };
}

/** Fires the phone notification. Silent failure is fine: the caller also shows an in-app card. */
export async function deliverSpendAlert(alert: SpendAlert): Promise<boolean> {
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("omni-life-spend-guardian", {
        name: "OMNI LIFE · تنبيه الصرف",
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 120, 90, 120],
        lightColor: D.gold,
        showBadge: true,
      });
    }
    await Notifications.scheduleNotificationAsync({
      content: {
        title: alert.title,
        body: alert.body,
        ...(Platform.OS === "android" ? { channelId: "omni-life-spend-guardian" } : {}),
      },
      trigger: null,
    });
    return true;
  } catch {
    return false;
  }
}

/** One call used by the finance flow: evaluate, build, notify, and hand the copy back for the UI. */
export async function runSpendGuardian(input: {
  amount: number;
  todayTotal: number;
  monthTotal: number;
  category: string;
  isArabic: boolean;
}): Promise<SpendAlert | null> {
  const settings = await loadSpendGuardian();
  const { level, overBy } = evaluateSpend({
    amount: input.amount,
    todayTotal: input.todayTotal,
    monthTotal: input.monthTotal,
    settings,
  });
  if (level === "none") return null;
  const alert = await buildSpendAlert({ ...input, level, overBy, settings });
  await deliverSpendAlert(alert);
  return alert;
}

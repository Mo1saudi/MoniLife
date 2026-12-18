import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * تلميحات الاستخدام: بتتعرض أول مرة يفتح التطبيق، وبعدها المستخدم يقدر يرجعها من الإعدادات.
 * العلامة محفوظة على الجهاز بس.
 */
const KEY = "omni.hints.seen.v1";

export async function loadHintsSeen(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(KEY)) === "1";
  } catch {
    return false;
  }
}

export async function markHintsSeen(): Promise<void> {
  await AsyncStorage.setItem(KEY, "1").catch(() => undefined);
}

/** خطوة واحدة في التوريال: قسم واحد، وجملة عملية واحدة. */
export type HintStep = { id: string; icon: string; titleAr: string; titleEn: string; bodyAr: string; bodyEn: string };

export const HINT_STEPS: HintStep[] = [
  { id: "today", icon: "today", titleAr: "اليوم", titleEn: "Today", bodyAr: "أول حاجة تشوفها: الصلاة الجاية، مهامك، عاداتك، الدوا، وتمرين النهاردة في مكان واحد. اضغط أي كارت يفتح القسم بتاعه.", bodyEn: "The first screen: next prayer, tasks, habits, medication and today's workout in one place. Tap any card to open its section." },
  { id: "worship", icon: "mosque", titleAr: "العبادة", titleEn: "Worship", bodyAr: "المواقيت والقبلة والمصحف والأذان. في المصحف تقدر تسمع آية آية، والتلاوة بتمشي بالترتيب من غير ما تنط آية.", bodyEn: "Prayer times, qibla, the mushaf and adhan. In the mushaf you can listen verse by verse, and recitation moves in order without skipping." },
  { id: "money", icon: "account-balance-wallet", titleAr: "الفلوس", titleEn: "Money", bodyAr: "سجّل مصروفك بإيدك، أو خلّي التطبيق يقرا رسايل البنك لوحده. حد الإنفاق اليومي بيظهر في الشاشة.", bodyEn: "Log an expense by hand, or let the app read bank messages for you. Your daily spending limit shows on the screen." },
  { id: "health", icon: "favorite", titleAr: "الصحة", titleEn: "Health", bodyAr: "أربع بطاقات: الخطوات، النبض، المية، النوم. اربط Health Connect أو اكتب الرقم بإيدك. «مفيش بيانات» معناها مفيش مصدر سجّل الرقم — مش صفر.", bodyEn: "Four cards: steps, heart rate, water, sleep. Connect Health Connect or type the number yourself. “No data” means nothing recorded it — not zero." },
  { id: "projects", icon: "workspaces", titleAr: "المشاريع", titleEn: "Projects", bodyAr: "كل مشروع فيه خطوات، والنسبة بتتحرك لما تعلّم على خطوة. والمهمة تقدر تنسبها لمشروع، فتظهر جواه.", bodyEn: "Every project has steps, and the percentage moves as you check them off. A task can belong to a project and shows up inside it." },
  { id: "me", icon: "person", titleAr: "أنا", titleEn: "Me", bodyAr: "المهام والعادات والمناسبات والتقارير والإعدادات. ومن هنا ترجّع التلميحات دي تاني في أي وقت.", bodyEn: "Tasks, habits, occasions, reports and settings. From here you can replay these tips anytime." },
];

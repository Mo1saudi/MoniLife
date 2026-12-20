/**
 * نص المراجعة الأسبوعية بالصوت: بيتجمّع من أرقام الأسبوع، بنفس نبرة «ملخص اليوم».
 * منطق نقي — بيتختبر لوحده من غير صوت ولا واجهة.
 */

export type WeeklyVoiceInput = {
  expensesEgp: number;
  topCategory: string | null;
  tasksDone: number;
  tasksTotal: number;
  habitsDone: number;
  habitsPlanned: number;
  steps?: number | null;
  sleepHours?: number | null;
};

const number = (value: number) => Math.round(value).toLocaleString("en-US");

/** جملة واحدة قصيرة عن الأسبوع + تركيز الأسبوع الجاي. */
export function buildWeeklyReviewScript(input: WeeklyVoiceInput): { lines: string[]; focus: string; text: string; speech: string } {
  const lines: string[] = [];

  if (input.expensesEgp > 0) {
    lines.push(`صرفت ${number(input.expensesEgp)} جنيه الأسبوع ده${input.topCategory ? `، وأعلى بند كان ${input.topCategory}` : ""}.`);
  } else {
    lines.push("مفيش مصروفات مسجلة الأسبوع ده.");
  }

  if (input.tasksTotal > 0) {
    lines.push(`خلصت ${input.tasksDone} مهمة من ${input.tasksTotal}.`);
  } else {
    lines.push("مفيش مهام مسجلة الأسبوع ده.");
  }

  if (input.habitsPlanned > 0) {
    lines.push(`التزمت بالعادات ${input.habitsDone} يوم من ${input.habitsPlanned}.`);
  }

  if (typeof input.steps === "number" && input.steps > 0) {
    lines.push(`خطواتك ${number(input.steps)} خطوة.`);
  }
  if (typeof input.sleepHours === "number" && input.sleepHours > 0) {
    const hours = Math.floor(input.sleepHours);
    const minutes = Math.round((input.sleepHours - hours) * 60);
    lines.push(minutes > 0 ? `ونومك متوسط ${hours} ساعات و${minutes} دقيقة.` : `ونومك متوسط ${hours} ساعات.`);
  }

  const taskRate = input.tasksTotal > 0 ? input.tasksDone / input.tasksTotal : 1;
  const habitRate = input.habitsPlanned > 0 ? input.habitsDone / input.habitsPlanned : 1;

  let focus: string;
  if (taskRate < 0.6) {
    focus = "ركّز الأسبوع الجاي على تقليل عدد المهام المفتوحة، وخلّص مهمتين قبل أي حاجة جديدة.";
  } else if (habitRate < 0.6) {
    focus = "ركّز الأسبوع الجاي على ثبات العادات — نفس الميعاد كل يوم.";
  } else if (input.expensesEgp > 0 && input.topCategory) {
    focus = `ركّز الأسبوع الجاي على تقليل مصروف ${input.topCategory} شوية.`;
  } else {
    focus = "ركّز الأسبوع الجاي على الحفاظ على الإيقاع اللي إنت فيه.";
  }

  const text = `${lines.join(" ")} ${focus}`;
  // نفس الكلام بس ملفوظ: أرقام بكلمات، وصيغ جمع صح، وجمل أقصر بمحرك الصوت.
  const spokenLines: string[] = [];
  if (input.expensesEgp > 0) {
    spokenLines.push(`صرفت ${arabicNumberWords(input.expensesEgp)} جنيه الأسبوع ده${input.topCategory ? `، وأكتر حاجة صرفت فيها كانت ${input.topCategory}` : ""}.`);
  } else {
    spokenLines.push("مفيش مصروفات مسجلة الأسبوع ده.");
  }
  if (input.tasksTotal > 0) {
    spokenLines.push(`خلصت ${counted(input.tasksDone, "مهمة واحدة", "مهمتين", "مهام", "مهمة")} من ${arabicNumberWords(input.tasksTotal)}.`);
  } else {
    spokenLines.push("مفيش مهام مسجلة الأسبوع ده.");
  }
  if (input.habitsPlanned > 0) {
    spokenLines.push(`والتزمت بالعادات ${counted(input.habitsDone, "يوم واحد", "يومين", "أيام", "يوم")} من ${arabicNumberWords(input.habitsPlanned)}.`);
  }
  if (typeof input.steps === "number" && input.steps > 0) {
    spokenLines.push(`خطواتك وصلت ${arabicNumberWords(input.steps)} خطوة.`);
  }
  if (typeof input.sleepHours === "number" && input.sleepHours > 0) {
    const hours = Math.floor(input.sleepHours);
    const minutes = Math.round((input.sleepHours - hours) * 60);
    spokenLines.push(minutes > 0 ? `ونومك كان حوالي ${arabicNumberWords(hours)} ساعات و${arabicNumberWords(minutes)} دقيقة.` : `ونومك كان حوالي ${arabicNumberWords(hours)} ساعات.`);
  }
  const speech = `${spokenLines.join(" ")} ${focus}`;
  return { lines, focus, text, speech };
}


/**
 * الأرقام بالمصري الملفوظ. محرك الصوت بيقرا «4,200» غلط أو بيرقّمها، فبنبعتله كلام جاهز:
 * «أربعتلاف وميتين». لحد ٩٩٩٬٩٩٩ وده كفاية لأرقام الأسبوع.
 */
const ONES = ["", "واحد", "اتنين", "تلاتة", "أربعة", "خمسة", "ستة", "سبعة", "تمانية", "تسعة"];
const TEENS = ["عشرة", "حداشر", "اتناشر", "تلتاشر", "أربعتاشر", "خمستاشر", "ستاشر", "سبعتاشر", "تمنتاشر", "تسعتاشر"];
const TENS = ["", "", "عشرين", "تلاتين", "أربعين", "خمسين", "ستين", "سبعين", "تمانين", "تسعين"];
const HUNDREDS = ["", "مية", "ميتين", "تلتماية", "ربعمية", "خمسمية", "ستماية", "سبعمية", "تمنممية", "تسعمية"];

function underHundred(value: number): string {
  if (value === 0) return "";
  if (value < 10) return ONES[value];
  if (value < 20) return TEENS[value - 10];
  const tens = Math.floor(value / 10);
  const ones = value % 10;
  return ones === 0 ? TENS[tens] : `${ONES[ones]} و${TENS[tens]}`;
}

function underThousand(value: number): string {
  if (value === 0) return "";
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  const head = HUNDREDS[hundreds];
  const tail = underHundred(rest);
  if (!head) return tail;
  if (!tail) return head;
  return `${head} و${tail}`;
}

/** 1250 ← «ألف وميتين وخمسين» */
export function arabicNumberWords(value: number): string {
  const rounded = Math.round(Math.abs(value));
  if (rounded === 0) return "صفر";
  const thousands = Math.floor(rounded / 1000);
  const rest = rounded % 1000;
  const parts: string[] = [];
  if (thousands === 1) parts.push("ألف");
  else if (thousands === 2) parts.push("ألفين");
  else if (thousands > 2) parts.push(`${underThousand(thousands)} آلاف`);
  const tail = underThousand(rest);
  if (tail) parts.push(tail);
  return parts.join(" و");
}

/** «٣ مهام» مش «3 مهمة»: كل عدد وليه صيغته. */
function counted(value: number, one: string, two: string, few: string, many: string): string {
  const n = Math.round(value);
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${arabicNumberWords(n)} ${few}`;
  return `${arabicNumberWords(n)} ${many}`;
}

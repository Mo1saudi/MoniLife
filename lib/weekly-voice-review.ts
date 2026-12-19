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
export function buildWeeklyReviewScript(input: WeeklyVoiceInput): { lines: string[]; focus: string; text: string } {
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
  return { lines, focus, text };
}

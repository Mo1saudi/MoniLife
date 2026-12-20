/**
 * عادات جاهزة: قايمة مختارة عربي، مقسّمة (صحة / عبادة / إنتاجية)، تتحط بضغطة واحدة
 * من غير ما المستخدم يكتب حاجة. منطق نقي — بيتختبر لوحده.
 */

export type HabitTemplateGroup = "health" | "worship" | "productivity";

export type HabitTemplate = {
  id: string;
  group: HabitTemplateGroup;
  /** الاسم زي ما هيظهر في كارت العادة. */
  title: string;
  /** سطر صغير يوضّح العادة في جملة. */
  detail: string;
  /** الساعة المقترحة للتذكير (٢٤ ساعة) — المستخدم يقدر يغيّرها بعدين. */
  reminderHour: number;
};

export const HABIT_TEMPLATE_GROUPS: { id: HabitTemplateGroup; ar: string; en: string }[] = [
  { id: "health", ar: "صحة", en: "Health" },
  { id: "worship", ar: "عبادة", en: "Worship" },
  { id: "productivity", ar: "إنتاجية", en: "Productivity" },
];

export const HABIT_TEMPLATES: HabitTemplate[] = [
  // صحة
  { id: "water", group: "health", title: "شرب مية كفاية", detail: "٨ كبايات على مدار اليوم، كباية كل ساعتين.", reminderHour: 11 },
  { id: "walk", group: "health", title: "مشي ٢٠ دقيقة", detail: "مشية سريعة، مش لازم جيم.", reminderHour: 18 },
  { id: "sleep-early", group: "health", title: "أنام بدري", detail: "سرير قبل ١٢ بالليل، والموبايل بره الأوضة.", reminderHour: 22 },
  { id: "breakfast", group: "health", title: "فطار فيه بروتين", detail: "بيض أو فول أو جبنة قبل ما أخرج.", reminderHour: 8 },
  { id: "stretch", group: "health", title: "تمدد ١٠ دقايق", detail: "تمدد بسيط بعد ما تصحى أو بعد الشغل.", reminderHour: 9 },

  // عبادة
  { id: "prayer-time", group: "worship", title: "الصلاة في وقتها", detail: "أصلي الفروض الخمسة في أول الوقت.", reminderHour: 12 },
  { id: "quran", group: "worship", title: "ورد قرءان", detail: "صفحة واحدة كل يوم، والمداومة أهم من الكم.", reminderHour: 7 },
  { id: "morning-adhkar", group: "worship", title: "أذكار الصباح", detail: "بعد الفجر أو مع أول كوباية شاي.", reminderHour: 7 },
  { id: "evening-adhkar", group: "worship", title: "أذكار المساء", detail: "بعد العصر، دقيقتين بس.", reminderHour: 17 },
  { id: "istighfar", group: "worship", title: "استغفار ١٠٠ مرة", detail: "بيتقسّموا على اليوم، مش مرة واحدة.", reminderHour: 20 },

  // إنتاجية
  { id: "plan-day", group: "productivity", title: "أخطط يومي", detail: "٣ مهام بس قبل ما أبدأ أي حاجة.", reminderHour: 8 },
  { id: "read-20", group: "productivity", title: "قراءة ٢٠ دقيقة", detail: "كتاب، مش سكرول.", reminderHour: 21 },
  { id: "no-social-first-hour", group: "productivity", title: "بدون سوشيال أول ساعة", detail: "أول ساعة بعد ما أصحى من غير موبايل.", reminderHour: 8 },
  { id: "review-day", group: "productivity", title: "أراجع يومي", detail: "٥ دقايق: إيه اللي خلص وإيه اللي اترحّل.", reminderHour: 22 },
  { id: "desk-reset", group: "productivity", title: "أرتب المكتب", detail: "٥ دقايق ترتيب قبل ما أقفل اليوم.", reminderHour: 19 },
];

/** عادات المجموعة المطلوبة، بنفس ترتيب القايمة الأصلية. */
export function templatesForGroup(group: HabitTemplateGroup): HabitTemplate[] {
  return HABIT_TEMPLATES.filter((template) => template.group === group);
}

/** أول موعد تذكير للعادة الجديدة: النهاردة الساعة المقترحة، ولو عدّت يبقى بكرة. */
export function firstReminderTime(template: HabitTemplate, now: Date): Date {
  const at = new Date(now);
  at.setHours(template.reminderHour, 0, 0, 0);
  if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
  return at;
}

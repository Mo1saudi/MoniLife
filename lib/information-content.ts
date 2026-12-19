import AsyncStorage from "@react-native-async-storage/async-storage";

export type InformationPageKey = "privacy" | "about" | "howTo" | "changelog" | "faq";

/** «إيه الجديد» مش نص هنا: بيتولد من content/changelog.json عن طريق lib/changelog.ts. */
export type TextPageKey = Exclude<InformationPageKey, "faq" | "changelog">;

export type FAQItem = {
  id: string;
  questionAr: string;
  answerAr: string;
  questionEn: string;
  answerEn: string;
};

export type InformationContent = Record<TextPageKey, string> & { faq: FAQItem[] };

export const INFORMATION_PAGE_LABELS: Record<InformationPageKey, { ar: string; en: string }> = {
  privacy: { ar: "سياسة الخصوصية", en: "Privacy Policy" },
  about: { ar: "من نحن", en: "About Us" },
  howTo: { ar: "كيفية استخدام التطبيق", en: "How to Use the App" },
  changelog: { ar: "إيه الجديد", en: "What's new" },
  faq: { ar: "الأسئلة الشائعة", en: "FAQ" },
};

/**
 * الأسئلة مكتوبة من الشاشات اللي في التطبيق فعلًا، مش من الخطة. أي سؤال بيتكلم عن حاجة
 * لسه ما اتبنتش بيتشال من هنا لحد ما تتبني.
 */
export const DEFAULT_FAQ: FAQItem[] = [
  {
    id: "where-is-my-data",
    questionAr: "فين بياناتي محفوظة، وفيه نسخة احتياطية؟",
    answerAr: "بياناتك على تليفونك، وبتتزامن مع حسابك على سيرفر OMNI LIFE. النسخة الاحتياطية بتتاخد تلقائي كل أسبوع على نفس الحساب، ومجانية وبدون أي كارت أو اشتراك. تقدر تاخد نسخة في أي وقت من الإعدادات ← بياناتي ← «خد نسخة احتياطية الآن»، وتقدر تصدّر كل بياناتك في ملف من نفس المكان.",
    questionEn: "Where is my data kept, and is there a backup?",
    answerEn: "Your data lives on your phone and syncs with your OMNI LIFE account. A backup is taken automatically every week on that same account, free and with no card or subscription. You can back up at any time from Settings, My data, Back up now, and export everything to a file from the same place.",
  },
  {
    id: "getting-started",
    questionAr: "كيف أبدأ استخدام OMNI LIFE؟",
    answerAr: "ابدأ من الرئيسية، اختر مزاجك وطاقتك، ثم أضف أول مهمة أو عادة من زر الإضافة السريعة.",
    questionEn: "How do I get started with OMNI LIFE?",
    answerEn: "Start on Home, choose your mood and energy, then add your first task or habit from Quick Add.",
  },
  {
    id: "tasks",
    questionAr: "كيف أضيف مهمة وأذكر نفسي بها؟",
    answerAr: "افتح المهام، اكتب العنوان والتفاصيل، ثم اختر التاريخ والوقت ونوع التذكير المناسب لك.",
    questionEn: "How do I add and schedule a task?",
    answerEn: "Open Tasks, enter a title and details, then choose the date, time, and reminder options that suit you.",
  },
  {
    id: "habits",
    questionAr: "كيف أكرر عادة؟",
    answerAr: "عند إنشاء العادة اختر التكرار اليومي أو الأسبوعي أو الشهري أو السنوي، وحدد وقت التذكير.",
    questionEn: "How do I repeat a habit?",
    answerEn: "When creating a habit, choose daily, weekly, monthly, or yearly recurrence and set its reminder time.",
  },
  {
    id: "projects",
    questionAr: "إيه فايدة تاب المشاريع؟",
    answerAr: "المشروع بيلم شغل واحد في مكان واحد: خطواته ونسبة إنجازه، وتقدر تضيف مهمة جوه المشروع فتبقى تابعة له.",
    questionEn: "What are Projects for?",
    answerEn: "A project keeps one piece of work together: its steps, its progress, and the tasks you add inside it.",
  },
  {
    id: "medications",
    questionAr: "كيف أضبط الدوا؟",
    answerAr: "من كارت الأدوية اختر عدد المرات في اليوم، وحدد وقت لكل جرعة، واختر مدة الكورس: مستمر أو 7 أو 14 أو 30 يوم.",
    questionEn: "How do I set up a medication?",
    answerEn: "In the medications card, pick how many times a day, set a time for each dose, and choose the course length: ongoing, 7, 14 or 30 days.",
  },
  {
    id: "finance",
    questionAr: "كيف أسجل مصروفًا؟",
    answerAr: "من قسم المال اكتب المبلغ بالجنيه المصري أولًا، ثم أضف الاسم والتصنيف اختياريًا واحفظ المعاملة.",
    questionEn: "How do I record an expense?",
    answerEn: "In Finance, enter the amount in Egyptian pounds first, optionally add a name and category, then save the transaction.",
  },
  {
    id: "bank",
    questionAr: "كيف يقرأ التطبيق رسائل وإشعارات البنك؟",
    answerAr: "لما تسمح له بالوصول للرسائل وللإشعارات، بيقرأ رسالة البنك أو إشعار تطبيق البنك ويحوّله لعملية بالمبلغ والاتجاه. لو مش عايز، اقفل الإذن وسجّل العملية بإيدك.",
    questionEn: "How does the app read bank messages and notifications?",
    answerEn: "Once you allow access to messages and notifications, it reads a bank message or a bank app notification and turns it into a transaction with its amount and direction. If you would rather not, turn the permission off and add the transaction yourself.",
  },
  {
    id: "health-connect",
    questionAr: "إيه اللي بييجي من Health Connect؟",
    answerAr: "الخطوات والنبض والمية والنوم، وكمان أكسجين الدم والسعرات والمسافة والتمرين والوزن لما ساعتك تبعتهم. كل نوع ليه إذن لوحده، ولو إذن نوع مقفول باقي الأرقام بتشتغل عادي.",
    questionEn: "What comes in from Health Connect?",
    answerEn: "Steps, heart rate, water and sleep, plus blood oxygen, calories, distance, workouts and weight when your watch sends them. Each type has its own permission, and closing one leaves the others working.",
  },
  {
    id: "watch",
    questionAr: "كيف أوصّل ساعتي؟",
    answerAr: "من تطبيق الساعة نفسه (زي oraimo Health) شغّل Health Connect واسمح بالكتابة، وبعدها من تاب الصحة في OMNI LIFE اضغط «وصّل» ووافق على الأنواع اللي عايزها. لو تطبيق ساعتك مش بيدعم Health Connect، اكتب الرقم بإيدك.",
    questionEn: "How do I connect my watch?",
    answerEn: "In your watch's own app (oraimo Health, for example) turn on Health Connect and allow writing, then tap Connect in the Health tab of OMNI LIFE and allow the types you want. If your watch app does not support Health Connect, enter the number yourself.",
  },
  {
    id: "no-data",
    questionAr: "ليه الشاشة بتقول «مفيش بيانات»؟",
    answerAr: "معناها إن محدش سجّل الرقم ده على تليفونك لحد الآن، وده مختلف عن إن الرقم يكون صفر. لو الساعة بتبعت الرقم، اتأكد إن Health Connect مفعّل جوه تطبيق الساعة وإن الإذن مفتوح.",
    questionEn: "Why does the screen say no data?",
    answerEn: "It means nothing has recorded that number on your phone yet, which is different from the number being zero. If your watch sends it, check that Health Connect is on inside the watch's app and that the permission is open.",
  },
  {
    id: "health-permissions",
    questionAr: "كيف ألغي إذن نوع واحد بس؟",
    answerAr: "من تاب الصحة اضغط على حالة الأذونات، أو من إعدادات Health Connect على تليفونك. إلغاء نوع واحد مابيوقفش باقي الأنواع.",
    questionEn: "How do I remove one permission only?",
    answerEn: "From the Health tab open the permission state, or use Health Connect settings on your phone. Removing one type does not stop the others.",
  },
  {
    id: "health-privacy",
    questionAr: "بيانات صحتي بتروح فين؟",
    answerAr: "بتتقرا على تليفونك وبتتعرض في التطبيق وخلاص. مابتتبعتش لأي سيرفر ولا لأي تحليل، ومفيش أي إرسال افتراضي.",
    questionEn: "Where does my health data go?",
    answerEn: "It is read on your phone and shown in the app. Nothing is sent to a server or to any analysis, and nothing is uploaded by default.",
  },
  {
    id: "water",
    questionAr: "ليه المية مش بتتحدث لوحدها؟",
    answerAr: "مش كل تليفون أو ساعة بيسجل شرب المية. لو مفيش مصدر بيكتبها، الشاشة بتقول «مفيش بيانات» وتقدر تسجلها بإيدك.",
    questionEn: "Why does water not update by itself?",
    answerEn: "Not every phone or watch records drinking. When nothing writes it, the screen says no data and you can log it yourself.",
  },
  {
    id: "pomodoro",
    questionAr: "ما فائدة جلسة بومودورو؟",
    answerAr: "تساعدك جلسة بومودورو على التركيز في مهمة واحدة لمدة محددة مع فواصل قصيرة للراحة.",
    questionEn: "What is Pomodoro focus?",
    answerEn: "Pomodoro helps you focus on one task for a set period with short breaks to recover your attention.",
  },
  {
    id: "prayer",
    questionAr: "الأذان ومواقيت الصلاة بيشتغلوا إزاي؟",
    answerAr: "المواقيت بتتحسب على مكانك، وتقدر تختار صوت الأذان لكل صلاة من مكتبة الأذان، وتظبط الويدجت يعرض الصلاة الجاية.",
    questionEn: "How do prayer times and adhan work?",
    answerEn: "Times are calculated for your location. You can pick the adhan sound per prayer from the adhan library, and set the widget to show the next prayer.",
  },
  {
    id: "widgets",
    questionAr: "إيه الويدجت اللي عندي؟",
    answerAr: "ويدجت الصلاة وويدجت التطبيق على الشاشة الرئيسية. من الإعدادات تقدر تظبط اللي يظهر فيها.",
    questionEn: "What widgets are there?",
    answerEn: "A prayer widget and an app widget on your home screen. Settings lets you choose what they show.",
  },
  {
    id: "notifications-late",
    questionAr: "الإشعارات مش بتوصل في وقتها، أعمل إيه؟",
    answerAr: "من الإعدادات افتح «موثوقية التنبيهات في الخلفية»: لازم إذن المنبهات الدقيقة والتطبيق مستثنى من تحسين البطارية. الشاشة بتقولك إيه الناقص بالظبط.",
    questionEn: "My reminders arrive late. What should I do?",
    answerEn: "Open Background reminder reliability in Settings: exact alarm permission is needed and the app must be exempt from battery optimisation. That screen tells you exactly what is missing.",
  },
  {
    id: "backup",
    questionAr: "بياناتي محفوظة فين؟",
    answerAr: "بياناتك على تليفونك، وفيه مزامنة مع حسابك لو سجلت دخول، وتقدر تصدّر نسخة من بياناتك من الإعدادات في أي وقت.",
    questionEn: "Where is my data kept?",
    answerEn: "On your phone, with account sync when you are signed in, and you can export a copy of your data from Settings at any time.",
  },
  {
    id: "data-control",
    questionAr: "كيف أتحكم في بياناتي؟",
    answerAr: "تقدر تراجع سياسة الخصوصية وتصدّر بياناتك من الإعدادات. لو عايز تحذف حسابك، من نفس الشاشة.",
    questionEn: "How do I control my data?",
    answerEn: "Review the Privacy Policy and export your data from Settings. Account deletion lives on the same screen.",
  },
  {
    id: "language",
    questionAr: "كيف أغير لغة التطبيق؟",
    answerAr: "من الإعدادات، «لغة التطبيق». العربي كله من اليمين للإنجليزي من الشمال، والأرقام بتفضل زي ما هي في الحالتين.",
    questionEn: "How do I change the app language?",
    answerEn: "In Settings, Language. Arabic reads right to left and English left to right, and numbers stay the same in both.",
  },
  {
    id: "tips",
    questionAr: "إيه التلميحات اللي بتظهر أول مرة؟",
    answerAr: "جولة قصيرة على الأقسام أول ما تفتح التطبيق. لو قفلتها ونسيت حاجة، رجّعها من الإعدادات: «إعادة تشغيل تلميحات الأسبوع الأول».",
    questionEn: "What are the first-run tips?",
    answerEn: "A short tour of the sections the first time you open the app. If you close it and want it again, Settings has Restart the first-week tips.",
  },
  {
    id: "offline",
    questionAr: "التطبيق بيشتغل من غير نت؟",
    answerAr: "أيوه. المهام والعادات والفلوس والأرقام بتتسجل على تليفونك، والمزامنة بتحصل لما النت يرجع.",
    questionEn: "Does the app work without internet?",
    answerEn: "Yes. Tasks, habits, money and numbers are saved on your phone, and syncing happens when the connection returns.",
  },
  {
    id: "privacy",
    questionAr: "مين يقدر يشوف بياناتي؟",
    answerAr: "إنت بس. مابنبيعش بياناتك، ومابنستخدمش أرقامك الصحية في أي تحليل أو إعلان.",
    questionEn: "Who can see my data?",
    answerEn: "Only you. Your data is not sold, and your health numbers are not used in any analysis or advertising.",
  },
];

export const DEFAULT_INFORMATION_CONTENT: InformationContent = {
  privacy:
    "نحترم خصوصيتك. تُستخدم بيانات OMNI LIFE لتقديم المهام والعادات والمالية والتنبيهات التي تختارها. لا نبيع بياناتك الشخصية. يمكنك طلب تصدير بياناتك من الإعدادات.\n\nبيانات الصحة: الخطوات والنبض والمية والنوم بتتقرا من Health Connect على تليفونك، وبتتعرض في التطبيق. مابتتبعتش لأي سيرفر ولا لأي خدمة تحليل، ومفيش أي إرسال افتراضي. ولو قفلت إذن نوع، بيتقفل خالص.\n\nتُطلب أذونات الإشعارات والموقع والميكروفون والرسائل القصيرة فقط عند تفعيل الميزة المرتبطة بها، ويمكنك إيقافها من إعدادات جهازك أو التطبيق.",
  about:
    "OMNI LIFE مساحة عربية عملية تساعدك على تنظيم يومك بهدوء: مهام، عادات، تركيز، مصروفات، صحة، وأفكار في تجربة واحدة. صُمم التطبيق ليقلل التعقيد ويمنحك خطوة واضحة تالية بدلًا من قائمة طويلة من الضغوط.",
  howTo:
    "ابدأ من الرئيسية: اختر مزاجك وطاقتك، وبص على كارت «اليوم» اللي بيلم مهامك وعاداتك وفلوسك وكارت الدوا وكارت التمرين وكارت المشاريع. أضف مهمة أو عادة من زر الإضافة السريعة، وابدأ جلسة تركيز من جوه المهمة نفسها.\n\nالصحة: افتح تاب الصحة، اضغط «وصّل» ووافق على الأنواع اللي عايزها من Health Connect (خطوات، نبض، مية، نوم). لو الرقم مش واصل، الشاشة بتقول «مفيش بيانات» وبتقدر تكتبه بإيدك، وكل رقم بيبان مين كتبه.\n\nالأدوية والمشاريع: من كارت الأدوية اضبط عدد المرات ووقت كل جرعة ومدة الكورس. ومن تاب المشاريع اعمل مشروع بخطواته، وأضف مهام جواه.\n\nالفلوس: اكتب المبلغ الأول، وبعدين الاسم والتصنيف. ولو سمحت للتطبيق يقرا رسائل وإشعارات البنك، العمليات بتتسجل لوحدها.\n\nالإعدادات: منها تظبط اللغة والتلميحات والتنبيهات وأصوات الأقسام ومدد البومودورو، وتشوف حالة موثوقية التنبيهات في الخلفية، وتصدّر بياناتك.",
  faq: DEFAULT_FAQ,
};

const STORAGE_KEY = "omni-life:information-content:v1";

function normalizeFaq(value: unknown): FAQItem[] {
  if (!Array.isArray(value)) return DEFAULT_FAQ;
  const items = value.filter((item): item is FAQItem => {
    if (!item || typeof item !== "object") return false;
    const candidate = item as Partial<FAQItem>;
    return [candidate.id, candidate.questionAr, candidate.answerAr, candidate.questionEn, candidate.answerEn].every((field) => typeof field === "string" && field.trim().length > 0);
  });
  return items.length ? items : DEFAULT_FAQ;
}

export async function loadInformationContent(): Promise<InformationContent> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_INFORMATION_CONTENT;
    const parsed = JSON.parse(raw) as Partial<InformationContent>;
    const text = (key: TextPageKey) =>
      typeof parsed[key] === "string" && parsed[key]!.trim() ? parsed[key]! : DEFAULT_INFORMATION_CONTENT[key];
    return {
      privacy: text("privacy"),
      about: text("about"),
      howTo: text("howTo"),
      faq: normalizeFaq(parsed.faq),
    };
  } catch {
    return DEFAULT_INFORMATION_CONTENT;
  }
}

export async function saveInformationContent(content: InformationContent): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(content));
}

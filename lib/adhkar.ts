/**
 * الأذكار: نص كامل بعدّاد، مجموعة في تلات مجموعات زي ما المستخدم بيمشي في يومه.
 *
 * قاعدة ثابتة: مفيش أي نص مقطوع بـ«...» — لا في آية ولا في ذكر. الصندوق بيتمدد والكلام كامل،
 * والاختبار tests/adhkar.test.ts بيفشل لو أي نص فيه نقط اعتراض.
 */
export type AdhkarPeriod = "morning" | "evening" | "prayer";

export type AdhkarItem = {
  id: string;
  text: string;
  count: number;
  virtue?: string;
};

export const ADHKAR_PERIODS: { key: AdhkarPeriod; ar: string; en: string }[] = [
  { key: "morning", ar: "أذكار الصباح", en: "Morning adhkar" },
  { key: "evening", ar: "أذكار المساء", en: "Evening adhkar" },
  { key: "prayer", ar: "بعد الصلاة", en: "After prayer" },
];

const AYAT_AL_KURSI =
  "أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ. اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ، لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ، لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ، مَنْ ذَا الَّذِي يَشْفَعُ عِنْدَهُ إِلَّا بِإِذْنِهِ، يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ، وَلَا يُحِيطُونَ بِشَيْءٍ مِنْ عِلْمِهِ إِلَّا بِمَا شَاءَ، وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ، وَلَا يَئُودُهُ حِفْظُهُمَا، وَهُوَ الْعَلِيُّ الْعَظِيمُ.";

const SAYYID_AL_ISTIGHFAR =
  "اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَٰهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ.";

const TAHLEEL =
  "لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ.";

const MORNING: AdhkarItem[] = [
  { id: "ayat-kursi", text: AYAT_AL_KURSI, count: 1, virtue: "من قالها حين يصبح أُجير من الجن حتى يمسي" },
  {
    id: "asbahna",
    text: "أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ. رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ.",
    count: 1,
  },
  { id: "sayyid-istighfar", text: SAYYID_AL_ISTIGHFAR, count: 1, virtue: "سيد الاستغفار: من قالها موقنًا بها حين يصبح فمات دخل الجنة" },
  {
    id: "afiyah",
    text: "اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَٰهَ إِلَّا أَنْتَ.",
    count: 3,
  },
  {
    id: "hasbiyallah",
    text: "حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ، عَلَيْهِ تَوَكَّلْتُ، وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ.",
    count: 7,
  },
  {
    id: "bismillah-protect",
    text: "بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ، وَهُوَ السَّمِيعُ الْعَلِيمُ.",
    count: 3,
    virtue: "لم يضره شيء في يومه",
  },
  { id: "subhanallah-morning", text: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ.", count: 100 },
  { id: "tahlil", text: TAHLEEL, count: 10 },
];

const EVENING: AdhkarItem[] = [
  { id: "ayat-kursi-pm", text: AYAT_AL_KURSI, count: 1, virtue: "من قالها حين يمسي أُجير من الجن حتى يصبح" },
  {
    id: "amsayna",
    text: "أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ. رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا.",
    count: 1,
  },
  { id: "sayyid-istighfar-pm", text: SAYYID_AL_ISTIGHFAR, count: 1, virtue: "من قالها موقنًا بها حين يمسي فمات دخل الجنة" },
  {
    id: "aoodhu-kalimat",
    text: "أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ.",
    count: 3,
    virtue: "من قالها لم تضره حُمَة تلك الليلة",
  },
  {
    id: "bismillah-protect-pm",
    text: "بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ، وَهُوَ السَّمِيعُ الْعَلِيمُ.",
    count: 3,
  },
  { id: "subhanallah-evening", text: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ.", count: 100 },
  { id: "tahlil-pm", text: TAHLEEL, count: 10 },
];

const AFTER_PRAYER: AdhkarItem[] = [
  { id: "astaghfirullah", text: "أَسْتَغْفِرُ اللَّهَ.", count: 3 },
  {
    id: "salam",
    text: "اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ.",
    count: 1,
  },
  { id: "tasbih", text: "سُبْحَانَ اللَّهِ.", count: 33 },
  { id: "tahmid", text: "الْحَمْدُ لِلَّهِ.", count: 33 },
  { id: "takbir", text: "اللَّهُ أَكْبَرُ.", count: 33 },
  { id: "tahlil-prayer", text: TAHLEEL, count: 1 },
];

export function buildAdhkarList(period: AdhkarPeriod): AdhkarItem[] {
  if (period === "morning") return MORNING;
  if (period === "evening") return EVENING;
  return AFTER_PRAYER;
}

/** المفتاح اليومي: العدّاد بيبدأ من الأول كل يوم جديد. */
export function adhkarStorageKey(period: AdhkarPeriod, now: Date): string {
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return `omni-life:adhkar:${day}:${period}`;
}

/** الفترة المناسبة للساعة الحالية: الصبح لحد العصر، وبعد كده المساء. */
export function suggestedAdhkarPeriod(now: Date): AdhkarPeriod {
  return now.getHours() < 15 ? "morning" : "evening";
}

export function adhkarProgress(items: AdhkarItem[], counts: Record<string, number>) {
  const done = items.filter((item) => (counts[item.id] ?? 0) >= item.count).length;
  return { done, total: items.length, ratio: items.length ? done / items.length : 0 };
}

/* ---------------- البحث والمفضلة والورد اليومي ---------------- */

/** كل الأذكار مع الفترة بتاعتها، للبحث والمفضلة. */
export function allAdhkar(): Array<AdhkarItem & { period: AdhkarPeriod }> {
  return ADHKAR_PERIODS.flatMap((entry) => buildAdhkarList(entry.key).map((item) => ({ ...item, period: entry.key })));
}

/** تطبيع عربي للبحث: نشيل التشكيل ونوحّد الألف والياء والتاء المربوطة. */
export function normalizeArabic(value: string) {
  return value
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** بحث في نص الذكر والفضل بتاعه. */
export function searchAdhkar(query: string): Array<AdhkarItem & { period: AdhkarPeriod }> {
  const needle = normalizeArabic(query);
  if (!needle) return allAdhkar();
  return allAdhkar().filter((item) => normalizeArabic(item.text).includes(needle) || normalizeArabic(item.virtue ?? "").includes(needle));
}

export const ADHKAR_FAVOURITES_KEY = "omni-life:adhkar:favourites:v1";

/** الورد اليومي: كام ذكر خلص من كل أذكار اليوم (صباح + مساء + بعد الصلاة). */
export function adhkarDailyWird(countsByKey: Record<string, Record<string, number>>) {
  let done = 0;
  let total = 0;
  for (const entry of ADHKAR_PERIODS) {
    const items = buildAdhkarList(entry.key);
    const counts = countsByKey[entry.key] ?? {};
    total += items.length;
    done += items.filter((item) => (counts[item.id] ?? 0) >= item.count).length;
  }
  return { done, total, ratio: total ? done / total : 0 };
}

/**
 * الأذكار: نص كامل بعدّاد، مجموعة في تلات مجموعات زي ما المستخدم بيمشي في يومه.
 *
 * النصوص من الأذكار المشهورة (الصباح والمساء وأذكار بعد الصلاة). كل ذكر له عدد مرات،
 * والعدّاد بيتحفظ لكل يوم، فلو قفل التطبيق وفتحه بيفضل زي ما هو.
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

const MORNING: AdhkarItem[] = [
  { id: "ayat-kursi", text: "أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ. اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ… (آية الكرسي)", count: 1, virtue: "من قالها حين يصبح أُجير من الجن حتى يمسي" },
  { id: "asbahna", text: "أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ", count: 1 },
  { id: "sayyid-istighfar", text: "اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَٰهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي", count: 1, virtue: "سيد الاستغفار: من قالها موقنًا بها حين يصبح فمات دخل الجنة" },
  { id: "afiyah", text: "اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَٰهَ إِلَّا أَنْتَ", count: 3 },
  { id: "hasbiyallah", text: "حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ", count: 7 },
  { id: "bismillah-protect", text: "بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ", count: 3, virtue: "لم يضره شيء في يومه" },
  { id: "subhanallah-morning", text: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ", count: 100 },
  { id: "tahlil", text: "لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ", count: 10 },
];

const EVENING: AdhkarItem[] = [
  { id: "ayat-kursi-pm", text: "أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ. اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ… (آية الكرسي)", count: 1 },
  { id: "amsayna", text: "أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ", count: 1 },
  { id: "sayyid-istighfar-pm", text: "اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَٰهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ…", count: 1 },
  { id: "aoodhu-kalimat", text: "أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ", count: 3, virtue: "لم تضره حُمَة تلك الليلة" },
  { id: "bismillah-protect-pm", text: "بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ", count: 3 },
  { id: "subhanallah-evening", text: "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ", count: 100 },
  { id: "tahlil-pm", text: "لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ", count: 10 },
];

const AFTER_PRAYER: AdhkarItem[] = [
  { id: "astaghfirullah", text: "أَسْتَغْفِرُ اللَّهَ", count: 3 },
  { id: "salam", text: "اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ", count: 1 },
  { id: "tasbih", text: "سُبْحَانَ اللَّهِ", count: 33 },
  { id: "tahmid", text: "الْحَمْدُ لِلَّهِ", count: 33 },
  { id: "takbir", text: "اللَّهُ أَكْبَرُ", count: 33 },
  { id: "tahlil-prayer", text: "لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ", count: 1 },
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

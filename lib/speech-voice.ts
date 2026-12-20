/**
 * اختيار صوت القراية على الجهاز.
 *
 * المشكلة اللي كانت: التطبيق بياخد أول صوت عربي يلاقيه، واللي بيطلع ساعات صوت قديم أو
 * صوت شبكة رديء — فالكلام يبان روبوتي. هنا بنرتّب الأصوات: المصري أولًا، وبعده أي عربي،
 * وبنفضّل الصوت المحلي (بيشتغل من غير نت) على صوت الشبكة.
 * منطق نقي — بيتختبر لوحده.
 */

export type VoiceLike = {
  identifier: string;
  language?: string;
  name?: string;
  quality?: string;
};

/** إيقاع هادي شبه الكلام العادي؛ 1 = السرعة الافتراضية. */
export const SPEECH_RATE = 0.92;
/** نبرة طبيعية؛ أقل من 1 بتخلي الصوت تقيل، وأكتر بتخليه حاد. */
export const SPEECH_PITCH = 1.0;

function score(voice: VoiceLike): number {
  const language = (voice.language ?? "").toLowerCase();
  const name = (voice.name ?? "").toLowerCase();
  let total = 0;
  if (language.startsWith("ar-eg")) total += 100;
  else if (language.startsWith("ar")) total += 10;
  if (name.includes("local") || name.includes("offline")) total += 6;
  if (name.includes("network")) total -= 4;
  if ((voice.quality ?? "").toLowerCase() === "enhanced") total += 2;
  return total;
}

/** بيرجّع أفضل صوت عربي متاح، أو undefined لو الجهاز مفيهوش صوت عربي. */
export function pickArabicVoice(voices: VoiceLike[]): VoiceLike | undefined {
  const arabic = voices.filter((voice) => (voice.language ?? "").toLowerCase().startsWith("ar"));
  if (!arabic.length) return undefined;
  return [...arabic].sort((a, b) => score(b) - score(a))[0];
}

/** إعدادات القراية المشتركة بين ملخص اليوم والمراجعة الأسبوعية. */
export function speechOptions(voice: VoiceLike | undefined) {
  return {
    language: voice?.language ?? "ar-EG",
    voice: voice?.identifier,
    rate: SPEECH_RATE,
    pitch: SPEECH_PITCH,
  };
}

import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * The religion chosen during registration decides whether the religious parts of OMNI LIFE exist
 * for that account at all: prayer times, the hijri month, qibla, Quran, and the widget. Any other
 * answer hides them completely instead of switching them off, and nothing is shown until the user
 * has answered.
 */
export type ReligionChoice = "muslim" | "christian" | "other" | "undisclosed";

const CHOICE_PREFIX = "omni-life:religion:";
const DISMISSED_PREFIX = "omni-life:religion-step-dismissed:";

export const RELIGION_OPTIONS: ReadonlyArray<{ value: ReligionChoice; ar: string; en: string; detailAr: string; detailEn: string }> = [
  { value: "muslim", ar: "مسلم", en: "Muslim", detailAr: "مواقيت الصلاة، الشهر الهجري، القبلة، القرآن، والويدجت", detailEn: "Prayer times, the hijri month, qibla, Quran, and the widget" },
  { value: "christian", ar: "مسيحي", en: "Christian", detailAr: "من غير مواقيت الصلاة أو الويدجت", detailEn: "No prayer times or widget" },
  { value: "other", ar: "أخرى", en: "Other", detailAr: "من غير مواقيت الصلاة أو الويدجت", detailEn: "No prayer times or widget" },
  { value: "undisclosed", ar: "أفضل عدم الإجابة", en: "Prefer not to say", detailAr: "مفيش حاجة دينية هتظهر في التطبيق", detailEn: "Nothing religious appears in the app" },
];

const VALUES = RELIGION_OPTIONS.map((option) => option.value);

export function religionScopeKey(scope: string) {
  return scope.trim().toLowerCase();
}

function choiceKey(scope: string) {
  return `${CHOICE_PREFIX}${religionScopeKey(scope)}`;
}

function dismissedKey(scope: string) {
  return `${DISMISSED_PREFIX}${religionScopeKey(scope)}`;
}

export function parseReligionChoice(raw: string | null | undefined): ReligionChoice | null {
  return VALUES.includes(raw as ReligionChoice) ? (raw as ReligionChoice) : null;
}

export async function loadReligionChoice(scope: string): Promise<ReligionChoice | null> {
  if (!religionScopeKey(scope)) return null;
  try {
    return parseReligionChoice(await AsyncStorage.getItem(choiceKey(scope)));
  } catch {
    return null;
  }
}

export async function saveReligionChoice(scope: string, choice: ReligionChoice) {
  if (!religionScopeKey(scope)) return;
  await AsyncStorage.setItem(choiceKey(scope), choice);
}

/** "أختار بعدين": the question is not asked again, and religious features stay hidden. */
export async function dismissReligionStep(scope: string) {
  if (!religionScopeKey(scope)) return;
  await AsyncStorage.setItem(dismissedKey(scope), "1");
}

export async function isReligionStepDismissed(scope: string) {
  if (!religionScopeKey(scope)) return false;
  try {
    return (await AsyncStorage.getItem(dismissedKey(scope))) === "1";
  } catch {
    return false;
  }
}

export async function clearReligionPreference(scope: string) {
  if (!religionScopeKey(scope)) return;
  await AsyncStorage.multiRemove([choiceKey(scope), dismissedKey(scope)]);
}

/** Single gate every religious surface reads, so "hidden" can never drift between screens. */
export function showsReligiousFeatures(choice: ReligionChoice | null | undefined) {
  return choice === "muslim";
}

export function religionLabel(choice: ReligionChoice | null | undefined, isArabic: boolean) {
  const option = RELIGION_OPTIONS.find((item) => item.value === choice);
  if (!option) return isArabic ? "مش محددة" : "Not set";
  return isArabic ? option.ar : option.en;
}

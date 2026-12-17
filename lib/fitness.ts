/**
 * «اللياقة»: the workout side of the app.
 *
 * Everything here is pure so the screen, the tests and (later) the Health Connect import all read
 * the same rules. Nothing leaves the phone: a session is a plain object saved on the device.
 */

export type FitnessSet = { reps: number; weightKg: number; done: boolean };

export type FitnessEntry = {
  id: string;
  name: string;
  sets: FitnessSet[];
  /** Planned reps for this exercise, so a new set starts from the template instead of empty. */
  plannedReps: number;
};

export type FitnessSession = {
  id: string;
  title: string;
  startedAt: string;
  finishedAt?: string;
  templateId?: string;
  entries: FitnessEntry[];
};

export type FitnessTemplateExercise = { name: string; sets: number; reps: number };

export type FitnessTemplate = {
  id: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  /** One array per training day. */
  days: FitnessTemplateExercise[][];
};

export type FitnessState = {
  sessions: FitnessSession[];
  active: FitnessSession | null;
  /** Exercises the user added by hand, on top of the ones the templates bring. */
  customExercises: string[];
};

export const EMPTY_FITNESS: FitnessState = { sessions: [], active: null, customExercises: [] };

const day = (name: string, sets: number, reps: number): FitnessTemplateExercise => ({ name, sets, reps });

/** Three ready plans: gym three days, gym four days, and a home routine with no equipment. */
export const FITNESS_TEMPLATES: FitnessTemplate[] = [
  {
    id: "gym-3",
    titleAr: "جيم ٣ أيام",
    titleEn: "Gym · 3 days",
    subtitleAr: "دفع / سحب / أرجل",
    subtitleEn: "Push / pull / legs",
    days: [
      [day("بنش برس", 4, 8), day("كتف أمامي بالدمبل", 3, 12), day("ترايسبس حبل", 3, 12)],
      [day("سحب أرضي", 4, 8), day("سحب علوي", 3, 10), day("بايسبس بار", 3, 12)],
      [day("سكوات", 4, 8), day("رفعة رومانية", 3, 10), day("سمانة", 4, 15)],
    ],
  },
  {
    id: "gym-4",
    titleAr: "جيم ٤ أيام",
    titleEn: "Gym · 4 days",
    subtitleAr: "علوي / سفلي ×٢",
    subtitleEn: "Upper / lower ×2",
    days: [
      [day("بنش برس", 4, 8), day("سحب علوي", 4, 10), day("كتف جانبي", 3, 12), day("بايسبس", 3, 12)],
      [day("سكوات", 4, 8), day("رفعة رومانية", 3, 10), day("لينج", 3, 12), day("سمانة", 4, 15)],
      [day("بنش مائل", 4, 10), day("سحب أرضي", 4, 8), day("ترايسبس", 3, 12), day("ظهر علوي", 3, 12)],
      [day("رفعة رومانية", 4, 10), day("ضغط أرجل", 3, 12), day("سمانة", 4, 15), day("بطن", 3, 15)],
    ],
  },
  {
    id: "home",
    titleAr: "بيت من غير أدوات",
    titleEn: "Home · no equipment",
    subtitleAr: "٣ أيام بوزن الجسم",
    subtitleEn: "3 bodyweight days",
    days: [
      [day("سكوات بوزن الجسم", 4, 15), day("ضغط", 4, 10), day("بلانك (ثواني)", 3, 40)],
      [day("لينج", 3, 12), day("ضغط واسع", 3, 12), day("رفع حوض", 3, 15)],
      [day("بربي", 3, 10), day("بطن", 3, 15), day("بلانك جانبي (ثواني)", 3, 30)],
    ],
  },
];

export function findTemplate(id: string | undefined) {
  return FITNESS_TEMPLATES.find((template) => template.id === id) ?? null;
}

/** The heaviest weight used for one exercise in the last N days, which is what a new set starts at. */
export function lastWeightFor(sessions: FitnessSession[], exercise: string) {
  const wanted = exercise.trim().toLowerCase();
  for (const session of [...sessions].sort((left, right) => right.startedAt.localeCompare(left.startedAt))) {
    for (const entry of session.entries) {
      if (entry.name.trim().toLowerCase() !== wanted) continue;
      const weights = entry.sets.filter((set) => set.done).map((set) => set.weightKg);
      if (weights.length) return Math.max(...weights);
    }
  }
  return 0;
}

/** Total kilos moved in a session: every completed set counts, bodyweight sets count as zero. */
export function sessionVolume(session: FitnessSession) {
  return Math.round(
    session.entries.reduce((total, entry) => total + entry.sets.filter((set) => set.done).reduce((sum, set) => sum + set.reps * set.weightKg, 0), 0),
  );
}

export function completedSetCount(session: FitnessSession) {
  return session.entries.reduce((total, entry) => total + entry.sets.filter((set) => set.done).length, 0);
}

/** «٩٠ ثانية» style label for the rest timer, in the app's own voice. */
export function formatRest(secondsLeft: number) {
  const clamped = Math.max(0, Math.round(secondsLeft));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return minutes > 0 ? `${minutes}:${String(seconds).padStart(2, "0")}` : `${seconds} ث`;
}

export function startSession(template: FitnessTemplate | null, dayIndex = 0, now = new Date()): FitnessSession {
  const exercises = template?.days[Math.min(dayIndex, template.days.length - 1)] ?? [];
  return {
    id: `workout-${now.getTime()}`,
    title: template ? `${template.titleAr} · يوم ${dayIndex + 1}` : "تمرين حر",
    startedAt: now.toISOString(),
    templateId: template?.id,
    entries: exercises.map((exercise, index) => ({
      id: `entry-${now.getTime()}-${index}`,
      name: exercise.name,
      plannedReps: exercise.reps,
      sets: Array.from({ length: exercise.sets }, () => ({ reps: exercise.reps, weightKg: 0, done: false })),
    })),
  };
}

/** A finished session is immutable history; the active one is the only thing that keeps changing. */
export function finishSession(state: FitnessState, now = new Date()): FitnessState {
  if (!state.active) return state;
  const finished: FitnessSession = { ...state.active, finishedAt: now.toISOString() };
  return { ...state, active: null, sessions: [finished, ...state.sessions].slice(0, 200) };
}

/** Newest first, and only sessions that actually logged a set count as a workout. */
export function recentSessions(sessions: FitnessSession[], limit = 5) {
  return [...sessions]
    .filter((session) => completedSetCount(session) > 0)
    .sort((left, right) => (right.finishedAt ?? right.startedAt).localeCompare(left.finishedAt ?? left.startedAt))
    .slice(0, limit);
}

export function workoutLoggedToday(sessions: FitnessSession[], now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  return sessions.some((session) => completedSetCount(session) > 0 && (session.finishedAt ?? session.startedAt).slice(0, 10) === today);
}

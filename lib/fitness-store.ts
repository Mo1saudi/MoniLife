import AsyncStorage from "@react-native-async-storage/async-storage";

import { EMPTY_FITNESS, type FitnessState } from "./fitness";

const KEY = "omni.fitness.v1";

/** The workout log lives on this device only; nothing is uploaded and no account is needed. */
export async function loadFitness(): Promise<FitnessState> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return EMPTY_FITNESS;
    const parsed = JSON.parse(raw) as Partial<FitnessState>;
    return {
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      active: parsed.active ?? null,
      customExercises: Array.isArray(parsed.customExercises) ? parsed.customExercises.filter((item): item is string => typeof item === "string") : [],
    };
  } catch {
    return EMPTY_FITNESS;
  }
}

export async function saveFitness(state: FitnessState): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => undefined);
}

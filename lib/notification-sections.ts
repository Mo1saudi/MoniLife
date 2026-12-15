import AsyncStorage from "@react-native-async-storage/async-storage";

import { isSectionDeliverable, parseMutedSections, serializeMutedSections, type NotificationSection } from "../shared/notification-sections";

const PREFIX = "omni-life:notification-mutes:";

function key(scope: string) {
  return `${PREFIX}${scope.trim().toLowerCase()}`;
}

/** Sections the user turned off; one list governs both the in-app card and the phone push. */
export async function loadMutedSections(scope: string): Promise<NotificationSection[]> {
  if (!scope.trim()) return [];
  try {
    return parseMutedSections(await AsyncStorage.getItem(key(scope)));
  } catch {
    return [];
  }
}

export async function saveMutedSections(scope: string, sections: NotificationSection[]) {
  if (!scope.trim()) return [];
  const normalized = parseMutedSections(sections);
  await AsyncStorage.setItem(key(scope), serializeMutedSections(normalized));
  return normalized;
}

export async function toggleMutedSection(scope: string, section: NotificationSection, muted: boolean) {
  const current = await loadMutedSections(scope);
  const next = muted ? [...current, section] : current.filter((item) => item !== section);
  return saveMutedSections(scope, next);
}

export async function sectionAllowed(scope: string, section: NotificationSection) {
  return isSectionDeliverable(section, await loadMutedSections(scope));
}

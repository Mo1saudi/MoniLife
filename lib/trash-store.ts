import AsyncStorage from "@react-native-async-storage/async-storage";
import { purgeExpired, type TrashItem } from "@/lib/trash";

/** سلة المحذوفات على الجهاز — مفيش أي إرسال لأي سيرفر. */
const STORAGE_KEY = "omni-life:trash:v1";

export async function loadTrash(now: Date = new Date()): Promise<TrashItem[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return purgeExpired(parsed as TrashItem[], now);
  } catch {
    return [];
  }
}

export async function saveTrash(items: TrashItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // التخزين مش متاح — السلة بتشتغل في الذاكرة لحد ما التطبيق يقفل.
  }
}

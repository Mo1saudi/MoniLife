import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import OmniFocusDndModule from "@/modules/expo-focus-dnd/src/OmniFocusDndModule";

/**
 * The large-payment alert: an Android notification the SMS receiver posts on its own, so it arrives
 * with the app closed. The threshold lives in the native preferences (that is what the receiver reads)
 * and is mirrored here so the settings screen shows the same number on a cold start.
 */
export const DEFAULT_BIG_SPEND_THRESHOLD = 2000;
const STORE_KEY = "omni-life:bank-big-spend-threshold:v1";

type AlertsBridge = {
  setBigSpendThresholdAsync?: (value: number) => Promise<boolean>;
  getBigSpendThresholdAsync?: () => Promise<number>;
};

function bridge(): AlertsBridge | null {
  if (Platform.OS !== "android") return null;
  return (OmniFocusDndModule as unknown as AlertsBridge) ?? null;
}

export async function getBigSpendThreshold(): Promise<number> {
  try {
    const native = await bridge()?.getBigSpendThresholdAsync?.();
    if (typeof native === "number" && Number.isFinite(native) && native > 0) return Math.round(native);
  } catch {
    /* Fall through to the stored value. */
  }
  try {
    const stored = Number(await AsyncStorage.getItem(STORE_KEY));
    if (Number.isFinite(stored) && stored > 0) return Math.round(stored);
  } catch {
    /* Nothing stored yet. */
  }
  return DEFAULT_BIG_SPEND_THRESHOLD;
}

export async function setBigSpendThreshold(value: number): Promise<number> {
  const amount = Math.round(Math.max(1, value));
  try {
    await bridge()?.setBigSpendThresholdAsync?.(amount);
  } catch {
    /* The stored value still drives the settings screen; the native read retries on the next scan. */
  }
  try {
    await AsyncStorage.setItem(STORE_KEY, String(amount));
  } catch {
    /* A failed write only costs the next cold start's default. */
  }
  return amount;
}

import OmniFocusDndModule from "@/modules/expo-focus-dnd/src/OmniFocusDndModule";

export { QIBLA_TOLERANCE_DEGREES, angleDelta, isAligned, needleRotation } from "./qibla-geometry";

/**
 * The live compass behind the Qibla screen. The heading comes from the phone's rotation vector through
 * the app's own Android bridge: it is smoothed there, so the needle does not shake, and the screen stops
 * the sensor the moment it closes.
 */
export type CompassAccuracy = "high" | "medium" | "low" | "unreliable" | "unknown";
export type CompassReading = { heading: number; accuracy: CompassAccuracy };

type CompassBridge = {
  startCompassAsync?: () => Promise<boolean>;
  stopCompassAsync?: () => Promise<boolean>;
  addListener?: (event: "onHeading", listener: (payload: { heading: number; accuracy: string }) => void) => { remove: () => void };
};

function bridge(): CompassBridge | null {
  return (OmniFocusDndModule as unknown as CompassBridge) ?? null;
}

export function isCompassSupported(): boolean {
  return typeof bridge()?.startCompassAsync === "function";
}

export async function startCompass(): Promise<boolean> {
  try {
    return (await bridge()?.startCompassAsync?.()) === true;
  } catch {
    return false;
  }
}

export async function stopCompass(): Promise<boolean> {
  try {
    return (await bridge()?.stopCompassAsync?.()) === true;
  } catch {
    return false;
  }
}

export function subscribeHeading(handler: (reading: CompassReading) => void): { remove: () => void } {
  const module = bridge();
  if (!module?.addListener) return { remove: () => undefined };
  return module.addListener("onHeading", (payload) => {
    const heading = Number(payload?.heading);
    if (!Number.isFinite(heading)) return;
    const accuracy = String(payload?.accuracy ?? "unknown") as CompassAccuracy;
    handler({ heading: (heading + 360) % 360, accuracy });
  });
}
